import mongoose from "mongoose";

/**
 * Persistent sliding/fixed-window rate limit counter for election endpoints
 * (works across serverless instances / multiple workers via MongoDB TTL).
 */
const ElectionRateLimitSchema = new mongoose.Schema({
	key: { type: String, required: true, unique: true },
	count: { type: Number, required: true, default: 1 },
	expiresAt: { type: Date, required: true },
});

ElectionRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ElectionRateLimit ||
	mongoose.model("ElectionRateLimit", ElectionRateLimitSchema);
