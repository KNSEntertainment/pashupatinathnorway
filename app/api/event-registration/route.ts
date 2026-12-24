import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import EventRegistration from "@/models/EventRegistration.Model";
import Event from "@/models/Event.Model";
import Membership from "@/models/Membership.Model";
import Donation from "@/models/Donation.Model";
import Income from "@/models/Income.Model";
import mongoose from "mongoose";
import { requireAdmin, requireAttendanceAccess } from "@/lib/apiAuth";
import { generateCheckInToken, generateRegistrationCode, buildOnlineJoinPath } from "@/lib/eventPass";
import { sendEventRegistrationConfirmationEmail } from "@/lib/email";
import { detectOnlinePlatform, normalizeEventMode, normalizeMeetingLink } from "@/lib/eventFormat";
import { resolveRecipientLanguage } from "@/lib/communicationLanguage";

export async function GET(request: Request) {
	try {
		const { searchParams } = new URL(request.url);
		const eventId = searchParams.get('eventId');
		const registrationType = searchParams.get('registrationType');

		const auth = eventId ? await requireAttendanceAccess() : await requireAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		
		const query: Record<string, unknown> = {};
		
		if (eventId) {
			if (!mongoose.Types.ObjectId.isValid(eventId)) {
				return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
			}
			query.eventId = new mongoose.Types.ObjectId(eventId);
		}
		
		if (registrationType) {
			query.registrationType = registrationType;
		}
		
		const registrations = await EventRegistration.find(query)
			.select("-checkInToken")
			.populate('eventId', 'eventname eventdate eventtime eventvenue eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice')
			.populate('membershipRef', 'firstName lastName email membershipId')
			.sort({ createdAt: -1 });
			
		return NextResponse.json(registrations, { status: 200 });
	} catch (error) {
		console.error("Error fetching registrations:", error);
		return NextResponse.json({ error: "Failed to fetch registrations" }, { status: 500 });
	}
}

export async function POST(request: Request) {
	try {
		await connectDB();
		const body = await request.json();
		
		const {
			eventId,
			registrationType,
			userId,
			membershipId,
			attendeeCount = 1,
			selectedFamilyMembers = [],
			name,
			email,
			phone,
			address,
			donationAmount = 0,
		} = body;
		
		if (!eventId || !registrationType || !email) {
			return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
		}

		const normalizedEmail = String(email).trim().toLowerCase();
		const safeAttendeeCount = Math.max(1, Math.floor(Number(attendeeCount) || 1));
		
		// Convert event ID to ObjectId
		const eventObjectId = new mongoose.Types.ObjectId(eventId);
		
		// Check if event exists and get pricing
		const event = await Event.findById(eventObjectId);
		if (!event) {
			return NextResponse.json({ error: "Event not found" }, { status: 404 });
		}
		
		// Check registration deadline
		if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
			return NextResponse.json({ error: "Registration deadline has passed" }, { status: 400 });
		}
		
		// Check max attendees limit using actual headcount (attendeeCount)
		if (event.maxAttendees) {
			const headcountAgg = await EventRegistration.aggregate([
				{ $match: { eventId: eventObjectId, registrationStatus: "registered" } },
				{ $group: { _id: null, total: { $sum: { $ifNull: ["$attendeeCount", 1] } } } },
			]);
			const currentRegistrations = headcountAgg[0]?.total || 0;
			
			if (currentRegistrations + safeAttendeeCount > event.maxAttendees) {
				return NextResponse.json({ 
					error: `Event is full. Current: ${currentRegistrations}, Requested: ${safeAttendeeCount}, Max: ${event.maxAttendees}` 
				}, { status: 400 });
			}
		}
		
		// Check for duplicate registrations (case-insensitive email)
		const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (registrationType === "member" && membershipId) {
			// For members, check by membershipId or email
			const existingMemberRegistration = await EventRegistration.findOne({
				eventId: eventObjectId,
				registrationStatus: "registered",
				$or: [{ membershipId }, { email: new RegExp(`^${escapedEmail}$`, "i") }],
			});
			if (existingMemberRegistration) {
				return NextResponse.json({ error: "You have already registered for this event" }, { status: 400 });
			}
		} else {
			// For guests, check by normalized email
			const existingGuestRegistration = await EventRegistration.findOne({
				eventId: eventObjectId,
				email: new RegExp(`^${escapedEmail}$`, "i"),
				registrationStatus: "registered"
			});
			if (existingGuestRegistration) {
				return NextResponse.json({ error: "You have already registered for this event" }, { status: 400 });
			}
		}
		
		// Calculate pricing
		let basePrice = 0;
		if (registrationType === "member") {
			basePrice = event.memberPrice || 0;
		} else {
			basePrice = event.guestPrice || 0;
		}
		
		const paymentAmount = basePrice * safeAttendeeCount;
		const totalPayment = paymentAmount + donationAmount;
		
		// Validate membership for member registrations
		let membershipRef = null;
		if (registrationType === "member") {
			if (!membershipId) {
				return NextResponse.json({ error: "Membership ID is required for member registration" }, { status: 400 });
			}
			
			const membership = await Membership.findOne({ membershipId });
			if (!membership) {
				return NextResponse.json({ error: "Membership not found" }, { status: 404 });
			}
			
			if (membership.membershipStatus !== "approved") {
				return NextResponse.json({ error: "Membership is not active" }, { status: 400 });
			}
			
			membershipRef = membership._id;
		}
		
		// Create registration with safe opaque registrationId + checkInToken
		const generatedRegistrationId = generateRegistrationCode();
		const generatedCheckInToken = generateCheckInToken();

		const registrationData: Record<string, unknown> = {
			eventId: eventObjectId,
			registrationId: generatedRegistrationId,
			checkInToken: generatedCheckInToken,
			registrationType,
			userId: userId ? new mongoose.Types.ObjectId(userId) : null,
			membershipRef,
			attendeeCount: safeAttendeeCount,
			selectedFamilyMembers,
			name: String(name || "").trim(),
			email: normalizedEmail,
			phone: typeof phone === "string" ? phone.trim() : phone,
			address,
			donationAmount,
			paymentAmount,
			paymentStatus: totalPayment > 0 ? "pending" : "free",
		};
		
		// Only set membershipId for members, not for guests
		if (registrationType === "member" && membershipId) {
			registrationData.membershipId = membershipId;
		} else {
			// For guests, add a unique identifier to avoid MongoDB duplicate key conflicts
			registrationData.membershipId = `GUEST_${Date.now()}_${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
		}
		
		const registration = await EventRegistration.create(registrationData);
		
		// Create donation and income records if donation amount > 0
		if (donationAmount > 0) {
			// Create donation record
			const donationData = {
				donorName: name,
				donorEmail: email,
				amount: donationAmount,
				donationPurpose: "event",
				eventId: eventObjectId,
				linkedRegistrationId: registration._id,
				paymentStatus: "pending",
			};
			
			const donation = await Donation.create(donationData);
			
			// Create income record
			const incomeData = {
				eventId: eventObjectId,
				title: `Event Donation - ${event.eventname}`,
				amount: donationAmount,
				sourceType: "donation",
				description: `Donation from ${name} for event registration`,
				referenceId: donation._id.toString(),
			};
			
			await Income.create(incomeData);
		}
		
		// Create income record for registration fee if paymentAmount > 0
		if (paymentAmount > 0) {
			const incomeData = {
				eventId: eventObjectId,
				title: `Event Registration - ${event.eventname}`,
				amount: paymentAmount,
				sourceType: "registration",
				description: `Registration fee from ${name} (${registrationType})`,
				referenceId: registration._id.toString(),
			};
			
			await Income.create(incomeData);
		}
		
		const populatedRegistration = await EventRegistration.findById(registration._id)
			.populate('eventId', 'eventname eventdate eventtime eventvenue eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice')
			.populate('membershipRef', 'firstName lastName email membershipId');

		const eventMode = normalizeEventMode(event.eventMode);
		const hasRawOnlineLink = eventMode !== "physical" && Boolean(normalizeMeetingLink(event.onlineMeetingLink));
		const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://nepalihindu.no").replace(/\/$/, "");
		const recipientLang = await resolveRecipientLanguage({ email: normalizedEmail });
		const trackedJoinUrl = hasRawOnlineLink
			? `${baseUrl}${buildOnlineJoinPath(recipientLang, event._id.toString(), {
					registrationId: generatedRegistrationId,
					token: generatedCheckInToken,
				})}`
			: undefined;
		const resolvedPlatform =
			eventMode !== "physical"
				? (event.onlinePlatform || "").trim() || detectOnlinePlatform(event.onlineMeetingLink) || undefined
				: undefined;

		let emailSent = false;
		try {
			emailSent = await sendEventRegistrationConfirmationEmail({
				name: String(name || "").trim(),
				email: normalizedEmail,
				registrationId: generatedRegistrationId,
				checkInToken: generatedCheckInToken,
				eventId: event._id.toString(),
				eventName: event.eventname,
				eventDescription: event.eventdescription ?? undefined,
				eventDate: event.eventdate ?? undefined,
				eventTime: event.eventtime ?? undefined,
				eventVenue: event.eventvenue ?? undefined,
				eventMode,
				onlineMeetingLink: trackedJoinUrl,
				onlinePlatform: resolvedPlatform,
				registrationType: registrationType === "member" ? "member" : "guest",
				attendeeCount: safeAttendeeCount,
				selectedFamilyMembers,
				paymentAmount,
				donationAmount,
				paymentStatus: totalPayment > 0 ? "pending" : "free",
			});
		} catch (emailErr) {
			console.error("Failed to send event registration QR email:", emailErr);
		}

		const responseObj = populatedRegistration?.toObject ? populatedRegistration.toObject() : populatedRegistration;
		return NextResponse.json({ ...responseObj, emailSent }, { status: 201 });
	} catch (error) {
		console.error("Error creating registration:", error);
		return NextResponse.json({ error: "Failed to create registration" }, { status: 500 });
	}
}

export async function PUT(request: Request) {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		const { id, ...updateData } = body;
		
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid registration ID is required" }, { status: 400 });
		}
		
		// Convert eventId to ObjectId if present
		if (updateData.eventId && typeof updateData.eventId === 'string') {
			updateData.eventId = new mongoose.Types.ObjectId(updateData.eventId);
		}
		
		// Convert userId to ObjectId if present
		if (updateData.userId && typeof updateData.userId === 'string') {
			updateData.userId = new mongoose.Types.ObjectId(updateData.userId);
		}
		
		const registration = await EventRegistration.findByIdAndUpdate(
			id,
			updateData,
			{ new: true, runValidators: true }
		).populate('eventId', 'eventname eventdate eventtime eventvenue eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice')
		 .populate('membershipRef', 'firstName lastName email membershipId');
		
		if (!registration) {
			return NextResponse.json({ error: "Registration not found" }, { status: 404 });
		}
		
		return NextResponse.json(registration, { status: 200 });
	} catch (error) {
		console.error("Error updating registration:", error);
		return NextResponse.json({ error: "Failed to update registration" }, { status: 500 });
	}
}

export async function DELETE(request: Request) {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const { searchParams } = new URL(request.url);
		const id = searchParams.get('id');
		
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid registration ID is required" }, { status: 400 });
		}
		
		const registration = await EventRegistration.findByIdAndDelete(id);
		
		if (!registration) {
			return NextResponse.json({ error: "Registration not found" }, { status: 404 });
		}
		
		return NextResponse.json({ message: "Registration deleted successfully" }, { status: 200 });
	} catch (error) {
		console.error("Error deleting registration:", error);
		return NextResponse.json({ error: "Failed to delete registration" }, { status: 500 });
	}
}
