import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import { attachFestivalToEvent } from "@/lib/attachEventFestivals";
import { uploadToCloudinary, deleteFromCloudinary } from "@/utils/saveFileToCloudinaryUtils";
import { requireWebContentAccess } from "@/lib/apiAuth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { isDashboardStaff } from "@/lib/roles";
import { detectOnlinePlatform, isValidHttpUrl, normalizeEventMode, sanitizeEventForViewer } from "@/lib/eventFormat";

export const config = {
	api: {
		bodyParser: false,
	},
};

export async function PUT(request, { params }) {
	const { id } = await params;

	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		await connectDB();

		const formData = await request.formData();
		const eventId = id;

		const event = await Event.findById(eventId);
		if (!event) {
			return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
		}
		const urlsToDelete = [];

		const eventData = {};
		const textKeys = ["eventname", "eventdescription", "eventvenue", "eventdate", "eventtime"];
		for (const key of textKeys) {
			if (formData.has(key)) {
				const value = formData.get(key);
				if (key === "eventdate") {
					eventData.eventdate = value ? new Date(String(value)).toISOString().split("T")[0] : "";
				} else if (value !== null && value !== undefined) {
					eventData[key] = String(value);
				}
			}
		}

		// Handle event mode, online meeting link, and platform
		const nextEventMode = formData.has("eventMode")
			? normalizeEventMode(formData.get("eventMode"))
			: normalizeEventMode(event.eventMode);

		if (formData.has("eventMode") || formData.has("onlineMeetingLink") || formData.has("onlinePlatform")) {
			eventData.eventMode = nextEventMode;

			const rawMeetingLink = formData.has("onlineMeetingLink")
				? formData.get("onlineMeetingLink")
				: event.onlineMeetingLink;
			const trimmedMeetingLink = typeof rawMeetingLink === "string" ? rawMeetingLink.trim() : "";

			if (nextEventMode === "online" || nextEventMode === "hybrid") {
				if (!trimmedMeetingLink) {
					return NextResponse.json(
						{ success: false, error: "An online meeting link is required for online and hybrid events." },
						{ status: 400 },
					);
				}
				if (!isValidHttpUrl(trimmedMeetingLink)) {
					return NextResponse.json(
						{ success: false, error: "Online meeting link must be a valid URL starting with http:// or https://." },
						{ status: 400 },
					);
				}
				eventData.onlineMeetingLink = trimmedMeetingLink;
				const rawPlatform = formData.has("onlinePlatform")
					? formData.get("onlinePlatform")
					: event.onlinePlatform;
				eventData.onlinePlatform =
					(typeof rawPlatform === "string" ? rawPlatform.trim() : "") || detectOnlinePlatform(trimmedMeetingLink);
				if (nextEventMode === "online") {
					eventData.eventvenue = "";
				}
			} else {
				eventData.onlineMeetingLink = "";
				eventData.onlinePlatform = "";
			}
		}

		// Handle new pricing and registration fields
		if (formData.has("memberPrice")) {
			const memberPrice = formData.get("memberPrice");
			eventData.memberPrice = memberPrice ? parseFloat(memberPrice) : 0;
		}
		
		if (formData.has("guestPrice")) {
			const guestPrice = formData.get("guestPrice");
			eventData.guestPrice = guestPrice ? parseFloat(guestPrice) : 0;
		}
		
		if (formData.has("allowGuestRegistration")) {
			eventData.allowGuestRegistration = formData.get("allowGuestRegistration") === "true";
		}
		
		if (formData.has("registrationDeadline")) {
			const registrationDeadline = formData.get("registrationDeadline");
			eventData.registrationDeadline = registrationDeadline ? new Date(String(registrationDeadline)) : null;
		}
		
		if (formData.has("maxAttendees")) {
			const maxAttendees = formData.get("maxAttendees");
			eventData.maxAttendees = maxAttendees ? parseInt(maxAttendees) : null;
		}
		
		// Handle festival linkage fields
		if (formData.has("festivalId")) {
			const rawFestivalId = formData.get("festivalId");
			const normalizedFestivalId = typeof rawFestivalId === "string" ? rawFestivalId.trim() : "";
			if (!normalizedFestivalId || normalizedFestivalId === "null" || normalizedFestivalId === "undefined") {
				eventData.festivalId = null;
			} else {
				if (!mongoose.Types.ObjectId.isValid(normalizedFestivalId)) {
					return NextResponse.json({ success: false, error: "Invalid festivalId" }, { status: 400 });
				}
				eventData.festivalId = new mongoose.Types.ObjectId(normalizedFestivalId);
			}
		}

		eventData.updatedAt = new Date();

		const handleUpload = async (formKey, urlField) => {
			const file = formData.get(formKey);
			if (file && typeof file.arrayBuffer === "function" && file.size > 0) {
				const oldUrl = event[urlField];
				const newUrl = await uploadToCloudinary(file, "rspnorway_event_images");
				eventData[urlField] = newUrl;
				if (oldUrl && oldUrl !== newUrl) {
					urlsToDelete.push(oldUrl);
				}
			}
		};

		await handleUpload("eventposter", "eventposterUrl");


		const updatedEventDoc = await Event.findByIdAndUpdate(eventId, eventData, { new: true }).lean();
		const updatedEvent = await attachFestivalToEvent(updatedEventDoc);

		for (const url of urlsToDelete) {
			try {
				await deleteFromCloudinary(url);
			} catch (deleteError) {
				console.error("Failed to delete old event asset from Cloudinary:", deleteError);
			}
		}

		return NextResponse.json({ success: true, event: updatedEvent }, { status: 200 });
	} catch (error) {
		console.error("Error in API route:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}

// DELETE API to delete event
export async function DELETE(request, { params }) {
	const { id } = await params;

	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		await connectDB();

		const event = await Event.findById(id);
		if (!event) {
			return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
		}

		await Event.findByIdAndDelete(id);

		// Delete images from Cloudinary
		if (event.eventposterUrl) await deleteFromCloudinary(event.eventposterUrl);

		return NextResponse.json({ success: true, message: "Event deleted successfully" }, { status: 200 });
	} catch (error) {
		console.error("Error in API route:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}

// GET API to fetch event details
export async function GET(request, { params }) {
	const { id } = await params;

	try {
		await connectDB();

		const [rawEvent, session] = await Promise.all([
			Event.findById(id).lean(),
			getServerSession(authOptions),
		]);
		if (!rawEvent) {
			return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
		}

		const isStaff = isDashboardStaff(session?.user?.role);
		let isRegistered = false;

		if (!isStaff && (session?.user?.email || session?.user?.id)) {
			const matchConditions = [];
			if (session.user.email) {
				const email = String(session.user.email).trim();
				const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
				matchConditions.push({ email: new RegExp(`^${escaped}$`, "i") });
			}
			if (session.user.id && mongoose.Types.ObjectId.isValid(session.user.id)) {
				matchConditions.push({ userId: new mongoose.Types.ObjectId(session.user.id) });
			}
			if (matchConditions.length > 0) {
				const reg = await EventRegistration.findOne({
					eventId: rawEvent._id,
					registrationStatus: "registered",
					$or: matchConditions,
				})
					.select("_id")
					.lean();
				isRegistered = Boolean(reg);
			}
		}

		const event = sanitizeEventForViewer(rawEvent, {
			canViewPaidLink: isStaff || isRegistered,
		});

		return NextResponse.json({ success: true, event }, { status: 200 });
	} catch (error) {
		console.error("Error in API route:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}
