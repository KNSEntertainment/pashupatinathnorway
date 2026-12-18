import mongoose from "mongoose";

/**
 * Tracks consumed single-use election verification tokens (by jti)
 * to prevent replay attacks within the token TTL window.
 */
const ConsumedElectionTokenSchema = new mongoose.Schema({
	jti: { type: String, required: true, unique: true },
	electionId: {
		type: mongoose.Schema.Types.ObjectId,
		ref: "Election",
		required: true,
	},
	purpose: { type: String, enum: ["vote", "nominate"], required: true },
	expiresAt: { type: Date, required: true },
	consumedAt: { type: Date, default: Date.now },
});

ConsumedElectionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ConsumedElectionToken ||
	mongoose.model("ConsumedElectionToken", ConsumedElectionTokenSchema);
