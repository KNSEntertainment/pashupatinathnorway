import { NextResponse } from "next/server";
import Stripe from "stripe";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import Pujari from "@/models/Pujari.Model";
import {
	calculateCancellationPolicy,
	phonesMatch,
	verifyCancellationToken,
} from "@/lib/bookingCancellation";
import { sendBookingCancelledEmails } from "@/lib/email";
import { syncBookingIncome } from "@/lib/bookingIncomeSync";

export async function POST(request: Request) {
	try {
		const body = await request.json();
		const verificationToken = typeof body?.verificationToken === "string" ? body.verificationToken : "";
		const bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
		const isEmergency = Boolean(body?.isEmergency);
		const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

		if (!verificationToken || !bookingId) {
			return NextResponse.json(
				{ error: "Verification token and booking ID are required." },
				{ status: 400 }
			);
		}

		const verified = await verifyCancellationToken(verificationToken);
		if (!verified) {
			return NextResponse.json(
				{ error: "Phone verification session expired. Please verify your OTP again." },
				{ status: 401 }
			);
		}

		await connectDB();

		const booking = await Booking.findById(bookingId);
		if (!booking) {
			return NextResponse.json({ error: "Booking not found." }, { status: 404 });
		}

		if (
			booking.customerEmail.toLowerCase().trim() !== verified.email ||
			!phonesMatch(booking.customerPhone, verified.phone)
		) {
			return NextResponse.json({ error: "Unauthorized for this booking." }, { status: 403 });
		}

		if (booking.status === "cancelled") {
			return NextResponse.json({ error: "This booking is already cancelled." }, { status: 400 });
		}

		if (booking.paymentStatus !== "paid") {
			return NextResponse.json(
				{ error: "Only paid bookings can be cancelled through this flow." },
				{ status: 400 }
			);
		}

		const policy = calculateCancellationPolicy({
			date: booking.date,
			timeSlotLabel: booking.timeSlotLabel,
			totalNOK: booking.totalNOK,
		});

		if (policy.tier === "emergency_24h" && (!isEmergency || !reason)) {
			return NextResponse.json(
				{
					error:
						"Cancellations between 24 and 48 hours before the booking require confirming an emergency situation and providing a brief reason (50% charge applies).",
				},
				{ status: 400 }
			);
		}

		let stripeRefundId = "";
		if (policy.refundAmountNOK > 0 && booking.paymentIntentId) {
			if (!process.env.STRIPE_SECRET_KEY) {
				return NextResponse.json({ error: "Stripe is not configured." }, { status: 500 });
			}
			const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
				apiVersion: "2026-02-25.clover",
			});

			const refund = await stripe.refunds.create({
				payment_intent: booking.paymentIntentId,
				amount: policy.refundAmountNOK * 100,
				reason: "requested_by_customer",
				metadata: {
					bookingRef: booking.bookingRef,
					cancellationTier: policy.tier,
					feePercent: String(policy.feePercent),
					refundPercent: String(policy.refundPercent),
				},
			});
			stripeRefundId = refund.id;
		}

		booking.status = "cancelled";
		if (policy.refundAmountNOK > 0) {
			booking.paymentStatus = "refunded";
		}
		booking.cancelledAt = new Date();
		booking.cancellationReason = reason;
		booking.isEmergencyCancellation = policy.tier === "emergency_24h" ? true : isEmergency;
		booking.cancellationTier = policy.tier;
		booking.cancellationFeePercent = policy.feePercent;
		booking.cancellationFeeNOK = policy.feeAmountNOK;
		booking.refundAmountNOK = policy.refundAmountNOK;
		booking.stripeRefundId = stripeRefundId;
		// Deactivate gate keybox PIN upon cancellation
		booking.pinCodeEncrypted = "";
		booking.pinLastTwo = "";

		await booking.save();

		try {
			await syncBookingIncome(booking);
		} catch (incomeErr) {
			console.error("[POST /api/booking/cancel/confirm] Failed syncing Income after cancellation:", incomeErr);
		}

		const pujariRecipients: Array<{ email: string; name: string }> = [];
		if (booking.pujariId) {
			const pj = await Pujari.findById(booking.pujariId).lean<{ email?: string; name?: string } | null>();
			if (pj?.email) {
				pujariRecipients.push({ email: pj.email, name: pj.name || booking.pujariName || "Pujari" });
			}
		} else if (booking.category !== "hall") {
			const activePujaris = await Pujari.find({ isActive: true })
				.select("email name")
				.lean<Array<{ email?: string; name?: string }>>();
			for (const pj of activePujaris) {
				if (pj.email) {
					pujariRecipients.push({ email: pj.email, name: pj.name || "Pujari" });
				}
			}
		}

		const emailResult = await sendBookingCancelledEmails({
			bookingRef: booking.bookingRef,
			customerName: booking.customerName,
			customerEmail: booking.customerEmail,
			customerPhone: booking.customerPhone,
			serviceTitle: booking.serviceTitle,
			hallTitle: booking.hallTitle,
			date: booking.date,
			timeSlot: booking.timeSlotLabel,
			totalNOK: booking.totalNOK,
			feePercent: policy.feePercent,
			feeAmountNOK: policy.feeAmountNOK,
			refundAmountNOK: policy.refundAmountNOK,
			stripeRefundId,
			isEmergency: booking.isEmergencyCancellation,
			reason,
			pujariRecipients,
		});

		return NextResponse.json({
			success: true,
			booking: {
				_id: String(booking._id),
				bookingRef: booking.bookingRef,
				status: booking.status,
				paymentStatus: booking.paymentStatus,
				feePercent: policy.feePercent,
				feeAmountNOK: policy.feeAmountNOK,
				refundAmountNOK: policy.refundAmountNOK,
				stripeRefundId,
			},
			emailResult,
		});
	} catch (error) {
		console.error("[POST /api/booking/cancel/confirm] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to cancel booking." },
			{ status: 500 }
		);
	}
}
