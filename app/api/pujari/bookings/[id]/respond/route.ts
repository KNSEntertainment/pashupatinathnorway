import { NextResponse } from "next/server";
import { getAuthenticatedPujari } from "@/lib/pujariAuth";
import Booking from "@/models/Booking.Model";
import { sendPujariDecisionEmails } from "@/lib/email";

export async function POST(
	request: Request,
	context: { params: Promise<{ id: string }> }
) {
	const { pujari } = await getAuthenticatedPujari();
	if (!pujari) {
		return NextResponse.json({ error: "Pujari access required" }, { status: 403 });
	}

	try {
		const { id } = await context.params;
		const body = await request.json();
		const action = body?.action as "accepted" | "declined" | "remarks_updated";
		const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
		const remarks = typeof body?.remarks === "string" ? body.remarks.trim() : "";

		if (!["accepted", "declined", "remarks_updated"].includes(action)) {
			return NextResponse.json({ error: "Invalid Pujari action" }, { status: 400 });
		}

		if (action === "declined" && !reason) {
			return NextResponse.json(
				{ error: "Please provide a reason when declining a booking request" },
				{ status: 400 }
			);
		}

		const booking = await Booking.findById(id);
		if (!booking) {
			return NextResponse.json({ error: "Booking not found" }, { status: 404 });
		}

		if (booking.pujariId && String(booking.pujariId) !== String(pujari._id)) {
			return NextResponse.json(
				{ error: "This booking is assigned to a different Pujari" },
				{ status: 403 }
			);
		}

		if (action === "accepted") {
			booking.pujariStatus = "accepted";
			booking.status = "confirmed";
			booking.pujariId = pujari._id;
			booking.pujariName = pujari.name;
			booking.pujariRespondedBy = pujari._id;
			booking.pujariRespondedByName = pujari.name;
			booking.pujariRespondedAt = new Date();
			booking.pujariDecisionReason = "";
			booking.pujariRemarks = remarks;
		} else if (action === "declined") {
			booking.pujariStatus = "declined";
			booking.status = "declined";
			booking.pujariRespondedBy = pujari._id;
			booking.pujariRespondedByName = pujari.name;
			booking.pujariRespondedAt = new Date();
			booking.pujariDecisionReason = reason;
			booking.pujariRemarks = remarks;
		} else {
			booking.pujariRemarks = remarks;
			booking.pujariRespondedBy = pujari._id;
			booking.pujariRespondedByName = pujari.name;
			booking.pujariRespondedAt = new Date();
		}

		await booking.save();

		const emailResult = await sendPujariDecisionEmails({
			bookingRef: booking.bookingRef,
			action,
			pujariName: pujari.name,
			pujariEmail: pujari.email,
			customerName: booking.customerName,
			customerEmail: booking.customerEmail,
			serviceTitle: booking.serviceTitle,
			date: booking.date,
			timeSlot: booking.timeSlotLabel,
			reason: action === "declined" ? reason : undefined,
			remarks: booking.pujariRemarks || undefined,
		});

		return NextResponse.json({
			success: true,
			booking: {
				...booking.toObject(),
				_id: String(booking._id),
				pinCodeEncrypted: undefined,
			},
			emailResult,
		});
	} catch (error) {
		console.error("[POST /api/pujari/bookings/[id]/respond] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to update booking" },
			{ status: 500 }
		);
	}
}
