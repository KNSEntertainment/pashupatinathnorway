import mongoose from "mongoose";
import {
	BRREG_REASON_CODES,
	MEMBERSHIP_STATUSES,
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
} from "@/lib/membership/constants";

const MembershipSchema = new mongoose.Schema({
	firstName: { type: String, required: true },
	middleName: { type: String },
	lastName: { type: String, required: true },
	email: { type: String, required: true },
	membershipId: { type: String, unique: true, required: true },
	phone: { type: String, required: true },
	address: { type: String, required: true },
	city: { type: String, required: true },
	postalCode: { type: String, required: true },
	bydel: { type: String },
	kommune: { type: String },
	fylke: { type: String },
	personalNumber: { type: String, required: true, validate: { validator: function(v) { return /^\d{11}$/.test(v); }, message: 'Personal number must be exactly 11 digits' } },
	membershipStatus: { type: String, enum: [...MEMBERSHIP_STATUSES], required: true },
	membershipType: { type: String, enum: [...MEMBERSHIP_TYPES], default: "General" },
	position: { type: String },
	displayOrder: { type: Number, default: 0 }, // For executive member hierarchy ordering
	boardTermStart: { type: Date }, // When the current Executive/Advisor term began
	osloVerificationStatus: { type: String, enum: [...OSLO_VERIFICATION_STATUSES], default: "pending" },
	osloVerificationReason: { type: String, enum: ["", ...BRREG_REASON_CODES], default: "" },
	osloVerificationNote: { type: String },
	osloVerificationUpdatedAt: { type: Date },
	lastBrregCheckedYear: { type: Number },
	lastBrregVerifiedYear: { type: Number },
	pendingApprovalEmail: { type: Boolean, default: false },
	approvalEmailSentAt: { type: Date },
	brregHistory: [{
		year: { type: Number, required: true },
		batchId: { type: mongoose.Schema.Types.ObjectId, ref: "BrregVerificationBatch" },
		status: { type: String, enum: [...OSLO_VERIFICATION_STATUSES], required: true },
		reasonCode: { type: String, enum: ["", ...BRREG_REASON_CODES], default: "" },
		rawReason: { type: String },
		additionalInfo: { type: String },
		remark: { type: String },
		previousPersonalNumber: { type: String },
		updatedPersonalNumber: { type: String },
		checkedAt: { type: Date, default: Date.now },
		checkedBy: { type: String },
	}],
	agreeTerms: { type: Boolean, required: false, default: true },
	permissionPhotos: { type: Boolean, default: false },
	permissionPhone: { type: Boolean, default: false },
	permissionEmail: { type: Boolean, default: false },
	profilePhoto: { type: String },
	familyMembers: [{
		firstName: { type: String, required: true },
		middleName: { type: String },
		lastName: { type: String, required: true },
		personalNumber: { type: String, required: true, validate: { validator: function(v) { return /^\d{11}$/.test(v); }, message: 'Personal number must be exactly 11 digits' } },
		email: { type: String, required: true },
		phone: { type: String },
	}],
	password: { type: String },
	passwordSetupToken: { type: String },
	passwordSetupTokenExpiry: { type: Date },
	passwordResetToken: { type: String },
	passwordResetTokenExpiry: { type: Date },
	pendingEmail: { type: String }, // For email change verification
	emailVerificationToken: { type: String }, // For email change verification
	emailVerificationTokenExpiry: { type: Date }, // For email change verification
	generalMemberSince: { type: Date },
	activeMemberSince: { type: Date },
	age16PromotionEmailSentAt: { type: Date },
	lastBirthdayEmailYear: { type: Number },
	lastBirthdayEmailSentAt: { type: Date },
	preferredLanguage: { type: String, enum: ["en", "ne"], default: "en" },
	createdAt: { type: Date, default: Date.now },
});

if (
	mongoose.models.Membership &&
	(!mongoose.models.Membership.schema.path("lastBirthdayEmailYear") ||
		!mongoose.models.Membership.schema.path("permissionPhotos") ||
		!mongoose.models.Membership.schema.path("preferredLanguage"))
) {
	mongoose.deleteModel("Membership");
}

export default mongoose.models.Membership || mongoose.model("Membership", MembershipSchema);
