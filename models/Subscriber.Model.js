// models/Subscriber.js
import mongoose from "mongoose";

const SubscriberSchema = new mongoose.Schema(
	{
		subscriber: {
			type: String,
			required: [true, "Please provide an email address"],
			unique: true,
			trim: true,
			lowercase: true,
			validate: {
				validator: function (v) {
					return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
				},
				message: (props) => `${props.value} is not a valid email address!`,
			},
		},
		preferredLanguage: {
			type: String,
			enum: ["en", "ne"],
			default: "en",
		},
	},
	{ timestamps: true }
);

if (mongoose.models.Subscriber && !mongoose.models.Subscriber.schema.path("preferredLanguage")) {
	mongoose.deleteModel("Subscriber");
}

export default mongoose.models.Subscriber || mongoose.model("Subscriber", SubscriberSchema);
