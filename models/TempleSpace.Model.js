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

const TempleSpaceSchema = new mongoose.Schema(
	{
		slug: { type: String, required: true, unique: true, trim: true },
		title: { type: LocalizedStringSchema, required: true },
		subtitle: { type: LocalizedStringSchema, default: () => ({ en: "", no: "", ne: "" }) },
		capacity: { type: LocalizedStringSchema, default: () => ({ en: "", no: "", ne: "" }) },
		durationHours: { type: Number, required: true, default: 4, min: 1 },
		priceNOK: { type: Number, required: true, default: 2000, min: 0 },
		includesKeyboxPin: { type: Boolean, default: true },
		highlights: { type: LocalizedStringArraySchema, default: () => ({ en: [], no: [], ne: [] }) },
		order: { type: Number, default: 0 },
		isActive: { type: Boolean, default: true },
	},
	{ timestamps: true }
);

export default mongoose.models.TempleSpace || mongoose.model("TempleSpace", TempleSpaceSchema);
