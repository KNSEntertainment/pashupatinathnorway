import mongoose from "mongoose";
import { BRREG_REASON_CODES, OSLO_VERIFICATION_STATUSES } from "@/lib/membership/constants";

const BrregVerificationBatchSchema = new mongoose.Schema(
	{
		reportingYear: { type: Number, required: true, index: true },
		scopeMode: {
			type: String,
			enum: ["joined_in_year", "cumulative_until_cutoff", "custom_range"],
			default: "joined_in_year",
		},
		verificationScope: {
			type: String,
			enum: ["all_non_blocked", "unverified_only", "unverified_and_followup"],
			default: "all_non_blocked",
		},
		periodStart: { type: Date, default: null },
		periodEnd: { type: Date, default: null },
		fileName: { type: String, required: true },
		fileSize: { type: Number, default: 0 },

		// Official summary numbers reported by BRREG (GYLDIG & UTGÅTT)
		brregGyldigCount: { type: Number, default: null },
		brregUtgattCount: { type: Number, default: null },

		// System tally counts
		totalInScope: { type: Number, default: 0 },
		excludedAfterCutoffCount: { type: Number, default: 0 },
		excludedBeforeStartCount: { type: Number, default: 0 },
		excludedAlreadyVerifiedCount: { type: Number, default: 0 },
		cleanCount: { type: Number, default: 0 },
		flaggedCount: { type: Number, default: 0 },
		flaggedAdultsCount: { type: Number, default: 0 },
		flaggedChildrenCount: { type: Number, default: 0 },
		unmatchedCsvCount: { type: Number, default: 0 },
		outOfScopeCsvCount: { type: Number, default: 0 },
		malformedCsvCount: { type: Number, default: 0 },

		reasonCounts: {
			UTGATT: { type: Number, default: 0 },
			D_NUMMER: { type: Number, default: 0 },
			DOBBELT_MEDLEMSKAP: { type: Number, default: 0 },
			UGYLDIG: { type: Number, default: 0 },
			OTHER: { type: Number, default: 0 },
		},

		// Applied outcomes
		status: {
			type: String,
			enum: ["previewed", "partially_applied", "applied"],
			default: "previewed",
		},
		appliedFlaggedCount: { type: Number, default: 0 },
		appliedFollowUpCount: { type: Number, default: 0 },
		appliedRejectedCount: { type: Number, default: 0 },
		appliedVerifiedCount: { type: Number, default: 0 },
		promotedToActiveCount: { type: Number, default: 0 },
		personalNumbersUpdatedCount: { type: Number, default: 0 },
		queuedApprovalEmailsCount: { type: Number, default: 0 },
		followUpEmailsSentCount: { type: Number, default: 0 },
		appliedAt: { type: Date },

		remarks: { type: String, default: "" },

		performedBy: {
			id: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
			name: { type: String },
			email: { type: String },
		},

		flaggedSnapshot: [
			{
				memberId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership" },
				firstName: { type: String },
				lastName: { type: String },
				email: { type: String },
				personalNumber: { type: String },
				membershipType: { type: String },
				reasonCode: { type: String, enum: ["", ...BRREG_REASON_CODES], default: "" },
				rawStatus: { type: String },
				additionalInfo: { type: String },
				replacementPersonalNumber: { type: String },
				appliedStatus: { type: String, enum: ["", ...OSLO_VERIFICATION_STATUSES], default: "" },
				remark: { type: String },
			},
		],

		unmatchedSnapshot: [
			{
				personalNumber: { type: String },
				rawStatus: { type: String },
				additionalInfo: { type: String },
				reasonCode: { type: String },
				reason: { type: String },
			},
		],
	},
	{
		timestamps: true,
	},
);

export default mongoose.models.BrregVerificationBatch ||
	mongoose.model("BrregVerificationBatch", BrregVerificationBatchSchema);
