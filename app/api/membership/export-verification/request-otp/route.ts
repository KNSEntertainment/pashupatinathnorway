import { NextRequest, NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { verifySameOriginMutation } from "@/lib/requestSecurity";
import { extractNorwegianPhoneDigits } from "@/lib/phone";
import { sendOTP } from "@/lib/otp";
import {
	EXPORT_TYPE_LABELS,
	MEMBERSHIP_EXPORT_OTP_PURPOSE,
	getRequestMetadata,
	isValidExportType,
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
		const { ipAddress, userAgent } = getRequestMetadata(request);

		if (!isValidExportType(exportType)) {
			return NextResponse.json({ error: "Invalid export type." }, { status: 400 });
		}

		if (!reasonCheck.ok) {
			return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
		}

		if (!actor.phone) {
			await recordExportAuditEvent({
				action: "membership_export_otp_failed",
				actor,
				status: "failed",
				ipAddress,
				userAgent,
				details: {
					exportType,
					reason: reasonCheck.reason,
					summary: "No registered mobile number on admin account",
				},
				errorMessage: "No registered mobile number on admin account",
			});
			return NextResponse.json(
				{
					error:
						"No registered Norwegian mobile number is linked to your admin account. Add your mobile number in Dashboard → Users (or your member profile) before downloading membership data.",
				},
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
					summary: "Entered mobile number did not match registered admin phone",
				},
				errorMessage: "Mobile number mismatch",
			});
			return NextResponse.json(
				{
					error: `The mobile number you entered does not match the registered number on your account (${actor.maskedPhone}).`,
				},
				{ status: 403 },
			);
		}

		const otpResult = await sendOTP(actor.phone, {
			purpose: MEMBERSHIP_EXPORT_OTP_PURPOSE,
			message: `Your Pashupatinath Norway Temple verification code for ${EXPORT_TYPE_LABELS[exportType]} is`,
		});

		if (!otpResult.success) {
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
				},
				errorMessage: otpResult.error || "Failed to send OTP SMS",
			});
			return NextResponse.json(
				{ error: otpResult.error || "Failed to send verification code via SMS." },
				{ status: 400 },
			);
		}

		await recordExportAuditEvent({
			action: "membership_export_otp_requested",
			actor,
			status: "initiated",
			ipAddress,
			userAgent,
			details: {
				exportType,
				reason: reasonCheck.reason,
				verifiedPhoneMasked: actor.maskedPhone,
				summary: `OTP sent for ${EXPORT_TYPE_LABELS[exportType]}`,
			},
		});

		return NextResponse.json({
			success: true,
			message: `Verification code sent via SMS to ${actor.maskedPhone}.`,
			maskedPhone: actor.maskedPhone,
			expiresInSeconds: 300,
		});
	} catch (error) {
		console.error("[POST /api/membership/export-verification/request-otp] Error:", error);
		return NextResponse.json(
			{ error: "Failed to send verification code." },
			{ status: 500 },
		);
	}
}
