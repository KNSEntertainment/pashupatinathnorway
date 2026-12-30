import mongoose from "mongoose";

const VideoGuideSchema = new mongoose.Schema(
	{
		title: {
			type: mongoose.Schema.Types.Mixed,
			required: true,
			default: { en: "", no: "", ne: "" },
		},
		description: {
			type: mongoose.Schema.Types.Mixed,
			default: { en: "", no: "", ne: "" },
		},
		youtubeUrl: {
			type: String,
			required: true,
			trim: true,
		},
		youtubeVideoId: {
			type: String,
			required: true,
			trim: true,
			index: true,
		},
		category: {
			type: String,
			enum: ["membership", "dashboard", "donations", "transparency", "events", "general"],
			default: "general",
			index: true,
		},
		duration: {
			type: String,
			default: "",
			trim: true,
		},
		order: {
			type: Number,
			default: 0,
		},
		isActive: {
			type: Boolean,
			default: true,
			index: true,
		},
		isFeatured: {
			type: Boolean,
			default: false,
		},
		createdBy: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: false,
		},
	},
	{
		timestamps: true,
	},
);

VideoGuideSchema.index({ isActive: 1, order: 1, createdAt: -1 });

export default mongoose.models.VideoGuide || mongoose.model("VideoGuide", VideoGuideSchema);
