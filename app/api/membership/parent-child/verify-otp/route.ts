import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { verifyOTP } from "@/lib/otp";
import { extractNorwegianPhoneDigits } from "@/lib/phone";
import { normalizePersonalNumber, validateNorwegianPersonalNumber } from "@/lib/membership";
import {
	PARENT_NOT_FOUND_PUBLIC_ERROR,
	signParentAddChildToken,
	validateParentEligibilityForAddChild,
} from "@/lib/membership/parentVerification";
import { findExistingChildrenForParent } from "@/lib/membership/serverHelpers";

export async function POST(req: NextRequest) {
	try {
		const body = await req.json();
		const personalNumber = normalizePersonalNumber(String(body?.personalNumber || ""));
		const phoneDigits = extractNorwegianPhoneDigits(String(body?.phone || ""));
		const code = typeof body?.code === "string" ? body.code.trim() : "";

		if (!/^\d{11}$/.test(personalNumber) || !validateNorwegianPersonalNumber(personalNumber)) {
			return NextResponse.json(
				{ error: "Please enter a valid 11-digit Norwegian personal number." },
				{ status: 400 },
			);
		}

		if (!phoneDigits || !/^\d{4}$/.test(code)) {
			return NextResponse.json(
				{ error: "Phone number and 4-digit verification code are required." },
				{ status: 400 },
			);
		}

		const otpCheck = await verifyOTP(phoneDigits, code, { purpose: "parent_add_child" });
		if (!otpCheck.success) {
			return NextResponse.json(
				{ error: otpCheck.error || "Invalid or expired verification code." },
				{ status: 400 },
			);
		}

		await connectDB();

		const parent = await Membership.findOne({ personalNumber })
			.select("_id firstName middleName lastName email phone address city postalCode membershipType membershipStatus personalNumber familyMembers")
			.lean<{
				_id: unknown;
				firstName?: string;
				middleName?: string;
				lastName?: string;
				email?: string;
				phone?: string;
				address?: string;
				city?: string;
				postalCode?: string;
				membershipType?: string;
				membershipStatus?: string;
				personalNumber?: string;
				familyMembers?: Array<{ personalNumber?: string }>;
			} | null>();

		const eligibility = validateParentEligibilityForAddChild(parent, phoneDigits);
		if (!eligibility.ok) {
			const status = eligibility.reason === "incomplete_address" ? 400 : 404;
			return NextResponse.json(
				{
					error:
						eligibility.reason === "incomplete_address"
							? eligibility.error
							: PARENT_NOT_FOUND_PUBLIC_ERROR,
				},
				{ status },
			);
		}

		const parentVerificationToken = await signParentAddChildToken({
			parentId: String(parent!._id),
			parentPersonalNumber: eligibility.parentPersonalNumber,
			parentPhone: eligibility.parentPhoneDigits,
		});

		const existingChildren = await findExistingChildrenForParent({
			personalNumber: eligibility.parentPersonalNumber,
			email: parent!.email,
			familyMembers: parent!.familyMembers,
		});

		return NextResponse.json({
			verified: true,
			parentVerificationToken,
			parentSummary: {
				firstName: parent!.firstName || "",
				middleName: parent!.middleName || "",
				lastName: parent!.lastName || "",
				email: parent!.email || "",
				phone: eligibility.parentPhoneDigits,
				address: parent!.address || "",
				city: parent!.city || "",
				postalCode: parent!.postalCode || "",
			},
			existingChildren,
		});
	} catch (error) {
		console.error("[POST /api/membership/parent-child/verify-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to verify code." },
			{ status: 500 },
		);
	}
}
