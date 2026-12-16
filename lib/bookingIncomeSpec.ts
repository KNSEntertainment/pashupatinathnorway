export type BookingIncomeSourceType = "Rental Income" | "Pujari & Ritual Services";

export interface SyncableBookingLike {
	_id: unknown;
	bookingRef: string;
	isDemo?: boolean;
	category?: string;
	serviceTitle?: string;
	hallTitle?: string;
	locationType?: string;
	pujariName?: string;
	date?: string;
	timeSlotLabel?: string;
	customerName?: string;
	totalNOK?: number;
	paymentMethod?: string;
	paymentStatus?: string;
	paymentIntentId?: string;
	stripeSessionId?: string;
	status?: string;
	cancellationTier?: string;
	cancellationFeeNOK?: number;
	refundAmountNOK?: number;
	stripeRefundId?: string;
	createdAt?: Date | string;
}

export interface BookingIncomePayload {
	bookingId: unknown;
	title: string;
	amount: number;
	sourceType: BookingIncomeSourceType;
	paymentMethod: "cash" | "bank_transfer" | "stripe" | "vipps" | "paypal" | "other";
	referenceId: string;
	reference: string;
	description: string;
	date: Date;
}

export type BookingIncomeSpec =
	| { action: "skip"; reason: "demo_mode" | "unpaid" | "zero_amount" }
	| { action: "delete"; reason: "full_refund" }
	| { action: "upsert"; payload: BookingIncomePayload };

const ALLOWED_PAYMENT_METHODS = new Set([
	"cash",
	"bank_transfer",
	"stripe",
	"vipps",
	"paypal",
	"other",
]);

/**
 * Resolves whether a Booking should be recorded in the Income ledger, deleted
 * (after a full refund), or skipped (demo bookings and unpaid bookings).
 */
export function resolveBookingIncomeSpec(booking: SyncableBookingLike): BookingIncomeSpec {
	// Strictly never sync demo bookings into real temple income.
	if (booking.isDemo !== false) {
		return { action: "skip", reason: "demo_mode" };
	}

	const paymentStatus = booking.paymentStatus || "pending";
	if (paymentStatus !== "paid" && paymentStatus !== "refunded") {
		return { action: "skip", reason: "unpaid" };
	}

	const totalNOK = Math.max(0, Number(booking.totalNOK || 0));
	const refundAmountNOK = Math.max(0, Number(booking.refundAmountNOK || 0));
	const isCancelled = booking.status === "cancelled";

	let netAmountNOK = totalNOK;
	if (isCancelled) {
		if (typeof booking.cancellationFeeNOK === "number" && booking.cancellationFeeNOK >= 0) {
			netAmountNOK = Math.max(0, booking.cancellationFeeNOK);
		} else if (paymentStatus === "refunded") {
			netAmountNOK = Math.max(0, totalNOK - refundAmountNOK);
		}
		if (netAmountNOK <= 0) {
			return { action: "delete", reason: "full_refund" };
		}
	} else if (paymentStatus === "refunded") {
		netAmountNOK = refundAmountNOK > 0 ? Math.max(0, totalNOK - refundAmountNOK) : 0;
		if (netAmountNOK <= 0) {
			return { action: "delete", reason: "full_refund" };
		}
	}

	if (netAmountNOK <= 0) {
		return { action: "skip", reason: "zero_amount" };
	}

	const sourceType: BookingIncomeSourceType =
		booking.category === "hall" ? "Rental Income" : "Pujari & Ritual Services";

	const serviceLabel =
		booking.category === "combined" && booking.hallTitle
			? `${booking.serviceTitle || "Puja"} + ${booking.hallTitle}`
			: booking.serviceTitle || booking.hallTitle || "Temple Booking";

	const titlePrefix = isCancelled
		? `Booking Cancellation Fee (${booking.bookingRef})`
		: `Booking (${booking.bookingRef})`;

	const locationLabel = booking.locationType === "home_visit" ? "Home Visit" : "At Temple";
	const baseDetails = [
		booking.customerName ? `Devotee: ${booking.customerName}` : null,
		booking.date ? `${booking.date}${booking.timeSlotLabel ? ` (${booking.timeSlotLabel})` : ""}` : null,
		booking.category !== "hall" ? locationLabel : "Hall Hire",
		booking.category !== "hall" && booking.pujariName ? `Pujari: ${booking.pujariName}` : null,
	]
		.filter(Boolean)
		.join(" · ");

	const refundNote =
		isCancelled || paymentStatus === "refunded"
			? ` | Refunded ${refundAmountNOK} NOK of ${totalNOK} NOK${booking.stripeRefundId ? ` (Refund: ${booking.stripeRefundId})` : ""}`
			: "";

	const rawMethod = (booking.paymentMethod || "stripe").toLowerCase();
	const paymentMethod = (
		ALLOWED_PAYMENT_METHODS.has(rawMethod) ? rawMethod : "other"
	) as BookingIncomePayload["paymentMethod"];

	const parsedDate = booking.createdAt ? new Date(booking.createdAt) : new Date();
	const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

	return {
		action: "upsert",
		payload: {
			bookingId: booking._id,
			title: `${titlePrefix}: ${serviceLabel}`,
			amount: netAmountNOK,
			sourceType,
			paymentMethod,
			referenceId: booking.bookingRef,
			reference: booking.paymentIntentId || booking.stripeSessionId || booking.bookingRef,
			description: `${baseDetails}${refundNote}`,
			date,
		},
	};
}
