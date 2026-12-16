import mongoose from "mongoose";

const ElectionOtpSchema = new mongoose.Schema({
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
	email: { type: String, required: true, lowercase: true, trim: true },
	purpose: { type: String, enum: ["vote", "nominate"], default: "vote" },
	codeHash: { type: String, required: true },
	attempts: { type: Number, default: 0 },
	expiresAt: { type: Date, required: true },
	createdAt: { type: Date, default: Date.now },
});

ElectionOtpSchema.index({ electionId: 1, memberId: 1, purpose: 1 });
ElectionOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ElectionOtp || mongoose.model("ElectionOtp", ElectionOtpSchema);
