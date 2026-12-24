import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import { performWalkInGuestCheckIn } from "@/lib/attendanceCheckin";
import { verifyCheckInToken } from "@/lib/eventPass";
import { isPaidEvent, normalizeEventMode } from "@/lib/eventFormat";

export async function GET(request: NextRequest) {
	try {
		const { searchParams } = new URL(request.url);
		const eventId = searchParams.get("eventId") || "";
		const code = searchParams.get("code") || "";

		if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
			return NextResponse.json({ error: "Valid event ID is required." }, { status: 400 });
		}

		await connectDB();

		const event = await Event.findById(eventId).select(
			"eventname eventdate eventtime eventvenue eventMode enableAttendance attendanceStatus selfCheckInCode memberPrice guestPrice"
		);

		if (!event) {
			return NextResponse.json({ error: "Event not found." }, { status: 404 });
		}

		const paid = isPaidEvent(event);
		const validCode = Boolean(event.selfCheckInCode && code && verifyCheckInToken(event.selfCheckInCode, code));
		const isActive = Boolean(event.enableAttendance && event.attendanceStatus === "active");

		return NextResponse.json({
			event: {
				_id: event._id.toString(),
				eventname: event.eventname,
				eventdate: event.eventdate,
				eventtime: event.eventtime,
				eventvenue: event.eventvenue,
				eventMode: normalizeEventMode(event.eventMode),
			},
			isActive,
			isPaid: paid,
			validCode,
			selfCheckInAllowed: isActive && validCode && !paid,
		});
	} catch (error) {
		console.error("Self check-in lookup error:", error);
		return NextResponse.json({ error: "Failed to load event check-in details." }, { status: 500 });
	}
}

export async function POST(request: NextRequest) {
	try {
		const body = await request.json();
		const { eventId, code, name, phone, email, attendeeCount } = body || {};

		if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
			return NextResponse.json({ error: "Valid event ID is required." }, { status: 400 });
		}

		await connectDB();

		const event = await Event.findById(eventId).select(
			"eventname enableAttendance attendanceStatus selfCheckInCode memberPrice guestPrice"
		);

		if (!event) {
			return NextResponse.json({ error: "Event not found." }, { status: 404 });
		}

		if (!event.selfCheckInCode || !code || !verifyCheckInToken(event.selfCheckInCode, String(code))) {
			return NextResponse.json(
				{ error: "This check-in QR code is invalid or expired. Please scan the latest QR poster at the venue." },
				{ status: 403 }
			);
		}

		if (isPaidEvent(event)) {
			return NextResponse.json(
				{
					error: "Self check-in is disabled for paid events. Please show your email QR pass to a volunteer at the desk.",
				},
				{ status: 403 }
			);
		}

		if (!event.enableAttendance || event.attendanceStatus !== "active") {
			return NextResponse.json(
				{ error: "Check-in is not currently open for this event. Please ask a volunteer at the venue." },
				{ status: 400 }
			);
		}

		const result = await performWalkInGuestCheckIn(
			{
				eventId,
				name,
				phone,
				email,
				attendeeCount: Number(attendeeCount) || 1,
				attendanceMode: "in_person",
				checkInSource: "self_qr_checkin",
			},
			{
				markedBy: "self-qr-checkin",
				scannerName: "Self Check-In QR",
				scannerRole: "self",
				notes: `Self check-in at ${event.eventname}`,
			}
		);

		return NextResponse.json(result.payload, { status: result.status });
	} catch (error) {
		console.error("Self check-in submit error:", error);
		return NextResponse.json({ error: "Failed to complete check-in. Please try again." }, { status: 500 });
	}
}
