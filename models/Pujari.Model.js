import mongoose from "mongoose";

const DateAvailabilitySlotSchema = new mongoose.Schema(
	{
		id: { type: String, required: true },
		label: { type: String, required: true },
		startHour: { type: String, required: true }, // "08:30"
		endHour: { type: String, required: true },   // "10:30"
	},
	{ _id: false }
);

const DateAvailabilitySchema = new mongoose.Schema(
	{
		date: { type: String, required: true }, // "YYYY-MM-DD"
		slots: { type: [DateAvailabilitySlotSchema], default: [] },
		note: { type: String, default: "" },
	},
	{ _id: false }
);

const PujariSchema = new mongoose.Schema(
	{
		membershipRef: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Membership",
			required: true,
			unique: true,
		},
		membershipId: { type: String, required: true },
		name: { type: String, required: true },
		email: { type: String, required: true, lowercase: true, trim: true },
		phone: { type: String, default: "" },
		title: {
			en: { type: String, default: "Temple Pujari" },
			no: { type: String, default: "Tempelprest (Pujari)" },
			ne: { type: String, default: "मन्दिर पुजारी" },
		},
		bio: {
			en: { type: String, default: "" },
			no: { type: String, default: "" },
			ne: { type: String, default: "" },
		},
		languages: { type: [String], default: ["Nepali", "Sanskrit", "English"] },
		supportsHomeVisit: { type: Boolean, default: true },
		availableDates: { type: [DateAvailabilitySchema], default: [] },
		isActive: { type: Boolean, default: true },
	},
	{ timestamps: true }
);

export default mongoose.models.Pujari || mongoose.model("Pujari", PujariSchema);
