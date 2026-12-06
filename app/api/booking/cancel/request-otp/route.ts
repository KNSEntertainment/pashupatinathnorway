import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import { sendOTP } from "@/lib/otp";
import { extractNorwegianPhoneDigits } from "@/lib/phone";
import { phonesMatch } from "@/lib/bookingCancellation";

function escapeRegex(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
	try {
		const body = await request.json();
		const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
		const phone = typeof body?.phone === "string" ? body.phone.trim() : "";

		if (!email || !phone) {
			return NextResponse.json(
				{ error: "Both email address and phone number are required." },
				{ status: 400 }
			);
		}

		const norwegianDigits = extractNorwegianPhoneDigits(phone);
		if (!norwegianDigits) {
			return NextResponse.json(
				{ error: "Please enter a valid 8-digit Norwegian phone number." },
				{ status: 400 }
			);
		}

		await connectDB();

		const candidateBookings = await Booking.find({
			customerEmail: { $regex: new RegExp(`^${escapeRegex(email)}$`, "i") },
			paymentStatus: "paid",
			status: { $nin: ["cancelled", "declined"] },
		})
			.select("customerPhone")
			.lean();

		const matched = candidateBookings.filter((b) => phonesMatch(b.customerPhone, phone));
		if (matched.length === 0) {
			return NextResponse.json(
				{ error: "No active paid booking found matching that email and phone number." },
				{ status: 404 }
			);
		}

		const otpResult = await sendOTP(phone, {
			purpose: "booking_cancel",
			message: "Your Pashupatinath Norway Temple booking cancellation OTP is",
		});

		if (!otpResult.success) {
			return NextResponse.json(
				{ error: otpResult.error || "Failed to send verification code via SMS." },
				{ status: 400 }
			);
		}

		return NextResponse.json({
			success: true,
			message: "Verification code sent to your phone number via SMS.",
			matchCount: matched.length,
		});
	} catch (error) {
		console.error("[POST /api/booking/cancel/request-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to send verification code." },
			{ status: 500 }
		);
	}
}
