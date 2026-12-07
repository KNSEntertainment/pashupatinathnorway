import { NextResponse } from "next/server";

// Legacy simulated Vipps endpoint disabled to prevent unauthenticated fake donations.
// Use /api/vipps/create-payment and /api/vipps/confirm-payment instead.
export async function POST() {
	return NextResponse.json(
		{ error: "This endpoint is deprecated. Please use /api/vipps/create-payment." },
		{ status: 410 },
	);
}
