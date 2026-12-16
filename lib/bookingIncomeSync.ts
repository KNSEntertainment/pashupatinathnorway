import Income from "@/models/Income.Model";
import {
	resolveBookingIncomeSpec,
	type SyncableBookingLike,
	type BookingIncomeSourceType,
	type BookingIncomePayload,
	type BookingIncomeSpec,
} from "@/lib/bookingIncomeSpec";

export {
	resolveBookingIncomeSpec,
	type SyncableBookingLike,
	type BookingIncomeSourceType,
	type BookingIncomePayload,
	type BookingIncomeSpec,
};

/**
 * Idempotently syncs a live Booking into the Income collection.
 * Demo bookings are ignored and never written to Income.
 */
export async function syncBookingIncome(booking: SyncableBookingLike) {
	const spec = resolveBookingIncomeSpec(booking);

	if (spec.action === "skip") {
		return { synced: false, action: "skipped" as const, reason: spec.reason };
	}

	if (spec.action === "delete") {
		await Income.deleteOne({ bookingId: booking._id });
		return { synced: true, action: "deleted" as const, reason: spec.reason };
	}

	await Income.findOneAndUpdate(
		{ bookingId: booking._id },
		{ $set: spec.payload },
		{ upsert: true, new: true, runValidators: true },
	);

	return {
		synced: true,
		action: "upserted" as const,
		amount: spec.payload.amount,
		sourceType: spec.payload.sourceType,
	};
}
