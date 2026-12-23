import mongoose from "mongoose";
import { USER_ROLES } from "@/lib/roles";

const userSchema = new mongoose.Schema(
	{
		fullName: { type: String, required: true },
		email: { type: String, required: true, unique: true },
		userName: { type: String, required: true },
		password: { type: String },
		role: { type: String, enum: [...USER_ROLES], required: true },
		phone: { type: String },
		resetToken: { type: String },
		resetTokenExpiry: { type: Date },
		setupToken: { type: String },
		setupTokenExpiry: { type: Date },
		pendingEmail: { type: String }, // For email change verification
		emailVerificationToken: { type: String }, // For email change verification
		emailVerificationTokenExpiry: { type: Date }, // For email change verification
		preferredLanguage: { type: String, enum: ["en", "ne"], default: "en" },
	},
	{
		timestamps: true,
	}
);

const existingUserModel = mongoose.models.User;
const existingRoleEnum = existingUserModel?.schema?.path("role")?.enumValues || [];
if (
	existingUserModel &&
	(existingRoleEnum.length !== USER_ROLES.length ||
		USER_ROLES.some((role) => !existingRoleEnum.includes(role)) ||
		!existingUserModel.schema.path("preferredLanguage"))
) {
	delete mongoose.models.User;
}

export default mongoose.models.User || mongoose.model("User", userSchema);
