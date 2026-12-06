import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import { verifyOTP } from "@/lib/otp";
import {
	calculateCancellationPolicy,
	phonesMatch,
	signCancellationToken,
} from "@/lib/bookingCancellation";

function escapeRegex(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
	try {
		const body = await request.json();
		const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
		const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
		const code = typeof body?.code === "string" ? body.code.trim() : "";

		if (!email || !phone || !code) {
			return NextResponse.json(
				{ error: "Email, phone number, and OTP code are required." },
				{ status: 400 }
			);
		}

		const otpCheck = await verifyOTP(phone, code, { purpose: "booking_cancel" });
		if (!otpCheck.success) {
			return NextResponse.json(
				{ error: otpCheck.error || "Invalid or expired OTP code." },
				{ status: 400 }
			);
		}

		await connectDB();

		const bookings = await Booking.find({
			customerEmail: { $regex: new RegExp(`^${escapeRegex(email)}$`, "i") },
			paymentStatus: { $in: ["paid", "refunded"] },
			status: { $ne: "pending_payment" },
		})
			.select("-pinCodeEncrypted")
			.sort({ date: 1, createdAt: -1 })
			.lean();

		const matching = bookings
			.filter((b) => phonesMatch(b.customerPhone, phone))
			.map((b) => ({
				_id: String(b._id),
				bookingRef: b.bookingRef,
				category: b.category,
				serviceTitle: b.serviceTitle,
				hallTitle: b.hallTitle || "",
				locationType: b.locationType,
				pujariName: b.pujariName,
				date: b.date,
				timeSlotLabel: b.timeSlotLabel,
				totalNOK: b.totalNOK,
				paymentStatus: b.paymentStatus,
				status: b.status,
				pujariStatus: b.pujariStatus,
				refundAmountNOK: b.refundAmountNOK || 0,
				cancellationFeeNOK: b.cancellationFeeNOK || 0,
				policy:
					b.status !== "cancelled" && b.status !== "declined" && b.paymentStatus === "paid"
						? calculateCancellationPolicy({
								date: b.date,
								timeSlotLabel: b.timeSlotLabel,
								totalNOK: b.totalNOK,
						  })
						: null,
			}));

		const verificationToken = await signCancellationToken({ email, phone });

		return NextResponse.json({
			verified: true,
			verificationToken,
			bookings: matching,
		});
	} catch (error) {
		console.error("[POST /api/booking/cancel/verify-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to verify OTP and fetch bookings." },
			{ status: 500 }
		);
	}
}
