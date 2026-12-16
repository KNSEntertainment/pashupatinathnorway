import mongoose from "mongoose";

/**
 * Tracks ONLY whether an eligible member has participated in a given election.
 * Kept strictly separate from Vote documents so ballot choices stay anonymous.
 */
const VoterParticipationSchema = new mongoose.Schema({
	electionId: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Election",
		required: true,
	},
	memberId: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Membership",
		required: true,
	},
	verificationMethod: {
		type: String,
		enum: ["session", "email_otp"],
		required: true,
	},
	votedAt: { type: Date, default: Date.now },
});

VoterParticipationSchema.index({ electionId: 1, memberId: 1 }, { unique: true });

export default mongoose.models.VoterParticipation ||
	mongoose.model("VoterParticipation", VoterParticipationSchema);
