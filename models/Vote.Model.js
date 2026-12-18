import crypto from "crypto";
import mongoose from "mongoose";

function startOfUtcDay(date = new Date()) {
	return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Strict secret ballot record.
 * Intentionally contains NO reference to the voter's Membership ID, email, or name,
 * uses a random 12-byte ObjectId (no embedded timestamp/counter), and stores only
 * day-granularity castAt to prevent timing correlation with VoterParticipation.
 */
const VoteSelectionSchema = new mongoose.Schema(
	{
		positionId: { type: String, required: true },
		candidateId: { type: mongoose.Schema.Types.ObjectId, required: true },
	},
	{ _id: false }
);

const VoteSchema = new mongoose.Schema({
	_id: {
		type: mongoose.Schema.Types.ObjectId,
		default: () => new mongoose.Types.ObjectId(crypto.randomBytes(12)),
	},
	electionId: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Election",
		required: true,
		index: true,
	},
	receiptCode: { type: String, required: true, unique: true },
	selections: { type: [VoteSelectionSchema], default: [] },
	castAt: { type: Date, default: () => startOfUtcDay() },
});

export default mongoose.models.Vote || mongoose.model("Vote", VoteSchema);
