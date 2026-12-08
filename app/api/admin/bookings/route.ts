import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessBookingsAndPujaris } from "@/lib/roles";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import { decryptPin } from "@/lib/encryption";

async function requireAdmin() {
	const session = await getServerSession(authOptions);
	if (!session?.user || !canAccessBookingsAndPujaris(session.user.role)) {
		return null;
	}
	return session;
}

export async function GET() {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const bookings = await Booking.find().sort({ createdAt: -1 }).limit(200).lean();

		const sanitized = bookings.map((b) => ({
			...b,
			_id: String(b._id),
			pinMasked: b.pinLastTwo ? `••••${b.pinLastTwo}` : "Pending",
			pinCodeDecrypted: b.pinCodeEncrypted ? decryptPin(b.pinCodeEncrypted) : "",
			pinCodeEncrypted: undefined,
		}));

		return NextResponse.json({ bookings: sanitized });
	} catch (error) {
		console.error("[GET /api/admin/bookings] Error:", error);
		return NextResponse.json({ error: "Failed to fetch bookings" }, { status: 500 });
	}
}

export async function PATCH(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const body = await request.json();
		const { id, status } = body;
		if (!id) return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });

		const updated = await Booking.findByIdAndUpdate(
			id,
			{ $set: { status } },
			{ new: true }
		).lean();

		return NextResponse.json({ booking: updated });
	} catch (error) {
		console.error("[PATCH /api/admin/bookings] Error:", error);
		return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
	}
}
