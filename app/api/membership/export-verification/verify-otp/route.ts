import { NextRequest, NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { verifySameOriginMutation } from "@/lib/requestSecurity";
import { extractNorwegianPhoneDigits } from "@/lib/phone";
import { verifyOTP } from "@/lib/otp";
import {
	EXPORT_TYPE_LABELS,
	MEMBERSHIP_EXPORT_OTP_PURPOSE,
	getRequestMetadata,
	isValidExportType,
	issueExportGrant,
	phonesMatchNorwegianDigits,
	recordExportAuditEvent,
	resolveAdminVerificationActor,
	validateExportReason,
} from "@/lib/membership/exportVerification";

export async function POST(request: NextRequest) {
	try {
		const csrfError = verifySameOriginMutation(request);
		if (csrfError) return csrfError;

		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const actor = await resolveAdminVerificationActor(auth.session!.user);
		if (!actor) {
			return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
		}

		const body = await request.json().catch(() => ({}));
		const exportType = body?.exportType;
		const reasonCheck = validateExportReason(body?.reason);
		const inputPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
		const code = typeof body?.code === "string" ? body.code.trim() : "";
		const { ipAddress, userAgent } = getRequestMetadata(request);

		if (!isValidExportType(exportType)) {
			return NextResponse.json({ error: "Invalid export type." }, { status: 400 });
		}

		if (!reasonCheck.ok) {
			return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
		}

		if (!actor.phone) {
			return NextResponse.json(
				{ error: "No registered mobile number is linked to your admin account." },
				{ status: 400 },
			);
		}

		if (!inputPhone || !extractNorwegianPhoneDigits(inputPhone)) {
			return NextResponse.json(
				{ error: "Please enter a valid 8-digit Norwegian mobile number." },
				{ status: 400 },
			);
		}

		if (!phonesMatchNorwegianDigits(actor.phone, inputPhone)) {
			await recordExportAuditEvent({
				action: "membership_export_otp_failed",
				actor,
				status: "failed",
				ipAddress,
				userAgent,
				details: {
					exportType,
					reason: reasonCheck.reason,
					verifiedPhoneMasked: actor.maskedPhone,
					summary: "Phone mismatch during OTP verification",
				},
				errorMessage: "Mobile number mismatch",
			});
			return NextResponse.json(
				{ error: "Mobile number does not match the registered number on your account." },
				{ status: 403 },
			);
		}

		if (!/^\d{4}$/.test(code)) {
			return NextResponse.json(
				{ error: "Please enter the 4-digit verification code sent to your mobile." },
				{ status: 400 },
			);
		}

		const otpCheck = await verifyOTP(actor.phone, code, {
			purpose: MEMBERSHIP_EXPORT_OTP_PURPOSE,
		});

		if (!otpCheck.success) {
			await recordExportAuditEvent({
				action: "membership_export_otp_failed",
				actor,
				status: "failed",
				ipAddress,
				userAgent,
				details: {
					exportType,
					reason: reasonCheck.reason,
					verifiedPhoneMasked: actor.maskedPhone,
					summary: `OTP verification failed for ${EXPORT_TYPE_LABELS[exportType]}`,
				},
				errorMessage: otpCheck.error || "Invalid or expired OTP",
			});
			return NextResponse.json(
				{ error: otpCheck.error || "Invalid or expired verification code." },
				{ status: 400 },
			);
		}

		const grant = await issueExportGrant({
			actor,
			exportType,
			reason: reasonCheck.reason,
			ipAddress,
			userAgent,
		});

		return NextResponse.json({
			success: true,
			verificationToken: grant.token,
			expiresAt: grant.expiresAt.toISOString(),
			maskedPhone: grant.maskedPhone,
		});
	} catch (error) {
		console.error("[POST /api/membership/export-verification/verify-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to verify OTP code." },
			{ status: 500 },
		);
	}
}
