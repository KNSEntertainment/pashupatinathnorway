import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { findPortalMemberByEmail } from "@/lib/data/members";
import { sendOTP } from "@/lib/otp";
import { maskPhoneNumber } from "@/lib/phone";

export async function POST() {
	try {
		const session = await getServerSession(authOptions);

		if (!session?.user?.email) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const membership = await findPortalMemberByEmail(session.user.email);

		if (!membership) {
			return NextResponse.json({ error: "Account not found" }, { status: 404 });
		}

		if (!membership.phone || !String(membership.phone).trim()) {
			return NextResponse.json(
				{
					error:
						"No registered mobile number found on your account. Please update your mobile number in your profile before deleting your account.",
				},
				{ status: 400 },
			);
		}

		const result = await sendOTP(membership.phone, {
			purpose: "account-deletion",
			message: "Your Pashupatinath Norway Temple account deletion verification code is",
		});

		if (!result.success) {
			return NextResponse.json(
				{ error: result.error || "Failed to send verification code" },
				{ status: 400 },
			);
		}

		return NextResponse.json({
			message: "Verification code sent to your registered mobile number.",
			maskedPhone: maskPhoneNumber(membership.phone),
		});
	} catch (error) {
		console.error("Error sending account deletion OTP:", error);
		return NextResponse.json(
			{ error: "Failed to send verification code" },
			{ status: 500 },
		);
	}
}
