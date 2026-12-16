import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { sendOTP } from "@/lib/otp";
import { extractNorwegianPhoneDigits, maskPhoneNumber } from "@/lib/phone";
import {
	ADULT_MINIMUM_AGE,
	calculateAgeFromPersonalNumber,
	isAdultAge,
	normalizePersonalNumber,
	validateNorwegianPersonalNumber,
} from "@/lib/membership";
import {
	PARENT_NOT_FOUND_PUBLIC_ERROR,
	validateParentEligibilityForAddChild,
} from "@/lib/membership/parentVerification";

export async function POST(req: NextRequest) {
	try {
		const body = await req.json();
		const personalNumber = normalizePersonalNumber(String(body?.personalNumber || ""));
		const phoneDigits = extractNorwegianPhoneDigits(String(body?.phone || ""));

		if (!/^\d{11}$/.test(personalNumber) || !validateNorwegianPersonalNumber(personalNumber)) {
			return NextResponse.json(
				{ error: "Please enter a valid 11-digit Norwegian personal number." },
				{ status: 400 },
			);
		}

		const age = calculateAgeFromPersonalNumber(personalNumber);
		if (!isAdultAge(age)) {
			return NextResponse.json(
				{ error: `Parent or guardian must be at least ${ADULT_MINIMUM_AGE} years old.` },
				{ status: 400 },
			);
		}

		if (!phoneDigits) {
			return NextResponse.json(
				{ error: "Please enter a valid 8-digit Norwegian mobile number." },
				{ status: 400 },
			);
		}

		await connectDB();

		const parent = await Membership.findOne({ personalNumber })
			.select("_id membershipType membershipStatus personalNumber phone address city postalCode")
			.lean<{
				_id: unknown;
				membershipType?: string;
				membershipStatus?: string;
				personalNumber?: string;
				phone?: string;
				address?: string;
				city?: string;
				postalCode?: string;
			} | null>();

		const eligibility = validateParentEligibilityForAddChild(parent, phoneDigits);
		if (!eligibility.ok && eligibility.reason !== "incomplete_address") {
			return NextResponse.json({ error: PARENT_NOT_FOUND_PUBLIC_ERROR }, { status: 404 });
		}

		const otpResult = await sendOTP(phoneDigits, {
			purpose: "parent_add_child",
			message: "Your Pashupatinath Norway Temple verification code to add a child membership is",
		});

		if (!otpResult.success) {
			return NextResponse.json(
				{ error: otpResult.error || "Failed to send verification code via SMS." },
				{ status: 400 },
			);
		}

		return NextResponse.json({
			success: true,
			maskedPhone: maskPhoneNumber(phoneDigits),
			message: "Verification code sent to your registered mobile number.",
		});
	} catch (error) {
		console.error("[POST /api/membership/parent-child/request-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to send verification code." },
			{ status: 500 },
		);
	}
}
