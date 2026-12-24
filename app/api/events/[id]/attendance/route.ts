import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import { requireAttendanceAccess } from "@/lib/apiAuth";
import { generateSelfCheckInCode } from "@/lib/eventPass";
import { isPaidEvent, normalizeEventMode } from "@/lib/eventFormat";

export async function GET(
	_request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid Event ID is required" }, { status: 400 });
		}

		await connectDB();

		const event = await Event.findById(id);
		if (!event) {
			return NextResponse.json({ error: "Event not found" }, { status: 404 });
		}

		if (!event.selfCheckInCode) {
			event.selfCheckInCode = generateSelfCheckInCode();
			if (!event.createdBy) {
				event.createdBy = "system";
			}
			await event.save();
		}

		return NextResponse.json({
			success: true,
			event: {
				id: event._id,
				name: event.eventname,
				enableAttendance: event.enableAttendance,
				attendanceStatus: event.attendanceStatus,
				maxAttendees: event.maxAttendees,
				selfCheckInCode: event.selfCheckInCode,
				eventMode: normalizeEventMode(event.eventMode),
				isPaid: isPaidEvent(event),
			},
		});
	} catch (error) {
		console.error("Get event attendance settings error:", error);
		return NextResponse.json({ error: "Internal server error" }, { status: 500 });
	}
}

export async function PUT(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		const { enableAttendance, attendanceStatus, maxAttendees, regenerateSelfCheckInCode } = await request.json();

		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid Event ID is required" }, { status: 400 });
		}

		await connectDB();

		const event = await Event.findById(id);
		if (!event) {
			return NextResponse.json({ error: "Event not found" }, { status: 404 });
		}

		if (enableAttendance !== undefined) {
			event.enableAttendance = enableAttendance;
		}

		if (attendanceStatus) {
			if (!["not_started", "active", "closed"].includes(attendanceStatus)) {
				return NextResponse.json({ error: "Invalid attendance status" }, { status: 400 });
			}
			event.attendanceStatus = attendanceStatus;
		}

		if (maxAttendees !== undefined) {
			event.maxAttendees = maxAttendees;
		}

		if (regenerateSelfCheckInCode || ((enableAttendance || attendanceStatus === "active") && !event.selfCheckInCode)) {
			event.selfCheckInCode = generateSelfCheckInCode();
		}

		if (!event.createdBy) {
			event.createdBy = "system";
		}

		event.updatedAt = new Date();
		await event.save();

		return NextResponse.json({
			success: true,
			message: "Event attendance settings updated successfully",
			event: {
				id: event._id,
				name: event.eventname,
				enableAttendance: event.enableAttendance,
				attendanceStatus: event.attendanceStatus,
				maxAttendees: event.maxAttendees,
				selfCheckInCode: event.selfCheckInCode,
				eventMode: normalizeEventMode(event.eventMode),
				isPaid: isPaidEvent(event),
			},
		});
	} catch (error) {
		console.error("Update event attendance error:", error);
		return NextResponse.json(
			{
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
			},
			{ status: 500 }
		);
	}
}
