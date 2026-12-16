import mongoose from "mongoose";

const AttendanceSchema = new mongoose.Schema({
	eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
	memberId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: false },
	registrationRef: { type: mongoose.Schema.Types.ObjectId, ref: "EventRegistration", required: false },
	registrationCode: { type: String },
	membershipId: { type: String },
	attendeeType: { type: String, enum: ["member", "guest"], default: "member" },
	attendeeCount: { type: Number, default: 1 },
	familyMembersCheckedIn: [
		{
			name: String,
			relationship: String,
		},
	],
	checkInSource: {
		type: String,
		enum: ["event_pass_qr", "member_card_qr", "manual_search", "registration_manual"],
		default: "manual_search",
	},
	memberPersonalNumber: { type: String, required: false },
	memberName: { type: String, required: true },
	memberEmail: { type: String, required: false },
	checkInTime: { type: Date, default: Date.now },
	checkOutTime: { type: Date },
	markedBy: { type: String, required: true }, // User ID who marked attendance
	scannerName: { type: String },
	scannerRole: { type: String },
	notes: { type: String },
	createdAt: { type: Date, default: Date.now },
});

// Partial unique indexes allow both member check-ins and guest/registration check-ins without null collisions
AttendanceSchema.index(
	{ eventId: 1, memberId: 1 },
	{ unique: true, partialFilterExpression: { memberId: { $type: "objectId" } } }
);
AttendanceSchema.index(
	{ eventId: 1, registrationRef: 1 },
	{ unique: true, partialFilterExpression: { registrationRef: { $type: "objectId" } } }
);

if (mongoose.models.Attendance && !mongoose.models.Attendance.schema.path("registrationRef")) {
	mongoose.deleteModel("Attendance");
}

export default mongoose.models.Attendance || mongoose.model("Attendance", AttendanceSchema);
