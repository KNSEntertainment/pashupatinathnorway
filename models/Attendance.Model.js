import mongoose from "mongoose";

const AttendanceSchema = new mongoose.Schema({
	eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
	memberId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: false },
	registrationRef: { type: mongoose.Schema.Types.ObjectId, ref: "EventRegistration", required: false },
	registrationCode: { type: String },
	membershipId: { type: String },
	attendeeType: { type: String, enum: ["member", "guest"], default: "member" },
	attendeeCount: { type: Number, default: 1 },
	attendanceMode: { type: String, enum: ["in_person", "online"], default: "in_person" },
	familyMembersCheckedIn: [
		{
			name: String,
			relationship: String,
		},
	],
	checkInSource: {
		type: String,
		enum: [
			"event_pass_qr",
			"member_card_qr",
			"manual_search",
			"registration_manual",
			"walk_in_guest",
			"self_qr_checkin",
			"online_join",
		],
		default: "manual_search",
	},
	memberPersonalNumber: { type: String, required: false },
	memberName: { type: String, required: true },
	memberEmail: { type: String, required: false },
	memberPhone: { type: String, required: false },
	normalizedEmail: { type: String, required: false },
	normalizedPhone: { type: String, required: false },
	checkInTime: { type: Date, default: Date.now },
	checkOutTime: { type: Date },
	markedBy: { type: String, required: true }, // User ID or system source who marked attendance
	scannerName: { type: String },
	scannerRole: { type: String },
	notes: { type: String },
	createdAt: { type: Date, default: Date.now },
});

// Partial unique indexes prevent duplicate check-ins per event while allowing guests without memberId/email/phone
AttendanceSchema.index(
	{ eventId: 1, memberId: 1 },
	{ unique: true, partialFilterExpression: { memberId: { $type: "objectId" } } }
);
AttendanceSchema.index(
	{ eventId: 1, registrationRef: 1 },
	{ unique: true, partialFilterExpression: { registrationRef: { $type: "objectId" } } }
);
AttendanceSchema.index(
	{ eventId: 1, normalizedEmail: 1 },
	{ unique: true, partialFilterExpression: { normalizedEmail: { $type: "string" } } }
);
AttendanceSchema.index(
	{ eventId: 1, normalizedPhone: 1 },
	{ unique: true, partialFilterExpression: { normalizedPhone: { $type: "string" } } }
);

if (
	mongoose.models.Attendance &&
	(!mongoose.models.Attendance.schema.path("registrationRef") ||
		!mongoose.models.Attendance.schema.path("attendanceMode") ||
		!mongoose.models.Attendance.schema.path("normalizedEmail"))
) {
	mongoose.deleteModel("Attendance");
}

export default mongoose.models.Attendance || mongoose.model("Attendance", AttendanceSchema);
