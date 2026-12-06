import mongoose from "mongoose";

const BookingSchema = new mongoose.Schema(
	{
		bookingRef: { type: String, required: true, unique: true },
		isDemo: { type: Boolean, default: true },
		category: {
			type: String,
			enum: ["pujari", "hall", "combined"],
			required: true,
			default: "pujari",
		},
		pujaServiceId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "PujaService",
			default: null,
		},
		pujaSlug: { type: String, default: "" },
		serviceTitle: { type: String, required: true },

		templeSpaceId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "TempleSpace",
			default: null,
		},
		hallSlug: { type: String, default: "" },
		hallTitle: { type: String, default: "" },

		locationType: {
			type: String,
			enum: ["temple", "home_visit"],
			default: "temple",
		},

		pujariId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Pujari",
			default: null,
		},
		pujariName: { type: String, default: "Any Available Pujari" },

		date: { type: String, required: true }, // "YYYY-MM-DD"
		timeSlotId: { type: String, default: "" },
		timeSlotLabel: { type: String, required: true },

		customerName: { type: String, required: true },
		customerEmail: { type: String, required: true },
		customerPhone: { type: String, default: "" },
		homeAddress: { type: String, default: "" },
		gotraOrNotes: { type: String, default: "" },
		locale: { type: String, default: "en" },

		includeSamagriKit: { type: Boolean, default: false },
		isTempleMember: { type: Boolean, default: false },
		totalNOK: { type: Number, required: true, default: 0 },

		paymentMethod: { type: String, default: "stripe" },
		paymentStatus: {
			type: String,
			enum: ["pending", "paid", "failed", "refunded"],
			default: "pending",
		},
		stripeSessionId: { type: String, index: true },
		paymentIntentId: { type: String, default: "" },

		pinCodeEncrypted: { type: String, default: "" },
		pinLastTwo: { type: String, default: "" },
		requiresKeyboxPin: { type: Boolean, default: false },
		smsPinSentAt: { type: Date, default: null },

		pujariStatus: {
			type: String,
			enum: ["not_required", "pending", "accepted", "declined"],
			default: "pending",
		},
		pujariRespondedBy: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Pujari",
			default: null,
		},
		pujariRespondedByName: { type: String, default: "" },
		pujariRespondedAt: { type: Date, default: null },
		pujariDecisionReason: { type: String, default: "" },
		pujariRemarks: { type: String, default: "" },

		status: {
			type: String,
			enum: ["pending_payment", "confirmed", "declined", "cancelled", "completed"],
			default: "pending_payment",
		},
		userEmailSentAt: { type: Date, default: null },
		adminEmailSentAt: { type: Date, default: null },

		// Cancellation & Refund Tracking
		cancelledAt: { type: Date, default: null },
		cancellationReason: { type: String, default: "" },
		isEmergencyCancellation: { type: Boolean, default: false },
		cancellationTier: {
			type: String,
			enum: ["", "before_48h", "emergency_24h", "under_24h_no_refund"],
			default: "",
		},
		cancellationFeePercent: { type: Number, default: 0 },
		cancellationFeeNOK: { type: Number, default: 0 },
		refundAmountNOK: { type: Number, default: 0 },
		stripeRefundId: { type: String, default: "" },
	},
	{ timestamps: true }
);

BookingSchema.index({ date: 1, pujariId: 1 });
BookingSchema.index({ pujariStatus: 1, date: 1 });

export default mongoose.models.Booking || mongoose.model("Booking", BookingSchema);
