import mongoose from "mongoose";

const MailboxCredentialSchema = new mongoose.Schema(
	{
		email: {
			type: String,
			required: [true, "Mailbox email is required"],
			unique: true,
			lowercase: true,
			trim: true,
			match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address"],
		},
		encryptedPassword: {
			type: String,
			required: [true, "Encrypted password is required"],
		},
		imapHost: {
			type: String,
			default: "imap.webhuset.no",
			trim: true,
		},
		imapPort: {
			type: Number,
			default: 993,
		},
		smtpHost: {
			type: String,
			default: "smtp.webhuset.no",
			trim: true,
		},
		smtpPort: {
			type: Number,
			default: 465,
		},
		lastVerifiedAt: {
			type: Date,
			default: null,
		},
		updatedBy: {
			type: String,
			default: "",
		},
	},
	{
		timestamps: true,
	},
);

export default mongoose.models.MailboxCredential ||
	mongoose.model("MailboxCredential", MailboxCredentialSchema);
