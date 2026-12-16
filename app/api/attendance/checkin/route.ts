import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { requireAttendanceAccess } from "@/lib/apiAuth";
import { performEventCheckIn } from "@/lib/attendanceCheckin";

export async function POST(request: NextRequest) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const body = await request.json();
		const { eventId, qrData, registrationId, memberId, membershipId, notes } = body || {};

		if (!eventId) {
			return NextResponse.json({ error: "Event ID is required." }, { status: 400 });
		}

		if (!qrData && !registrationId && !memberId && !membershipId) {
			return NextResponse.json(
				{ error: "Provide a QR code, registration ID, or member ID to check in." },
				{ status: 400 }
			);
		}

		await connectDB();

		const sessionUser = auth.session?.user;
		const result = await performEventCheckIn(
			{
				eventId,
				qrData,
				registrationId,
				memberId,
				membershipId,
			},
			{
				markedBy: sessionUser?.id || sessionUser?.email || "attendance-scanner",
				scannerName: sessionUser?.name || sessionUser?.email || "Admin",
				scannerRole: sessionUser?.role || "admin",
				notes,
			}
		);

		return NextResponse.json(result.payload, { status: result.status });
	} catch (error) {
		console.error("Unified attendance check-in error:", error);
		return NextResponse.json(
			{
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
			},
			{ status: 500 }
		);
	}
}
