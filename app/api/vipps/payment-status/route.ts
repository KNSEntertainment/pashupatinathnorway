import { NextRequest, NextResponse } from "next/server";
import { syncVippsPaymentStatus } from "@/lib/vippsDonation";

export async function GET(request: NextRequest) {
	try {
		const { searchParams } = new URL(request.url);
		const reference = searchParams.get("reference");

		if (!reference) {
			return NextResponse.json({ error: "reference query param is required" }, { status: 400 });
		}

		const result = await syncVippsPaymentStatus(reference);
		return NextResponse.json(result);
	} catch (error) {
		console.error("[Vipps] payment-status error:", error);
		return NextResponse.json(
			{
				error: "Failed to fetch payment status",
				details: error instanceof Error ? error.message : String(error),
			},
			{ status: 500 },
		);
	}
}
