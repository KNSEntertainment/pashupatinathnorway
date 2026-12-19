import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import Subscriber from "@/models/Subscriber.Model";
import Donation from "@/models/Donation.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import Message from "@/models/Message.Model";
import InternalMessage from "@/models/InternalMessage.Model";
import Order from "@/models/Order.Model";
import Attendance from "@/models/Attendance.Model";
import Booking from "@/models/Booking.Model";
import Pujari from "@/models/Pujari.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import Election from "@/models/Election.Model";
import { findPortalMemberByEmail } from "@/lib/data/members";
import { verifyOTP } from "@/lib/otp";
import { deleteFromCloudinary } from "@/utils/saveFileToCloudinaryUtils";

function escapeRegex(value) {
	return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function DELETE(request) {
	try {
		const session = await getServerSession(authOptions);

		if (!session?.user?.email) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		let body;
		try {
			body = await request.json();
		} catch {
			return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
		}

		const { email, otpCode, code } = body || {};
		const verificationCode = String(otpCode ?? code ?? "").trim();
		const normalizedEmail = session.user.email.trim().toLowerCase();
		const emailRegex = new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i");

		if (email && email.trim().toLowerCase() !== normalizedEmail) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		if (!/^\d{4}$/.test(verificationCode)) {
			return NextResponse.json(
				{ error: "A valid 4-digit OTP verification code is required." },
				{ status: 400 },
			);
		}

		await connectDB();

		// Get user's adult membership record (exclude Children sharing parent email)
		const membership = await findPortalMemberByEmail(normalizedEmail);

		if (!membership) {
			return NextResponse.json({ error: "Account not found" }, { status: 404 });
		}

		if (!membership.phone || !String(membership.phone).trim()) {
			return NextResponse.json(
				{ error: "No registered mobile number found on your account." },
				{ status: 400 },
			);
		}

		// Verify OTP against the user's registered mobile number before deleting anything
		const otpVerification = await verifyOTP(membership.phone, verificationCode, {
			purpose: "account-deletion",
		});

		if (!otpVerification.success) {
			return NextResponse.json(
				{ error: otpVerification.error || "Invalid or expired verification code." },
				{ status: 400 },
			);
		}

		const deletedDataSummary = {
			membership: 0,
			subscriber: 0,
			eventRegistrations: 0,
			messages: 0,
			internalMessages: 0,
			attendance: 0,
			pendingBookings: 0,
			voterParticipation: 0,
			pujariDeactivated: 0,
			electionCandidateProfilesScrubbed: 0,
		};

		// Statutory retention under Bokføringsloven § 13 (5 years) / GDPR Art. 17(3)(b)
		const retainedForLegalCompliance = {
			donations: 0,
			orders: 0,
			financialBookings: 0,
		};

		try {
			// Best-effort deletion of Cloudinary profile photo (never blocks erasure)
			if (membership.profilePhoto && membership.profilePhoto.includes("res.cloudinary.com")) {
				try {
					await deleteFromCloudinary(membership.profilePhoto, "image");
				} catch (photoError) {
					console.error("Best-effort Cloudinary profile photo cleanup failed:", photoError);
				}
			}

			// 1. Delete non-statutory personal data
			const [
				subscriberResult,
				eventRegResult,
				messageResult,
				internalMsgResult,
				attendanceResult,
				pendingBookingResult,
				voterParticipationResult,
			] = await Promise.all([
				Subscriber.deleteOne({ subscriber: emailRegex }),
				EventRegistration.deleteMany({
					$or: [{ email: emailRegex }, { membershipRef: membership._id }],
				}),
				Message.deleteMany({ email: emailRegex }),
				InternalMessage.deleteMany({
					$or: [{ recipient: membership._id }, { sender: membership._id }],
				}),
				Attendance.deleteMany({
					$or: [{ memberEmail: emailRegex }, { memberId: membership._id }],
				}),
				Booking.deleteMany({
					customerEmail: emailRegex,
					paymentStatus: "pending",
					status: "pending_payment",
				}),
				VoterParticipation.deleteMany({ memberId: membership._id }),
			]);

			deletedDataSummary.subscriber = subscriberResult.deletedCount;
			deletedDataSummary.eventRegistrations = eventRegResult.deletedCount;
			deletedDataSummary.messages = messageResult.deletedCount;
			deletedDataSummary.internalMessages = internalMsgResult.deletedCount;
			deletedDataSummary.attendance = attendanceResult.deletedCount;
			deletedDataSummary.pendingBookings = pendingBookingResult.deletedCount;
			deletedDataSummary.voterParticipation = voterParticipationResult.deletedCount;

			// 2. Deactivate Pujari profile without breaking historical booking references
			const pujariResult = await Pujari.updateOne(
				{ membershipRef: membership._id },
				{
					$set: {
						isActive: false,
						phone: "",
						bio: { en: "", no: "", ne: "" },
						availableDates: [],
					},
				},
			);
			deletedDataSummary.pujariDeactivated = pujariResult.modifiedCount;

			// 3. Scrub optional manifesto/photo on past election candidate records while preserving election integrity
			const electionResult = await Election.updateMany(
				{ "candidates.membershipRef": membership._id },
				{
					$set: {
						"candidates.$[cand].manifesto": "",
						"candidates.$[cand].photoUrl": "",
					},
				},
				{ arrayFilters: [{ "cand.membershipRef": membership._id }] },
			);
			deletedDataSummary.electionCandidateProfilesScrubbed = electionResult.modifiedCount;

			// 4. Preserve statutory financial records (Bokføringsloven § 13: 5-year retention),
			//    decoupling portal links and scrubbing non-accounting notes/PINs.
			const donationCount = await Donation.countDocuments({ donorEmail: emailRegex });
			if (donationCount > 0) {
				await Donation.updateMany(
					{ donorEmail: emailRegex },
					{ $unset: { userId: "", linkedRegistrationId: "" } },
				);
				retainedForLegalCompliance.donations = donationCount;
			}

			const orderCount = await Order.countDocuments({ "customerInfo.email": emailRegex });
			if (orderCount > 0) {
				retainedForLegalCompliance.orders = orderCount;
			}

			const financialBookingCount = await Booking.countDocuments({
				customerEmail: emailRegex,
				paymentStatus: { $in: ["paid", "refunded", "failed"] },
			});
			if (financialBookingCount > 0) {
				await Booking.updateMany(
					{
						customerEmail: emailRegex,
						paymentStatus: { $in: ["paid", "refunded", "failed"] },
						status: { $in: ["completed", "cancelled", "declined"] },
					},
					{
						$set: {
							homeAddress: "",
							gotraOrNotes: "",
							pinCodeEncrypted: "",
							pinLastTwo: "",
						},
					},
				);
				retainedForLegalCompliance.financialBookings = financialBookingCount;
			}

			// 5. Delete membership record
			const membershipResult = await Membership.deleteOne({ _id: membership._id });
			deletedDataSummary.membership = membershipResult.deletedCount;

			console.log(`GDPR account deletion completed for ${normalizedEmail} at ${new Date().toISOString()}`);

			return NextResponse.json({
				message:
					"Your account and personal profile data have been permanently deleted. Any completed financial records (donations, store orders, or paid bookings) are retained in isolated accounting archives for 5 years strictly as required by the Norwegian Bookkeeping Act (Bokføringsloven § 13) and GDPR Article 17(3)(b).",
				deletedDataSummary,
				retainedForLegalCompliance,
			});
		} catch (deletionError) {
			console.error("Error during GDPR account deletion:", deletionError);
			return NextResponse.json(
				{
					message: "Account deleted with some data cleanup issues. Please contact support.",
					error: "Partial deletion completed",
				},
				{ status: 207 },
			);
		}
	} catch (error) {
		console.error("Error deleting account:", error);
		return NextResponse.json(
			{ error: "Failed to delete account" },
			{ status: 500 },
		);
	}
}
