import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessBookingsAndPujaris } from "@/lib/roles";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import Income from "@/models/Income.Model";
import { decryptPin } from "@/lib/encryption";
import { syncBookingIncome, type SyncableBookingLike } from "@/lib/bookingIncomeSync";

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
		const bookingIds = bookings.map((b) => b._id);
		const syncedIncomes = await Income.find({ bookingId: { $in: bookingIds } })
			.select("bookingId amount sourceType")
			.lean<Array<{ bookingId?: unknown; amount?: number; sourceType?: string }>>();
		const incomeByBookingId = new Map(
			syncedIncomes.map((inc) => [String(inc.bookingId), inc])
		);

		const sanitized = bookings.map((b) => {
			const linkedIncome = incomeByBookingId.get(String(b._id));
			return {
				...b,
				_id: String(b._id),
				incomeSynced: Boolean(linkedIncome),
				syncedIncomeAmount: linkedIncome?.amount ?? 0,
				syncedIncomeSourceType: linkedIncome?.sourceType ?? "",
				pinMasked: b.pinLastTwo ? `••••${b.pinLastTwo}` : "Pending",
				pinCodeDecrypted: b.pinCodeEncrypted ? decryptPin(b.pinCodeEncrypted) : "",
				pinCodeEncrypted: undefined,
			};
		});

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
		).lean<SyncableBookingLike | null>();

		if (updated) {
			try {
				await syncBookingIncome(updated);
			} catch (incomeErr) {
				console.error("[PATCH /api/admin/bookings] Income sync warning:", incomeErr);
			}
		}

		return NextResponse.json({ booking: updated });
	} catch (error) {
		console.error("[PATCH /api/admin/bookings] Error:", error);
		return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
	}
}
