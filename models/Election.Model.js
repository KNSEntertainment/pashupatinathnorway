import mongoose from "mongoose";

const ElectionPositionSchema = new mongoose.Schema(
	{
		positionId: { type: String, required: true },
		title: { type: String, required: true, trim: true },
		targetMembershipType: {
			type: String,
			enum: ["Executive", "Advisor"],
			default: "Executive",
		},
		seats: { type: Number, required: true, min: 1, default: 1 },
		displayOrder: { type: Number, default: 0 },
		description: { type: String, default: "" },
	},
	{ _id: false }
);

const ElectionCandidateSchema = new mongoose.Schema({
	membershipRef: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Membership",
		required: true,
	},
	memberName: { type: String, required: true },
	membershipId: { type: String, required: true },
	membershipType: { type: String, required: true },
	positionId: { type: String, required: true },
	manifesto: { type: String, default: "" },
	photoUrl: { type: String, default: "" },
	source: {
		type: String,
		enum: ["self_nomination", "admin_added"],
		default: "admin_added",
	},
	status: {
		type: String,
		enum: ["pending", "approved", "rejected", "withdrawn"],
		default: "pending",
	},
	reviewNote: { type: String, default: "" },
	reviewedBy: { type: String },
	reviewedAt: { type: Date },
	createdAt: { type: Date, default: Date.now },
});

const ElectionSchema = new mongoose.Schema(
	{
		title: { type: String, required: true, trim: true },
		tenureLabel: { type: String, required: true, trim: true },
		description: { type: String, default: "" },
		status: {
			type: String,
			enum: ["draft", "nomination", "voting", "closed", "results_published", "archived"],
			default: "draft",
		},
		nominationStart: { type: Date, default: null },
		nominationEnd: { type: Date, default: null },
		votingStart: { type: Date, default: null },
		votingEnd: { type: Date, default: null },
		eligibleVoterTypes: {
			type: [String],
			enum: ["General", "Active", "Executive", "Advisor"],
			default: ["General", "Active", "Executive", "Advisor"],
		},
		requireBrregVerified: { type: Boolean, default: false },
		allowSelfNomination: { type: Boolean, default: true },
		allowMultiplePositionsPerCandidate: { type: Boolean, default: false },
		positions: { type: [ElectionPositionSchema], default: [] },
		candidates: { type: [ElectionCandidateSchema], default: [] },
		tieBreakWinners: {
			type: Map,
			of: [String],
			default: {},
		},
		resultsPublishedAt: { type: Date, default: null },
		boardTransitionedAt: { type: Date, default: null },
		boardTransitionedBy: { type: String, default: null },
		lastNotificationSentAt: { type: Date, default: null },
		lastNotificationPhase: { type: String, default: null },
		createdBy: { type: String, required: true },
	},
	{ timestamps: true }
);

export default mongoose.models.Election || mongoose.model("Election", ElectionSchema);
