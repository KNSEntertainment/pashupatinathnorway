import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import EventRegistration from "@/models/EventRegistration.Model";
import Event from "@/models/Event.Model";
import Membership from "@/models/Membership.Model";
import Donation from "@/models/Donation.Model";
import mongoose from "mongoose";
import { requireAdmin, requireAttendanceAccess } from "@/lib/apiAuth";
import { generateCheckInToken, generateRegistrationCode, buildOnlineJoinPath } from "@/lib/eventPass";
import { sendEventRegistrationConfirmationEmail } from "@/lib/email";
import { detectOnlinePlatform, normalizeEventMode, normalizeMeetingLink } from "@/lib/eventFormat";
import { resolveRecipientLanguage } from "@/lib/communicationLanguage";
import { createVippsPayment, generateVippsReference, getAccessToken, normaliseMSISDN } from "@/lib/vipps";
import { syncVippsPaymentStatus } from "@/lib/vippsDonation";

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
		const safeName = String(name || "").trim();
		const safePhone = typeof phone === "string" ? phone.trim() : "";
		const safeAttendeeCount = Math.max(1, Math.floor(Number(attendeeCount) || 1));
		const safeDonationAmount = Number(donationAmount ?? 0);

		if (!safeName) {
			return NextResponse.json({ error: "Name is required" }, { status: 400 });
		}
		if (!Number.isFinite(safeDonationAmount) || safeDonationAmount < 0) {
			return NextResponse.json({ error: "Invalid donation amount" }, { status: 400 });
		}

		if (!mongoose.Types.ObjectId.isValid(eventId)) {
			return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
		}
		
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

		// Calculate pricing
		const basePrice = registrationType === "member" ? event.memberPrice || 0 : event.guestPrice || 0;
		const paymentAmount = basePrice * safeAttendeeCount;
		const totalPayment = paymentAmount + safeDonationAmount;

		// Validate phone number up front before any Vipps payment or DB writes
		const normalizedPhone = safePhone ? normaliseMSISDN(safePhone) : "";
		if (totalPayment > 0 && (!normalizedPhone || !/^\d{9,15}$/.test(normalizedPhone))) {
			return NextResponse.json(
				{ error: "A valid phone number is required to pay with Vipps." },
				{ status: 400 },
			);
		}
		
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
		
		// Check for duplicate registrations (case-insensitive email)
		const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const existingQuery =
			registrationType === "member" && membershipId
				? {
						eventId: eventObjectId,
						$or: [{ membershipId }, { email: new RegExp(`^${escapedEmail}$`, "i") }],
					}
				: {
						eventId: eventObjectId,
						email: new RegExp(`^${escapedEmail}$`, "i"),
					};

		let existingRegistration = await EventRegistration.findOne(existingQuery);

		// If a previous attempt is still pending with a Vipps reference, sync first to prevent double charges
		if (
			existingRegistration &&
			existingRegistration.registrationStatus === "registered" &&
			existingRegistration.paymentStatus === "pending" &&
			existingRegistration.paymentReference
		) {
			try {
				await syncVippsPaymentStatus(existingRegistration.paymentReference);
				existingRegistration = await EventRegistration.findById(existingRegistration._id);
			} catch (syncErr) {
				console.warn("[EventRegistration] Could not sync previous pending Vipps payment:", syncErr);
			}
		}

		if (
			existingRegistration &&
			existingRegistration.registrationStatus === "registered" &&
			(existingRegistration.paymentStatus === "completed" || existingRegistration.paymentStatus === "free")
		) {
			return NextResponse.json({ error: "You have already registered for this event" }, { status: 400 });
		}

		// Check max attendees limit using actual headcount (excluding this user's retry doc if any)
		if (event.maxAttendees) {
			const matchFilter: Record<string, unknown> = {
				eventId: eventObjectId,
				registrationStatus: "registered",
			};
			if (existingRegistration) {
				matchFilter._id = { $ne: existingRegistration._id };
			}
			const headcountAgg = await EventRegistration.aggregate([
				{ $match: matchFilter },
				{ $group: { _id: null, total: { $sum: { $ifNull: ["$attendeeCount", 1] } } } },
			]);
			const currentRegistrations = headcountAgg[0]?.total || 0;
			
			if (currentRegistrations + safeAttendeeCount > event.maxAttendees) {
				return NextResponse.json({ 
					error: `Event is full. Current: ${currentRegistrations}, Requested: ${safeAttendeeCount}, Max: ${event.maxAttendees}` 
				}, { status: 400 });
			}
		}

		const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://nepalihindu.no").replace(/\/$/, "");
		const recipientLang = await resolveRecipientLanguage({ email: normalizedEmail });

		// If payment is required (paid event or optional donation), create Vipps payment BEFORE persisting DB rows
		let paymentReference: string | undefined;
		let vippsRedirectUrl: string | undefined;
		if (totalPayment > 0) {
			paymentReference = generateVippsReference("evreg", safeName);
			const returnUrl = `${baseUrl}/${recipientLang}/payment-success?reference=${encodeURIComponent(paymentReference)}&type=event-registration`;
			const paymentLabel =
				paymentAmount > 0 && safeDonationAmount > 0
					? "Event + Donation"
					: safeDonationAmount > 0
						? "Event Donation"
						: "Event Registration";
			const paymentDescription = `${paymentLabel} - ${event.eventname}`.slice(0, 100);

			const accessToken = await getAccessToken();
			const vippsPayment = await createVippsPayment(accessToken, {
				amountNOK: totalPayment,
				phoneNumber: safePhone,
				reference: paymentReference,
				paymentDescription,
				returnUrl,
				metadata: {
					eventId: event._id.toString(),
					donorName: safeName,
					donorEmail: normalizedEmail,
					paymentAmount: String(paymentAmount),
					donationAmount: String(safeDonationAmount),
				},
			});
			vippsRedirectUrl = vippsPayment.redirectUrl;
		}
		
		// Create or reuse registration with safe opaque registrationId + checkInToken
		const generatedRegistrationId = generateRegistrationCode();
		const generatedCheckInToken = generateCheckInToken();

		const registrationData: Record<string, unknown> = {
			eventId: eventObjectId,
			registrationId: generatedRegistrationId,
			checkInToken: generatedCheckInToken,
			registrationType,
			userId: userId && mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : null,
			membershipRef,
			attendeeCount: safeAttendeeCount,
			selectedFamilyMembers,
			name: safeName,
			email: normalizedEmail,
			phone: safePhone,
			address,
			donationAmount: safeDonationAmount,
			paymentAmount,
			paymentStatus: totalPayment > 0 ? "pending" : "free",
			paymentReference,
			registrationStatus: "registered",
		};
		
		// Only set membershipId for members, not for guests
		if (registrationType === "member" && membershipId) {
			registrationData.membershipId = membershipId;
		} else {
			// For guests, add a unique identifier to avoid MongoDB duplicate key conflicts
			registrationData.membershipId = existingRegistration?.membershipId?.startsWith("GUEST_")
				? existingRegistration.membershipId
				: `GUEST_${Date.now()}_${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
		}
		
		let registration;
		if (existingRegistration) {
			// Mark any stale pending donation attached to the abandoned attempt as failed
			await Donation.updateMany(
				{ linkedRegistrationId: existingRegistration._id, paymentStatus: "pending" },
				{ $set: { paymentStatus: "failed" } },
			);
			const updateOps: Record<string, unknown> = { $set: registrationData };
			if (!paymentReference) {
				delete registrationData.paymentReference;
				updateOps.$unset = { paymentReference: "" };
			}
			registration = await EventRegistration.findByIdAndUpdate(
				existingRegistration._id,
				updateOps,
				{ new: true, runValidators: true },
			);
		} else {
			registration = await EventRegistration.create(registrationData);
		}
		
		// Create pending Donation linked to Vipps reference if donationAmount > 0.
		// Income records are created ONLY once Vipps confirms payment (in lib/vippsDonation.ts).
		if (safeDonationAmount > 0 && paymentReference) {
			const validMembershipId =
				registrationType === "member" && typeof membershipId === "string" && /^MEM-\d{4}-\d{6}$/.test(membershipId)
					? membershipId
					: undefined;

			await Donation.create({
				donorName: safeName,
				donorEmail: normalizedEmail,
				donorPhone: normalizedPhone,
				address: address || undefined,
				membershipId: validMembershipId,
				userId: userId && mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : undefined,
				amount: safeDonationAmount,
				currency: "NOK",
				donationType: "general",
				donationPurpose: "event",
				eventId: eventObjectId,
				linkedRegistrationId: registration._id,
				paymentStatus: "pending",
				stripeSessionId: paymentReference,
				stripePaymentIntentId: paymentReference,
			});
		}
		
		const populatedRegistration = await EventRegistration.findById(registration._id)
			.populate('eventId', 'eventname eventdate eventtime eventvenue eventMode onlineMeetingLink onlinePlatform memberPrice guestPrice')
			.populate('membershipRef', 'firstName lastName email membershipId');

		const responseObj = populatedRegistration?.toObject ? populatedRegistration.toObject() : populatedRegistration;

		// For paid registrations/donations, defer confirmation email until Vipps payment succeeds
		if (totalPayment > 0 && vippsRedirectUrl && paymentReference) {
			return NextResponse.json(
				{
					...responseObj,
					requiresPayment: true,
					redirectUrl: vippsRedirectUrl,
					reference: paymentReference,
					totalPayment,
					emailSent: false,
				},
				{ status: 201 },
			);
		}

		const eventMode = normalizeEventMode(event.eventMode);
		const hasRawOnlineLink = eventMode !== "physical" && Boolean(normalizeMeetingLink(event.onlineMeetingLink));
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
				name: safeName,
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
				donationAmount: safeDonationAmount,
				paymentStatus: "free",
			});
		} catch (emailErr) {
			console.error("Failed to send event registration QR email:", emailErr);
		}

		return NextResponse.json({ ...responseObj, requiresPayment: false, emailSent }, { status: 201 });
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
