import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { requireAttendanceAccess } from "@/lib/apiAuth";
import { performEventCheckIn, performWalkInGuestCheckIn } from "@/lib/attendanceCheckin";

export async function POST(request: NextRequest) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const body = await request.json();
		const {
			eventId,
			qrData,
			registrationId,
			memberId,
			membershipId,
			notes,
			attendanceMode,
			guest,
		} = body || {};

		if (!eventId) {
			return NextResponse.json({ error: "Event ID is required." }, { status: 400 });
		}

		await connectDB();

		const sessionUser = auth.session?.user;
		const actor = {
			markedBy: sessionUser?.id || sessionUser?.email || "attendance-scanner",
			scannerName: sessionUser?.name || sessionUser?.email || "Admin",
			scannerRole: sessionUser?.role || "admin",
			notes,
		};

		// Walk-in guest check-in (staff/volunteer entered name + phone, optional email & party size)
		if (guest && typeof guest === "object") {
			const mode = attendanceMode === "online" || guest.attendanceMode === "online" ? "online" : "in_person";
			const result = await performWalkInGuestCheckIn(
				{
					eventId,
					name: guest.name,
					phone: guest.phone,
					email: guest.email,
					attendeeCount: guest.attendeeCount,
					attendanceMode: mode,
					checkInSource: "walk_in_guest",
				},
				actor
			);
			return NextResponse.json(result.payload, { status: result.status });
		}

		if (!qrData && !registrationId && !memberId && !membershipId) {
			return NextResponse.json(
				{ error: "Provide a QR code, registration ID, member ID, or guest details to check in." },
				{ status: 400 }
			);
		}

		const result = await performEventCheckIn(
			{
				eventId,
				qrData,
				registrationId,
				memberId,
				membershipId,
				attendanceMode: attendanceMode === "online" ? "online" : "in_person",
			},
			actor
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
