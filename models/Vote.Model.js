import mongoose from "mongoose";

/**
 * Strict secret ballot record.
 * Intentionally contains NO reference to the voter's Membership ID, email, or name.
 */
const VoteSelectionSchema = new mongoose.Schema(
	{
		positionId: { type: String, required: true },
		candidateId: { type: mongoose.Schema.Types.ObjectId, required: true },
	},
	{ _id: false }
);

const VoteSchema = new mongoose.Schema({
	electionId: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Election",
		required: true,
		index: true,
	},
	receiptCode: { type: String, required: true, unique: true },
	selections: { type: [VoteSelectionSchema], default: [] },
	castAt: { type: Date, default: Date.now },
});

export default mongoose.models.Vote || mongoose.model("Vote", VoteSchema);
