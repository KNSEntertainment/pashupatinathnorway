import mongoose from "mongoose";

const EmailTemplateSchema = new mongoose.Schema(
	{
		key: { type: String, required: true, unique: true, index: true, trim: true },
		subject: { type: String, default: "" },
		headerTitle: { type: String, default: "" },
		headerSubtitle: { type: String, default: "" },
		headerBadge: { type: String, default: "" },
		headerBackground: { type: String, default: "" },
		bodyHtml: { type: String, default: "" },
		footerText: { type: String, default: "" },
		isActive: { type: Boolean, default: true },
		updatedBy: {
			id: { type: String, default: "" },
			name: { type: String, default: "" },
			email: { type: String, default: "" },
		},
	},
	{
		timestamps: true,
	},
);

export default mongoose.models.EmailTemplate || mongoose.model("EmailTemplate", EmailTemplateSchema);
