import assert from "node:assert/strict";
import { resolveBookingIncomeSpec } from "./bookingIncomeSpec";

export function runBookingIncomeSyncTests(): void {
	// 1. Demo booking is NEVER synced, even when paid
	const demoPaid = resolveBookingIncomeSpec({
		_id: "b1",
		bookingRef: "PN-100001",
		isDemo: true,
		category: "pujari",
		serviceTitle: "Rudrabhishek Puja",
		totalNOK: 1500,
		paymentStatus: "paid",
		status: "confirmed",
	});
	assert.deepEqual(demoPaid, { action: "skip", reason: "demo_mode" });

	// 2. Missing isDemo defaults safely to demo (skipped)
	const missingIsDemo = resolveBookingIncomeSpec({
		_id: "b2",
		bookingRef: "PN-100002",
		category: "hall",
		hallTitle: "Main Temple Hall",
		totalNOK: 3000,
		paymentStatus: "paid",
		status: "confirmed",
	});
	assert.deepEqual(missingIsDemo, { action: "skip", reason: "demo_mode" });

	// 3. Live unpaid booking is skipped
	const liveUnpaid = resolveBookingIncomeSpec({
		_id: "b3",
		bookingRef: "PN-100003",
		isDemo: false,
		category: "pujari",
		serviceTitle: "Satyanarayan Puja",
		totalNOK: 1200,
		paymentStatus: "pending",
		status: "pending_payment",
	});
	assert.deepEqual(liveUnpaid, { action: "skip", reason: "unpaid" });

	// 4. Live paid hall booking maps to "Rental Income"
	const liveHall = resolveBookingIncomeSpec({
		_id: "b4",
		bookingRef: "PN-100004",
		isDemo: false,
		category: "hall",
		serviceTitle: "Main Temple Hall",
		hallTitle: "Main Temple Hall",
		date: "2026-12-20",
		timeSlotLabel: "11:30 – 13:30",
		customerName: "Sita Sharma",
		totalNOK: 2500,
		paymentMethod: "stripe",
		paymentStatus: "paid",
		paymentIntentId: "pi_hall_123",
		status: "confirmed",
		createdAt: "2026-12-16T10:00:00Z",
	});
	assert.equal(liveHall.action, "upsert");
	if (liveHall.action === "upsert") {
		assert.equal(liveHall.payload.sourceType, "Rental Income");
		assert.equal(liveHall.payload.amount, 2500);
		assert.equal(liveHall.payload.referenceId, "PN-100004");
		assert.equal(liveHall.payload.reference, "pi_hall_123");
		assert.equal(liveHall.payload.paymentMethod, "stripe");
	}

	// 5. Live paid combined booking maps to "Pujari & Ritual Services"
	const liveCombined = resolveBookingIncomeSpec({
		_id: "b5",
		bookingRef: "PN-100005",
		isDemo: false,
		category: "combined",
		serviceTitle: "Griha Pravesh",
		hallTitle: "Prayer Hall",
		pujariName: "Pandit Joshi",
		date: "2026-12-22",
		timeSlotLabel: "08:30 – 10:30",
		customerName: "Ram Thapa",
		totalNOK: 4000,
		paymentStatus: "paid",
		status: "confirmed",
	});
	assert.equal(liveCombined.action, "upsert");
	if (liveCombined.action === "upsert") {
		assert.equal(liveCombined.payload.sourceType, "Pujari & Ritual Services");
		assert.equal(liveCombined.payload.amount, 4000);
		assert.ok(liveCombined.payload.title.includes("Griha Pravesh + Prayer Hall"));
	}

	// 6. Live booking cancelled >= 48h (75% refunded, 25% fee retained) updates Income to fee amount
	const partialCancel = resolveBookingIncomeSpec({
		_id: "b6",
		bookingRef: "PN-100006",
		isDemo: false,
		category: "pujari",
		serviceTitle: "Satyanarayan Puja",
		totalNOK: 2000,
		paymentStatus: "refunded",
		status: "cancelled",
		cancellationTier: "before_48h",
		cancellationFeeNOK: 500,
		refundAmountNOK: 1500,
		stripeRefundId: "re_123",
	});
	assert.equal(partialCancel.action, "upsert");
	if (partialCancel.action === "upsert") {
		assert.equal(partialCancel.payload.amount, 500);
		assert.ok(partialCancel.payload.title.startsWith("Booking Cancellation Fee"));
		assert.ok(partialCancel.payload.description.includes("Refunded 1500 NOK of 2000 NOK"));
	}

	// 7. Live booking cancelled with 100% refund deletes Income entry
	const fullRefund = resolveBookingIncomeSpec({
		_id: "b7",
		bookingRef: "PN-100007",
		isDemo: false,
		category: "hall",
		serviceTitle: "Main Temple Hall",
		totalNOK: 2000,
		paymentStatus: "refunded",
		status: "cancelled",
		cancellationFeeNOK: 0,
		refundAmountNOK: 2000,
	});
	assert.deepEqual(fullRefund, { action: "delete", reason: "full_refund" });
}

runBookingIncomeSyncTests();
console.log("All booking income sync tests passed!");
