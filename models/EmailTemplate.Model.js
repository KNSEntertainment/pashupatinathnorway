import mongoose from "mongoose";

const EmailTemplateSchema = new mongoose.Schema(
	{
		key: { type: String, required: true, index: true, trim: true },
		language: { type: String, enum: ["en", "ne"], default: "en", required: true, index: true },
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

EmailTemplateSchema.index({ key: 1, language: 1 }, { unique: true });

if (mongoose.models.EmailTemplate && !mongoose.models.EmailTemplate.schema.path("language")) {
	mongoose.deleteModel("EmailTemplate");
}

export default mongoose.models.EmailTemplate || mongoose.model("EmailTemplate", EmailTemplateSchema);
