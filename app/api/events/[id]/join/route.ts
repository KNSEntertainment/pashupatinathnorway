import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { performEventCheckIn, performWalkInGuestCheckIn } from "@/lib/attendanceCheckin";
import { verifyCheckInToken } from "@/lib/eventPass";
import {
	getResolvedPlatform,
	hasOnlineAccess,
	isPaidEvent,
	normalizeEventMode,
	normalizeMeetingLink,
} from "@/lib/eventFormat";
import { isDashboardStaff } from "@/lib/roles";

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSafeEventSummary(event: {
	_id: mongoose.Types.ObjectId;
	eventname: string;
	eventdate?: string | null;
	eventtime?: string | null;
	eventMode?: string | null;
	onlinePlatform?: string | null;
	onlineMeetingLink?: string | null;
	memberPrice?: number | null;
	guestPrice?: number | null;
}) {
	return {
		_id: event._id.toString(),
		eventname: event.eventname,
		eventdate: event.eventdate ?? undefined,
		eventtime: event.eventtime ?? undefined,
		eventMode: normalizeEventMode(event.eventMode),
		onlinePlatform: getResolvedPlatform(event),
		isPaid: isPaidEvent(event),
	};
}

export async function GET(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const { id } = await context.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid event ID is required." }, { status: 400 });
		}

		const { searchParams } = new URL(request.url);
		const reg = searchParams.get("reg") || "";
		const token = searchParams.get("t") || "";

		await connectDB();

		const [event, session] = await Promise.all([
			Event.findById(id).select(
				"eventname eventdate eventtime eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice"
			),
			getServerSession(authOptions),
		]);

		if (!event) {
			return NextResponse.json({ error: "Event not found." }, { status: 404 });
		}

		const safeLink = normalizeMeetingLink(event.onlineMeetingLink);
		if (!hasOnlineAccess(event) || !safeLink) {
			return NextResponse.json(
				{ error: "No online meeting link is configured for this event.", event: getSafeEventSummary(event) },
				{ status: 404 }
			);
		}

		const summary = getSafeEventSummary(event);

		// 1. Personal tracked link from confirmation email (?reg=...&t=...)
		if (reg && token) {
			const regDoc = await EventRegistration.findOne({
				eventId: event._id,
				registrationId: reg,
				registrationStatus: "registered",
			});

			if (regDoc && verifyCheckInToken(regDoc.checkInToken, token)) {
				const checkInResult = await performEventCheckIn(
					{
						eventId: event._id.toString(),
						registrationId: regDoc._id.toString(),
						attendanceMode: "online",
						checkInSourceOverride: "online_join",
						allowAlreadyCheckedInForOnline: true,
					},
					{
						markedBy: "online-join-link",
						scannerName: "Online Join Link",
						scannerRole: "online",
						notes: `Joined online via confirmation link (${summary.onlinePlatform || "Online"})`,
					}
				);

				return NextResponse.json({
					ok: true,
					autoCheckedIn: true,
					alreadyCheckedIn: Boolean(checkInResult.payload.alreadyCheckedIn),
					attendeeName: regDoc.name,
					redirectUrl: safeLink,
					event: summary,
				});
			}
		}

		// 2. Signed-in user who is already registered (or staff)
		const isStaff = isDashboardStaff(session?.user?.role);
		if (session?.user?.email || session?.user?.id) {
			const orClauses: Record<string, unknown>[] = [];
			if (session.user.email) {
				orClauses.push({ email: new RegExp(`^${escapeRegex(String(session.user.email).trim())}$`, "i") });
			}
			if (session.user.id && mongoose.Types.ObjectId.isValid(session.user.id)) {
				orClauses.push({ userId: new mongoose.Types.ObjectId(session.user.id) });
			}

			if (orClauses.length > 0) {
				const regDoc = await EventRegistration.findOne({
					eventId: event._id,
					registrationStatus: "registered",
					$or: orClauses,
				});

				if (regDoc) {
					const checkInResult = await performEventCheckIn(
						{
							eventId: event._id.toString(),
							registrationId: regDoc._id.toString(),
							attendanceMode: "online",
							checkInSourceOverride: "online_join",
							allowAlreadyCheckedInForOnline: true,
						},
						{
							markedBy: session.user.id || session.user.email || "online-join-link",
							scannerName: "Online Join Link",
							scannerRole: "online",
							notes: `Joined online while signed in (${summary.onlinePlatform || "Online"})`,
						}
					);

					return NextResponse.json({
						ok: true,
						autoCheckedIn: true,
						alreadyCheckedIn: Boolean(checkInResult.payload.alreadyCheckedIn),
						attendeeName: regDoc.name,
						redirectUrl: safeLink,
						event: summary,
					});
				}
			}

			if (isStaff) {
				return NextResponse.json({
					ok: true,
					autoCheckedIn: false,
					isStaffPreview: true,
					redirectUrl: safeLink,
					event: summary,
				});
			}
		}

		// 3. Paid event requires personal confirmation email link or signed-in registration
		if (summary.isPaid) {
			return NextResponse.json({
				ok: true,
				requiresRegistration: true,
				event: summary,
			});
		}

		// 4. Free event unregistered visitor -> show quick Name + Phone/Email gate
		return NextResponse.json({
			ok: true,
			requiresDetails: true,
			prefill: {
				name: session?.user?.name || "",
				email: session?.user?.email || "",
			},
			event: summary,
		});
	} catch (error) {
		console.error("Online join GET error:", error);
		return NextResponse.json({ error: "Failed to prepare online meeting link." }, { status: 500 });
	}
}

export async function POST(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const { id } = await context.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid event ID is required." }, { status: 400 });
		}

		const body = await request.json();
		const { name, phone, email, attendeeCount, reg, token } = body || {};

		await connectDB();

		const [event, session] = await Promise.all([
			Event.findById(id).select(
				"eventname eventdate eventtime eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice"
			),
			getServerSession(authOptions),
		]);

		if (!event) {
			return NextResponse.json({ error: "Event not found." }, { status: 404 });
		}

		const safeLink = normalizeMeetingLink(event.onlineMeetingLink);
		if (!hasOnlineAccess(event) || !safeLink) {
			return NextResponse.json({ error: "No online meeting link is configured for this event." }, { status: 404 });
		}

		const summary = getSafeEventSummary(event);
		const isStaff = isDashboardStaff(session?.user?.role);

		if (summary.isPaid && !isStaff) {
			const regDoc =
				reg && token
					? await EventRegistration.findOne({
							eventId: event._id,
							registrationId: String(reg),
							registrationStatus: "registered",
						})
					: null;

			if (!regDoc || !verifyCheckInToken(regDoc.checkInToken, String(token))) {
				return NextResponse.json(
					{
						error: "This is a paid event. Please join using the personal link in your confirmation email or sign in with your registered account.",
					},
					{ status: 403 }
				);
			}
		}

		const checkInResult = await performWalkInGuestCheckIn(
			{
				eventId: event._id.toString(),
				name,
				phone,
				email,
				attendeeCount: Number(attendeeCount) || 1,
				attendanceMode: "online",
				checkInSource: "online_join",
				allowAlreadyCheckedInForOnline: true,
				bypassActiveCheck: true,
			},
			{
				markedBy: session?.user?.id || session?.user?.email || "online-join-link",
				scannerName: "Online Join Link",
				scannerRole: "online",
				notes: `Joined online via gate page (${summary.onlinePlatform || "Online"})`,
			}
		);

		if (!checkInResult.ok) {
			return NextResponse.json(checkInResult.payload, { status: checkInResult.status });
		}

		return NextResponse.json({
			ok: true,
			alreadyCheckedIn: Boolean(checkInResult.payload.alreadyCheckedIn),
			attendeeName:
				(checkInResult.payload.member as { fullName?: string } | undefined)?.fullName ||
				(checkInResult.payload.attendance as { memberName?: string } | undefined)?.memberName ||
				name,
			redirectUrl: safeLink,
			event: summary,
		});
	} catch (error) {
		console.error("Online join POST error:", error);
		return NextResponse.json({ error: "Failed to check in and join online meeting." }, { status: 500 });
	}
}
