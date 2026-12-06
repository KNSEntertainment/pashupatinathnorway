import { NextResponse } from "next/server";
import { confirmDemoBookingSession } from "@/lib/demoBooking";

export async function POST(request: Request) {
	try {
		const body = await request.json();
		const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";

		if (!sessionId) {
			return NextResponse.json({ error: "Stripe session ID is required" }, { status: 400 });
		}

		const confirmed = await confirmDemoBookingSession(sessionId);
		return NextResponse.json(confirmed);
	} catch (error) {
		console.error("[DemoBooking Confirm] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to verify demo booking" },
			{ status: 400 }
		);
	}
}
