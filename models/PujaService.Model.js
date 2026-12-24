import mongoose from "mongoose";

const LocalizedStringSchema = {
	en: { type: String, default: "" },
	no: { type: String, default: "" },
	ne: { type: String, default: "" },
};

const LocalizedStringArraySchema = {
	en: { type: [String], default: [] },
	no: { type: [String], default: [] },
	ne: { type: [String], default: [] },
};

const PujaServiceSchema = new mongoose.Schema(
	{
		slug: { type: String, required: true, unique: true, trim: true },
		title: { type: LocalizedStringSchema, required: true },
		subtitle: { type: LocalizedStringSchema, default: () => ({ en: "", no: "", ne: "" }) },
		badge: { type: LocalizedStringSchema, default: () => ({ en: "", no: "", ne: "" }) },
		durationMinutes: { type: Number, required: true, default: 90, min: 15 },
		priceNOK: { type: Number, required: true, default: 1100, min: 0 },
		allowsHomeVisit: { type: Boolean, default: true },
		imageUrl: { type: String, default: "" },
		samagriItems: { type: LocalizedStringArraySchema, default: () => ({ en: [], no: [], ne: [] }) },
		order: { type: Number, default: 0 },
		isActive: { type: Boolean, default: true },
	},
	{ timestamps: true }
);

export default mongoose.models.PujaService || mongoose.model("PujaService", PujaServiceSchema);
