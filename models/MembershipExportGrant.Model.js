import mongoose from "mongoose";

const MembershipExportGrantSchema = new mongoose.Schema(
	{
		tokenHash: {
			type: String,
			required: true,
			unique: true,
			index: true,
		},
		userId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			index: true,
		},
		userEmail: {
			type: String,
			required: true,
		},
		exportType: {
			type: String,
			enum: [
				"download_members_csv",
				"download_members_excel",
				"export_flagged_members",
				"download_voters_list_pdf",
			],
			required: true,
		},
		reason: {
			type: String,
			required: true,
			trim: true,
			maxlength: 500,
		},
		verifiedPhoneMasked: {
			type: String,
			required: true,
		},
		otpVerifiedAt: {
			type: Date,
			required: true,
		},
		expiresAt: {
			type: Date,
			required: true,
			expires: 0,
		},
		consumedAt: {
			type: Date,
			default: null,
		},
		ipAddress: {
			type: String,
			default: "Unknown",
		},
		userAgent: {
			type: String,
			default: "Unknown",
		},
	},
	{
		timestamps: true,
	},
);

MembershipExportGrantSchema.index({ tokenHash: 1, userId: 1, consumedAt: 1 });

export default mongoose.models.MembershipExportGrant ||
	mongoose.model("MembershipExportGrant", MembershipExportGrantSchema);
