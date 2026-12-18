import { NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { resolveAdminVerificationActor } from "@/lib/membership/exportVerification";

export async function GET() {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const actor = await resolveAdminVerificationActor(auth.session!.user);
		if (!actor) {
			return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
		}

		return NextResponse.json(
			{
				hasRegisteredPhone: Boolean(actor.phone),
				maskedPhone: actor.maskedPhone,
				phoneSource: actor.phoneSource,
			},
			{
				headers: {
					"Cache-Control": "no-store",
				},
			},
		);
	} catch (error) {
		console.error("[GET /api/membership/export-verification/status] Error:", error);
		return NextResponse.json(
			{ error: "Failed to check export verification status." },
			{ status: 500 },
		);
	}
}
