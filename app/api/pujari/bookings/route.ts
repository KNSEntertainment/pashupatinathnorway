import { NextResponse } from "next/server";
import { getAuthenticatedPujari } from "@/lib/pujariAuth";
import Booking from "@/models/Booking.Model";

export async function GET() {
	const { pujari } = await getAuthenticatedPujari();
	if (!pujari) {
		return NextResponse.json({ error: "Pujari access required" }, { status: 403 });
	}

	try {
		const bookings = await Booking.find({
			category: { $in: ["pujari", "combined"] },
			paymentStatus: "paid",
			$or: [{ pujariId: pujari._id }, { pujariId: null }],
		})
			.select("-pinCodeEncrypted")
			.sort({ date: 1, createdAt: -1 })
			.lean();

		return NextResponse.json({
			pujariId: String(pujari._id),
			pujariName: pujari.name,
			bookings: bookings.map((b) => ({
				...b,
				_id: String(b._id),
				pujariId: b.pujariId ? String(b.pujariId) : null,
			})),
		});
	} catch (error) {
		console.error("[GET /api/pujari/bookings] Error:", error);
		return NextResponse.json({ error: "Failed to fetch booking requests" }, { status: 500 });
	}
}
