import type { EmailTemplateDefinition } from "../types";

export const AUTH_CONTACT_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	{
		key: "membership_lookup_verification",
		category: "auth_security",
		name: "Membership Status Lookup OTP",
		description: "2-minute verification code sent when a member checks their membership status publicly.",
		recipientType: "Member",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Membership Status Verification",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "linear-gradient(135deg, #ffc445 0%, #FF7722 100%)",
		headerTextColor: "#000000",
		subject: "Membership Status Verification Code",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>You requested to check your membership status with Pashupatinath Norway Temple.</p>
<div class="code-box">
	<p style="margin: 0 0 10px 0; font-weight: bold; color: #333;">Your Verification Code:</p>
	<div class="code">{{verificationCode}}</div>
	<p style="color: #666; font-size: 14px; margin: 10px 0 0 0;">⏰ This code will expire in 2 minutes</p>
</div>
<p>Please enter this code on the verification page to proceed with your membership status lookup.</p>
<div style="background: #fff3cd; border-left: 4px solid #ffc445; padding: 15px; margin: 20px 0; border-radius: 5px;">
	<p style="margin: 0; color: #856404;"><strong>Security Notice:</strong> Never share this code with anyone. Our team will never ask for your verification code.</p>
</div>
<p>If you did not request this, please ignore this email.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Sita Sharma" },
			{ key: "verificationCode", label: "Verification Code", sampleValue: "628491" },
		],
	},
	{
		key: "email_change_verification",
		category: "auth_security",
		name: "Email Change Verification",
		description: "Sent when a user requests to update their login email address (link valid 1 hour).",
		recipientType: "User",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Verify Your New Email Address",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "linear-gradient(135deg, #ffc445 0%, #FF7722 100%)",
		headerTextColor: "#000000",
		subject: "Verify Your New Email Address - Pashupatinath Norway Temple",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>You requested to change your email address for your Pashupatinath Norway Temple account. Password remains same as earlier one. Please click the button below to verify your new email address:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{verificationUrl}}" class="button" style="background: #ffc445; color: #000000 !important;">Verify Email Address</a>
</div>
<p>Or copy and paste this link in your browser:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{verificationUrl}}</p>
<p><strong>Note:</strong> This link is valid for 1 hour. If you didn't request this change, please ignore this email or contact our support team.</p>
<p>If you have any questions, feel free to reach out to us.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		variables: [
			{ key: "name", label: "User Name", sampleValue: "Sita Sharma" },
			{ key: "verificationUrl", label: "Verification URL", sampleValue: "https://nepalihindu.no/en/verify-email?token=sample-token" },
		],
	},
	{
		key: "password_reset",
		category: "auth_security",
		name: "Password Reset",
		description: "Sent when a user or member requests a password reset link (valid 1 hour).",
		recipientType: "User",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Reset Your Password",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "linear-gradient(135deg, #f59e0b 0%, #dc2626 100%)",
		headerTextColor: "#ffffff",
		subject: "Reset Your Password - Pashupatinath Norway Temple",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>We received a request to reset the password for your Pashupatinath Norway Temple {{userType}} account.</p>
<p>To reset your password, please click the button below:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{resetUrl}}" class="button" style="background: #dc2626;">Reset Password</a>
</div>
<p>Or copy and paste this link in your browser:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{resetUrl}}</p>
<div class="warning">
	<p style="margin: 0 0 8px 0;"><strong>Important:</strong></p>
	<ul style="margin: 0;">
		<li>This link is valid for 1 hour only</li>
		<li>If you didn't request this, please ignore this email</li>
		<li>Never share this link with anyone</li>
	</ul>
</div>
<p>If you have any questions or didn't request this password reset, please contact our support team.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		variables: [
			{ key: "name", label: "User Name", sampleValue: "Sita Sharma" },
			{ key: "userType", label: "Account Type", sampleValue: "member" },
			{ key: "resetUrl", label: "Password Reset URL", sampleValue: "https://nepalihindu.no/en/reset-password?token=sample-token" },
		],
	},
	{
		key: "contact_form_submission",
		category: "contact_admin",
		name: "Contact Form Submission (Admin)",
		description: "Forwarded to the temple admin email whenever a visitor submits the public contact form.",
		recipientType: "Admin",
		language: "English",
		shellVariant: "simple_contact",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "New Contact Form Submission",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#991b1b",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		subject: "New Contact Form Submission from {{name}}",
		bodyHtml: `<p><strong>Name:</strong> {{name}}</p>
<p><strong>Email:</strong> {{email}}</p>
<p style="margin-bottom: 6px;"><strong>Message:</strong></p>
{{message_block}}`,
		footerText: "Sent via Pashupatinath Norway Temple website contact form.",
		variables: [
			{ key: "name", label: "Sender Name", sampleValue: "Bikash Lama" },
			{ key: "email", label: "Sender Email", sampleValue: "bikash@example.com" },
			{ key: "message_block", label: "Formatted Message Box", sampleValue: "", isBlock: true, description: "Auto-formatted multiline message box" },
		],
		sampleBlocks: {
			message_block: `<div style="background:#f9f9f9;padding:16px;border-radius:8px;border:1px solid #eee;">Namaste! I would like to inquire about booking a Satyanarayan Puja for my family next month. Thank you!</div>`,
		},
	},
];
