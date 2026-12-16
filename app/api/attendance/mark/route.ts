import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import Attendance from "@/models/Attendance.Model";
import { requireAttendanceAccess } from "@/lib/apiAuth";
import { performEventCheckIn } from "@/lib/attendanceCheckin";

export async function POST(request: NextRequest) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const { personalNumber, memberId, membershipId, registrationId, qrData, eventId, markedBy, notes, scannerName, scannerRole } =
			await request.json();

		if (!eventId) {
			return NextResponse.json({ error: "Event ID is required" }, { status: 400 });
		}

		if (!personalNumber && !memberId && !membershipId && !registrationId && !qrData) {
			return NextResponse.json(
				{ error: "Member identifier, registration ID, or QR data is required" },
				{ status: 400 }
			);
		}

		await connectDB();

		const result = await performEventCheckIn(
			{
				eventId,
				qrData,
				registrationId,
				memberId,
				membershipId,
				personalNumber,
			},
			{
				markedBy: markedBy || auth.session?.user?.id || "attendance-scanner",
				scannerName: scannerName || auth.session?.user?.name || auth.session?.user?.email || "Admin",
				scannerRole: scannerRole || auth.session?.user?.role || "admin",
				notes,
			}
		);

		return NextResponse.json(result.payload, { status: result.status });
	} catch (error) {
		console.error("Attendance marking error:", error);
		return NextResponse.json(
			{
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
			},
			{ status: 500 }
		);
	}
}

export async function GET(request: NextRequest) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const { searchParams } = new URL(request.url);
		const eventId = searchParams.get("eventId");

		if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
			return NextResponse.json({ error: "Valid Event ID is required" }, { status: 400 });
		}

		await connectDB();

		const attendanceRecords = await Attendance.find({ eventId })
			.select("-memberPersonalNumber")
			.populate("memberId", "firstName lastName email phone membershipId")
			.sort({ checkInTime: -1 });

		const event = await Event.findById(eventId);

		return NextResponse.json({
			success: true,
			event,
			attendance: attendanceRecords,
			totalAttendees: attendanceRecords.reduce((sum, rec) => sum + (rec.attendeeCount || 1), 0),
			totalRecords: attendanceRecords.length,
		});
	} catch (error) {
		console.error("Get attendance error:", error);
		return NextResponse.json(
			{
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
			},
			{ status: 500 }
		);
	}
}
