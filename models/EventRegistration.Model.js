import mongoose from "mongoose";

const EventRegistrationSchema = new mongoose.Schema(
	{
		eventId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Event",
			required: true,
		},
		registrationId: {
			type: String,
			unique: true,
			sparse: true,
		},
		checkInToken: {
			type: String,
		},
		registrationType: {
			type: String,
			enum: ["member", "guest"],
			required: true,
		},
		userId: {
			type: mongoose.Schema.Types.ObjectId,
		},
		membershipRef: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Membership",
		},
		membershipId: {
			type: String,
		},
		attendeeCount: {
			type: Number,
			default: 1,
		},
		selectedFamilyMembers: [
			{
				name: String,
				relationship: String,
			},
		],
		name: {
			type: String,
			required: true,
		},
		email: {
			type: String,
			required: true,
		},
		phone: {
			type: String,
		},
		address: {
			type: String,
		},
		donationAmount: {
			type: Number,
			default: 0,
		},
		paymentAmount: {
			type: Number,
			default: 0,
		},
		paymentStatus: {
			type: String,
			enum: ["pending", "completed", "failed", "free"],
			default: "pending",
		},
		paymentReference: {
			type: String,
			index: true,
		},
		registrationStatus: {
			type: String,
			enum: ["registered", "cancelled"],
			default: "registered",
		},
		checkedIn: {
			type: Boolean,
			default: false,
		},
		checkedInAt: {
			type: Date,
		},
		checkedInBy: {
			type: String,
		},
	},
	{
		timestamps: true,
	}
);

// Compound index to prevent duplicate registrations
EventRegistrationSchema.index({ eventId: 1, membershipId: 1 }, { unique: true, sparse: true });
EventRegistrationSchema.index({ eventId: 1, email: 1 }, { unique: true, sparse: true });

if (
	mongoose.models.EventRegistration &&
	(!mongoose.models.EventRegistration.schema.path("checkInToken") ||
		!mongoose.models.EventRegistration.schema.path("paymentReference"))
) {
	mongoose.deleteModel("EventRegistration");
}

export default mongoose.models.EventRegistration || mongoose.model("EventRegistration", EventRegistrationSchema);
