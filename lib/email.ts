import { Resend } from "resend";
import QRCode from "qrcode";
import { addEmailFooter } from "./emailUtils";
import { BRREG_MINSIDE_URL } from "./membership/welcomeEmailContent";
import { buildEventPassQrPayload } from "./eventPass";
import { buildEventIcs } from "./calendar";
import { EventMode, getResolvedPlatform, normalizeEventMode, normalizeMeetingLink } from "./eventFormat";
import { escapeHtml } from "./emailTemplates/renderer";
import { renderServerEmail } from "./emailTemplates/server";
import {
	DEFAULT_CONTACT_RECIPIENT_EMAIL,
	getContactRecipientByEmail,
} from "./contactRecipients";
import {
	buildLanguagePreferenceFooterHtml,
	resolveRecipientLanguage,
	type CommunicationLanguage,
} from "./communicationLanguage";

// Create Resend client
const resend = new Resend(process.env.RESEND_API_KEY);

async function appendRecipientFooters(
	email: string,
	html: string,
	language: CommunicationLanguage,
	includeUnsubscribe = true,
): Promise<string> {
	const langFooter = buildLanguagePreferenceFooterHtml(email, language);
	const baseHtml = langFooter ? `${html}${langFooter}` : html;
	if (!includeUnsubscribe) return baseHtml;
	return addEmailFooter(email, baseHtml);
}

// Contact form email sender
type sendContactEmail = {
	name: string;
	email: string;
	message: string;
	recipientEmail?: string;
};
export async function sendContactEmail({ name, email, message, recipientEmail }: sendContactEmail) {
	const recipient = getContactRecipientByEmail(recipientEmail);
	const targetEmail =
		recipient?.email || process.env.EMAIL_USER || DEFAULT_CONTACT_RECIPIENT_EMAIL;
	const recipientLabel = recipient?.defaultLabel || "General Inquiries";
	const recipientDisplay = `${recipientLabel} (${targetEmail})`;
	const senderEmail = process.env.EMAIL_USER || DEFAULT_CONTACT_RECIPIENT_EMAIL;

	const safeMessageHtml = escapeHtml(message).replace(/\n/g, "<br/>");
	const rendered = await renderServerEmail(
		"contact_form_submission",
		{
			name,
			email,
			recipientEmail: targetEmail,
			recipientLabel,
			recipient: recipientDisplay,
		},
		{
			message_block: `<div style="background:#f9f9f9;padding:16px;border-radius:8px;border:1px solid #eee;">${safeMessageHtml}</div>`,
		},
		{ message_block: message },
	);

	try {
		const htmlContentWithFooter = await addEmailFooter(email, rendered.html);

		const { error } = await resend.emails.send({
			from: `"Contact Form" <${senderEmail}>`,
			to: [targetEmail],
			replyTo: email,
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending contact form email:", error);
			throw new Error("Failed to send contact form email");
		}

		console.log(`Contact form email sent to ${targetEmail}`);
	} catch (error) {
		console.error("Error sending contact form email:", error);
		throw new Error("Failed to send contact form email");
	}
}

// General Member welcome email (sent immediately on form submission)
type sendGeneralMemberWelcomeEmail = {
	name: string;
	email: string;
	membershipId: string;
	familyMembers?: string[];
	preferredLanguage?: CommunicationLanguage;
};
export async function sendGeneralMemberWelcomeEmail({
	name,
	email,
	membershipId,
	familyMembers,
	preferredLanguage,
}: sendGeneralMemberWelcomeEmail) {
	return sendGeneralMemberWelcomeEmailNepali({
		name,
		email,
		membershipId,
		familyMembers,
		preferredLanguage,
	});
}

// Children Member welcome email (under 15)
type sendChildrenMemberWelcomeEmail = {
	name: string;
	email: string;
	membershipId: string;
	preferredLanguage?: CommunicationLanguage;
};

export async function sendChildrenMemberWelcomeEmail({
	name,
	email,
	membershipId,
	preferredLanguage,
}: sendChildrenMemberWelcomeEmail) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const rendered = await renderServerEmail(
		"children_member_welcome",
		{ name, membershipId },
		{},
		{},
		{ language },
	);
	const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: [email],
		subject: rendered.subject,
		text: rendered.text,
		html: htmlContentWithFooter,
	});

	if (error) {
		console.error("Error sending Children welcome email:", error);
		throw new Error("Failed to send Children welcome email");
	}
}

// Age-15 automatic promotion email
type sendAge15PromotionEmail = {
	name: string;
	email: string;
	membershipId: string;
	promotedTo: "Active" | "General";
	setupToken?: string;
	requiresEmailSetup?: boolean;
	preferredLanguage?: CommunicationLanguage;
};

export async function sendAge15PromotionEmail({
	name,
	email,
	membershipId,
	promotedTo,
	setupToken,
	requiresEmailSetup = false,
	preferredLanguage,
}: sendAge15PromotionEmail) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
	const setupUrl = setupToken ? `${baseUrl}/${language}/set-password?token=${setupToken}` : "";
	const isActive = promotedTo === "Active" && Boolean(setupUrl);

	const emailPromptText =
		language === "ne"
			? requiresEmailSetup
				? "तपाईंको खाता हाल पारिवारिक इमेल ठेगानामा जोडिएको हुनाले, तपाईंलाई आफ्नो व्यक्तिगत इमेल ठेगाना प्रविष्ट गरी पासवर्ड बनाउन अनुरोध गरिनेछ।"
				: "आफ्नो सदस्य पोर्टल पहुँच गर्न कृपया आफ्नो पासवर्ड सेट गर्नुहोस् (र आवश्यक परेमा आफ्नो व्यक्तिगत इमेल प्रमाणित गर्नुहोस्)।"
			: requiresEmailSetup
				? "Because your account currently shares a family email address, you will be asked to enter your own personal email address and create a password."
				: "Please set your password (and verify your personal email if needed) to access your member portal.";

	const rendered = isActive
		? await renderServerEmail(
				"age_15_promotion_active",
				{
					name,
					membershipId,
					emailPromptText,
					setupUrl,
				},
				{},
				{},
				{ language },
			)
		: await renderServerEmail(
				"age_15_promotion_general",
				{
					name,
					membershipId,
				},
				{},
				{},
				{ language },
			);

	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, language);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: [email],
		subject: rendered.subject,
		text: rendered.text,
		html: htmlWithFooter,
	});

	if (error) {
		console.error("Error sending age-15 promotion email:", error);
		throw new Error("Failed to send age-15 promotion email");
	}
}

// Single-language (English OR Nepali based on member preference) General Member welcome email
type sendGeneralMemberWelcomeEmailNepali = {
	name: string;
	email: string;
	membershipId: string;
	familyMembers?: string[];
	preferredLanguage?: CommunicationLanguage;
};
export async function sendGeneralMemberWelcomeEmailNepali({
	name,
	email,
	membershipId,
	familyMembers,
	preferredLanguage,
}: sendGeneralMemberWelcomeEmailNepali) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const cleanFamilyMembers = (familyMembers || []).map((m) => m.trim()).filter(Boolean);
	const resolvedBaseUrl = (process.env.NEXTAUTH_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const cancellationPdfUrl = `${resolvedBaseUrl}/utmeldingsblankett-juli2006.pdf`;
	const safeFamily = cleanFamilyMembers.map(escapeHtml).join(", ");

	const rendered = await renderServerEmail(
		"general_member_welcome",
		{
			name,
			membershipId,
			brregUrl: BRREG_MINSIDE_URL,
			cancellationPdfUrl,
		},
		{
			nepali_family_block: safeFamily
				? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>परिवारका सदस्यहरू दर्ता:</strong> ${safeFamily}</p>`
				: "",
			english_family_block: safeFamily
				? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>Family Members Registered:</strong> ${safeFamily}</p>`
				: "",
		},
		{
			nepali_family_block: cleanFamilyMembers.length > 0 ? `परिवारका सदस्यहरू दर्ता: ${cleanFamilyMembers.join(", ")}` : "",
			english_family_block: cleanFamilyMembers.length > 0 ? `Family Members Registered: ${cleanFamilyMembers.join(", ")}` : "",
		},
		{ language },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending General Member welcome email:", error);
			throw new Error("Failed to send General Member welcome email");
		}

		console.log(`General Member welcome email (${language}) sent to:`, email);
	} catch (error) {
		console.error("Error sending General Member welcome email:", error);
		throw new Error("Failed to send General Member welcome email");
	}
}

// Active Member approval email (sent when admin approves membership)
type sendActiveMemberApprovalEmailEnglish = {
	name: string;
	email: string;
	setupToken: string;
	familyMembers?: string[];
};
export async function sendActiveMemberApprovalEmailEnglish({ name, email, setupToken, familyMembers }: sendActiveMemberApprovalEmailEnglish) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/en/set-password?token=${setupToken}`;
	const cleanFamily = (familyMembers || []).map((m) => m.trim()).filter(Boolean);

	const rendered = await renderServerEmail(
		"active_member_approval_en",
		{ name, setupUrl },
		{
			family_members_block:
				cleanFamily.length > 0
					? `<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 16px 20px; margin: 20px 0; border-radius: 5px; border-top: 1px solid #f5f5f4; border-right: 1px solid #f5f5f4; border-bottom: 1px solid #f5f5f4;">
	<h3 style="margin: 0 0 8px 0; color: #CC0000; font-size: 15px; font-weight: bold;">Family Members Registered</h3>
	<p style="margin: 0; font-weight: bold;">${cleanFamily.map(escapeHtml).join(", ")}</p>
</div>`
					: "",
		},
		{
			family_members_block: cleanFamily.length > 0 ? `Family Members Registered: ${cleanFamily.join(", ")}` : "",
		},
		{ language: "en" },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, "en");

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending Active Member approval email:", error);
			throw new Error(error.message || "Failed to send Active Member approval email");
		}

		console.log("Active Member approval email sent to:", email);
	} catch (error) {
		console.error("Error sending Active Member approval email:", error);
		throw error;
	}
}

// Nepali Active Member approval email
type sendActiveMemberApprovalEmail = {
	name: string;
	email: string;
	setupToken: string;
	familyMembers?: string[];
};

export async function sendActiveMemberApprovalEmail({ name, email, setupToken, familyMembers }: sendActiveMemberApprovalEmail) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/ne/set-password?token=${setupToken}`;
	const cleanFamily = (familyMembers || []).map((m) => m.trim()).filter(Boolean);

	const rendered = await renderServerEmail(
		"active_member_approval_ne",
		{ name, setupUrl },
		{
			family_members_block:
				cleanFamily.length > 0
					? `<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 16px 20px; margin: 20px 0; border-radius: 5px; border-top: 1px solid #f5f5f4; border-right: 1px solid #f5f5f4; border-bottom: 1px solid #f5f5f4;">
	<h3 style="margin: 0 0 8px 0; color: #CC0000; font-size: 15px; font-weight: bold;">परिवारका सदस्यहरू दर्ता</h3>
	<p style="margin: 0; font-weight: bold;">${cleanFamily.map(escapeHtml).join(", ")}</p>
</div>`
					: "",
		},
		{
			family_members_block: cleanFamily.length > 0 ? `परिवारका सदस्यहरू दर्ता: ${cleanFamily.join(", ")}` : "",
		},
		{ language: "ne" },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, "ne");

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending Nepali Active Member approval email:", error);
			throw new Error(error.message || "Failed to send Nepali Active Member approval email");
		}

		console.log("Nepali Active Member approval email sent to:", email);
	} catch (error) {
		console.error("Error sending Nepali Active Member approval email:", error);
		throw error;
	}
}

// Verification follow-up email for BRREG-flagged / rejected members
type AffectedFollowupMember = {
	name: string;
	personalNumber: string;
	reason?: string;
	membershipType?: string;
};

type sendVerificationFollowupEmail = {
	name: string;
	email: string;
	personalNumber: string;
	reason?: string;
	affectedMembers?: AffectedFollowupMember[];
};

// General donation thank you email for all donors (members and non-members)
type sendDonationThankYouEmail = {
	name: string;
	email: string;
	amount: number;
	currency: string;
	transactionId: string;
	date: string;
	message?: string;
	membershipId?: string;
};

export type DonationAccountingNotificationPayload = {
	donorName: string;
	donorEmail?: string;
	donorPhone?: string;
	address?: string;
	amount: number;
	currency?: string;
	transactionId: string;
	paymentMethod: string;
	date: string;
	message?: string;
	membershipId?: string;
	taxId?: string;
	isAnonymous?: boolean;
	donationType?: string;
	donationPurpose?: string;
};

// Generic email sender function for broadcast and other purposes
type sendEmail = {
	to: string;
	subject: string;
	text?: string;
	html?: string;
};

// Membership lookup verification email
type sendMembershipLookupVerificationEmail = {
	name: string;
	email: string;
	verificationCode: string;
};

export async function sendMembershipLookupVerificationEmail({ name, email, verificationCode }: sendMembershipLookupVerificationEmail) {
	const language = await resolveRecipientLanguage({ email });
	const rendered = await renderServerEmail(
		"membership_lookup_verification",
		{ name, verificationCode },
		{},
		{},
		{ language },
	);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: rendered.html,
		});

		if (error) {
			console.error("Error sending membership lookup verification email:", error);
			throw new Error("Failed to send membership lookup verification email");
		}

		console.log("Membership lookup verification email sent to:", email);
	} catch (error) {
		console.error("Error sending membership lookup verification email:", error);
		throw new Error("Failed to send membership lookup verification email");
	}
}

export async function sendEmail({ to, subject, text, html }: sendEmail) {
	try {
		const mailOptions = {
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [to],
			subject,
			text: text || "",
			html: html || text || "",
		};

		const { error } = await resend.emails.send(mailOptions);

		if (error) {
			console.error("Error sending email:", error);
			throw new Error(`Failed to send email: ${error.message}`);
		}

		console.log("Email sent successfully to:", to);
	} catch (error) {
		console.error("Error in sendEmail function:", error);
		throw error;
	}
}

export async function sendDonationThankYouEmail({ name, email, amount, currency = "NOK", transactionId, date, message, membershipId }: sendDonationThankYouEmail) {
	const language = await resolveRecipientLanguage({ email });
	const isNepali = language === "ne";
	const formattedDate = new Date(date).toLocaleDateString(isNepali ? "ne-NP" : "en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
	});
	const contactEmail = process.env.EMAIL_USER || "post@nepalihindu.no";

	const detailsHtml = `<div class="donation-details">
	<h4 style="margin: 0 0 15px 0; color: #10b981;">${isNepali ? "📋 दान विवरण" : "📋 Donation Details"}</h4>
	<div style="margin: 8px 0;"><strong>${isNepali ? "रकम:" : "Amount:"}</strong> ${escapeHtml(String(amount))} ${escapeHtml(currency)}</div>
	<div style="margin: 8px 0;"><strong>${isNepali ? "मिति:" : "Date:"}</strong> ${escapeHtml(formattedDate)}</div>
	<div style="margin: 8px 0;"><strong>${isNepali ? "कारोबार आईडी:" : "Transaction ID:"}</strong> ${escapeHtml(transactionId)}</div>
	${message ? `<div style="margin: 8px 0;"><strong>${isNepali ? "सन्देश:" : "Message:"}</strong> ${escapeHtml(message)}</div>` : ""}
	${membershipId ? `<div style="margin: 8px 0;"><strong>${isNepali ? "सदस्यता आईडी:" : "Membership ID:"}</strong> ${escapeHtml(membershipId)}</div>` : ""}
</div>`;

	const detailsText = [
		`• ${isNepali ? "रकम" : "Amount"}: ${amount} ${currency}`,
		`• ${isNepali ? "मिति" : "Date"}: ${formattedDate}`,
		`• ${isNepali ? "कारोबार आईडी" : "Transaction ID"}: ${transactionId}`,
		message ? `• ${isNepali ? "सन्देश" : "Message"}: ${message}` : null,
		membershipId ? `• ${isNepali ? "सदस्यता आईडी" : "Membership ID"}: ${membershipId}` : null,
	]
		.filter(Boolean)
		.join("\n");

	const rendered = await renderServerEmail(
		"donation_thank_you",
		{ name, amount, currency, formattedDate, transactionId, contactEmail },
		{ donation_details_block: detailsHtml },
		{ donation_details_block: detailsText },
		{ language },
	);
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, language, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});

		if (error) {
			console.error("Error sending donation thank you email:", error);
			throw new Error("Failed to send donation thank you email");
		}

		console.log("Donation thank you email sent to:", email);
	} catch (error) {
		console.error("Error sending donation thank you email:", error);
		throw new Error("Failed to send donation thank you email");
	}
}

export async function sendDonationAccountingNotificationEmail(payload: DonationAccountingNotificationPayload) {
	const accountingEmail = process.env.DONATION_ACCOUNTING_EMAIL || "regnskap@nepalihindu.no";
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const currency = payload.currency || "NOK";
	const formattedDate = new Date(payload.date).toLocaleString("nb-NO", {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
	const displayDonorName = payload.isAnonymous ? "Anonymous Donor" : payload.donorName || "Unknown Donor";
	const validDonorEmail = !payload.isAnonymous && payload.donorEmail ? payload.donorEmail : undefined;

	const detailRows: Array<[string, string]> = [
		["Donor Name", payload.isAnonymous ? `${displayDonorName} (Anonymous on website)` : displayDonorName],
		["Amount", `${payload.amount} ${currency}`],
		["Payment Method", payload.paymentMethod],
		["Date", formattedDate],
		["Transaction ID", payload.transactionId],
	];

	if (validDonorEmail) detailRows.push(["Donor Email", validDonorEmail]);
	if (payload.donorPhone) detailRows.push(["Phone", payload.donorPhone]);
	if (payload.address) detailRows.push(["Address", payload.address]);
	if (payload.membershipId) detailRows.push(["Membership ID", payload.membershipId]);
	if (payload.taxId) detailRows.push(["Tax ID", payload.taxId]);
	if (payload.donationType) detailRows.push(["Donation Type", payload.donationType]);
	if (payload.donationPurpose) detailRows.push(["Purpose", payload.donationPurpose]);
	if (payload.message) detailRows.push(["Message", payload.message]);

	const htmlRows = detailRows
		.map(
			([label, value]) =>
				`<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;width:160px;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escapeHtml(value)}</td></tr>`,
		)
		.join("");

	const rendered = await renderServerEmail(
		"donation_accounting_notification",
		{
			amount: payload.amount,
			currency,
			displayDonorName,
			paymentMethod: payload.paymentMethod,
		},
		{
			accounting_table_block: `<table style="width:100%;border-collapse:collapse;font-size:14px;">${htmlRows}</table>`,
		},
		{
			accounting_table_block: detailRows.map(([label, value]) => `${label}: ${value}`).join("\n"),
		},
	);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [accountingEmail],
		subject: rendered.subject,
		text: rendered.text,
		html: rendered.html,
	});

	if (error) {
		console.error("Error sending donation accounting notification email:", error);
		throw new Error("Failed to send donation accounting notification email");
	}

	console.log("Donation accounting notification email sent to:", accountingEmail);
}

export async function sendDonationSuccessEmails(payload: DonationAccountingNotificationPayload) {
	const validDonorEmail = !payload.isAnonymous && payload.donorEmail ? payload.donorEmail : undefined;

	if (validDonorEmail) {
		try {
			await sendDonationThankYouEmail({
				name: payload.donorName || "Valued Supporter",
				email: validDonorEmail,
				amount: payload.amount,
				currency: payload.currency || "NOK",
				transactionId: payload.transactionId,
				date: payload.date,
				message: payload.message,
				membershipId: payload.membershipId,
			});
		} catch (emailError) {
			console.error("[DonationEmail] Error sending donor thank you email:", emailError);
		}
	}

	try {
		await sendDonationAccountingNotificationEmail(payload);
	} catch (emailError) {
		console.error("[DonationEmail] Error sending accounting notification email:", emailError);
	}
}

export async function sendVerificationFollowupEmail({ name, email, personalNumber, reason, affectedMembers }: sendVerificationFollowupEmail) {
	const baseUrl = (process.env.NEXTAUTH_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const cancellationPdfUrl = `${baseUrl}/utmeldingsblankett-juli2006.pdf`;
	const brregMinsideUrl = BRREG_MINSIDE_URL;

	const membersList = affectedMembers && affectedMembers.length > 0 ? affectedMembers : [{ name, personalNumber, reason }];
	const hasChildMember = membersList.some((m) => m.membershipType === "Children");
	const maskPn = (pn: string) => (pn && pn.length === 11 ? `${pn.slice(0, 6)}*****` : pn);

	const membersTextBlock = membersList
		.map((m) => `• ${m.name}${m.membershipType === "Children" ? " [Children]" : ""} (${maskPn(m.personalNumber)})${m.reason ? ` — ${m.reason}` : ""}`)
		.join("\n");

	const membersHtmlBlock = membersList
		.map(
			(m) =>
				`<li style="margin: 8px 0;"><strong>${escapeHtml(m.name)}</strong>${m.membershipType === "Children" ? ' <span style="background:#fce7f3;color:#9d174d;padding:1px 6px;border-radius:4px;font-size:11px;">Children</span>' : ""} (<code>${escapeHtml(maskPn(m.personalNumber))}</code>)${m.reason ? `<br><span style="color:#b45309;font-size:13px;">${escapeHtml(m.reason)}</span>` : ""}</li>`,
		)
		.join("");

	const language = await resolveRecipientLanguage({ email });
	const rendered = await renderServerEmail(
		"brreg_verification_followup",
		{ name, brregMinsideUrl, cancellationPdfUrl },
		{
			members_list_block: `<div class="warning-box">
	<h3 style="margin: 0 0 10px 0; color: #b45309;">${language === "ne" ? "⚠️ BRREG बाट अस्वीकृत" : "⚠️ Flagged by BRREG"}</h3>
	<ul style="margin: 0; padding-left: 20px;">${membersHtmlBlock}</ul>
</div>`,
			child_phone_notice_block: hasChildMember
				? language === "ne"
					? `<li style="margin: 8px 0;">बालबालिका कुन संस्थामा आबद्ध छन् भनेर बुझ्न BRREG मा फोन गर्नुहोस्: <strong>+47 75 00 75 00</strong> (Mon–Fri 09:00–12:00)</li>`
					: `<li style="margin: 8px 0;">For children under 15, Minside only shows adults — call BRREG: <strong>+47 75 00 75 00</strong> (Mon–Fri 09:00–12:00)</li>`
				: "",
		},
		{
			members_list_block: membersTextBlock,
			child_phone_notice_block: hasChildMember
				? language === "ne"
					? "• बालबालिकाको सदस्यता जाँच गर्न BRREG मा फोन गर्नुहोस्: +47 75 00 75 00 (Mon–Fri 09:00–12:00)"
					: "• For children under 15, call BRREG: +47 75 00 75 00 (Mon–Fri 09:00–12:00)"
				: "",
		},
		{ language },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending verification follow-up email:", error);
			throw new Error("Failed to send verification follow-up email");
		}

		console.log("Verification follow-up email sent to:", email);
	} catch (error) {
		console.error("Error sending verification follow-up email:", error);
		throw new Error("Failed to send verification follow-up email");
	}
}

// Oslo verification approval email with password setup link
type sendBRREGVerificationApprovalEmail = {
	name: string;
	email: string;
	setupToken: string;
	preferredLanguage?: CommunicationLanguage;
};

export async function sendBRREGVerificationApprovalEmail({
	name,
	email,
	setupToken,
	preferredLanguage,
}: sendBRREGVerificationApprovalEmail) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
	const setupUrl = `${baseUrl}/${language}/set-password?token=${setupToken}`;
	const rendered = await renderServerEmail(
		"brreg_verification_approval",
		{ name, setupUrl },
		{},
		{},
		{ language },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending Oslo verification approval email:", error);
			throw new Error("Failed to send Oslo verification approval email");
		}

		console.log(`Oslo verification approval email (${language}) sent to:`, email);
	} catch (error) {
		console.error("Error sending Oslo verification approval email:", error);
		throw new Error("Failed to send Oslo verification approval email");
	}
}

// Welcome email with password setup link (respects recipient preferred language)
type sendWelcomeEmail = {
	name: string;
	email: string;
	setupToken: string;
	familyMembers?: string[];
	preferredLanguage?: CommunicationLanguage;
};
export async function sendWelcomeEmail({
	name,
	email,
	setupToken,
	familyMembers,
	preferredLanguage,
}: sendWelcomeEmail) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const isNepali = language === "ne";
	const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
	const setupUrl = `${baseUrl}/${language}/set-password?token=${setupToken}`;
	const cleanFamily = (familyMembers || []).map((m) => m.trim()).filter(Boolean);
	const familyHeading = isNepali ? "परिवारका सदस्यहरू दर्ता" : "Family Members Registered";

	const rendered = await renderServerEmail(
		"welcome_email_legacy",
		{ name, setupUrl },
		{
			family_members_block:
				cleanFamily.length > 0
					? `<div style="background: #f9fafb; border-left: 4px solid #10b981; padding: 16px 20px; margin: 20px 0; border-radius: 5px;">
	<h3 style="margin: 0 0 8px 0; color: #10b981; font-size: 15px;">${familyHeading}</h3>
	<p style="margin: 0; font-weight: bold;">${cleanFamily.map(escapeHtml).join(", ")}</p>
</div>`
					: "",
		},
		{
			family_members_block: cleanFamily.length > 0 ? `${familyHeading}: ${cleanFamily.join(", ")}` : "",
		},
		{ language },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending welcome email:", error);
			throw new Error(error.message || "Failed to send welcome email");
		}

		console.log(`Welcome email (${language}) sent to:`, email);
	} catch (error) {
		console.error("Error sending welcome email:", error);
		throw error;
	}
}

// Newsletter subscription thank you email
export async function sendSubscriptionThankYouEmail(email: string, preferredLanguage?: CommunicationLanguage) {
	const language = await resolveRecipientLanguage({ email, explicitLanguage: preferredLanguage });
	const websiteUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
	const contactEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const rendered = await renderServerEmail(
		"newsletter_subscription_thank_you",
		{ websiteUrl, contactEmail },
		{},
		{},
		{ language },
	);
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, language, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});

		if (error) {
			console.error("Error sending subscription thank you email:", error);
			throw new Error("Failed to send subscription thank you email");
		}

		console.log("Subscription thank you email sent to:", email);
	} catch (error) {
		console.error("Error sending subscription thank you email:", error);
		throw new Error("Failed to send subscription thank you email");
	}
}

// Email verification email for email change
type sendEmailVerificationEmail = {
	name: string;
	email: string;
	verificationToken: string;
};
export async function sendEmailVerificationEmail({ name, email, verificationToken }: sendEmailVerificationEmail) {
	const language = await resolveRecipientLanguage({ email });
	const verificationUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/${language}/verify-email?token=${verificationToken}`;
	const rendered = await renderServerEmail(
		"email_change_verification",
		{ name, verificationUrl },
		{},
		{},
		{ language },
	);

	try {
		const htmlContentWithFooter = await appendRecipientFooters(email, rendered.html, language);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending email verification email:", error);
			throw new Error("Failed to send email verification email");
		}

		console.log("Email verification email sent to:", email);
	} catch (error) {
		console.error("Error sending email verification email:", error);
		throw new Error("Failed to send email verification email");
	}
}

// Password reset email
type sendPasswordResetEmail = {
	name: string;
	email: string;
	resetUrl: string;
	userType: string;
};
export async function sendPasswordResetEmail({ name, email, resetUrl, userType }: sendPasswordResetEmail) {
	const language = await resolveRecipientLanguage({ email });
	const rendered = await renderServerEmail(
		"password_reset",
		{ name, resetUrl, userType },
		{},
		{},
		{ language },
	);
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, language, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});

		if (error) {
			console.error("Error sending password reset email:", error);
			throw new Error("Failed to send password reset email");
		}

		console.log("Password reset email sent to:", email);
	} catch (error) {
		console.error("Error sending password reset email:", error);
		throw new Error("Failed to send password reset email");
	}
}

// Birthday wish email
type sendBirthdayWishEmail = {
	name: string;
	email: string;
	age: number;
};

export async function sendBirthdayWishEmail({ name, email, age }: sendBirthdayWishEmail) {
	const language = await resolveRecipientLanguage({ email });
	const rendered = await renderServerEmail("birthday_wish", { name, age }, {}, {}, { language });
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, language, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});

		if (error) {
			console.error("Error sending birthday wish email:", error);
			throw new Error(`Resend error: ${JSON.stringify(error)}`);
		}

		console.log("Birthday wish email sent to:", email);
	} catch (error) {
		console.error("Error sending birthday wish email:", error);
		throw new Error(`Resend error: ${JSON.stringify(error)}`);
	}
}

export interface DemoBookingEmailPayload {
	bookingRef: string;
	category: string;
	serviceTitle: string;
	hallTitle?: string;
	locationType: string;
	pujariName: string;
	date: string;
	timeSlot: string;
	customerName: string;
	customerEmail: string;
	customerPhone?: string;
	homeAddress?: string;
	gotraOrNotes?: string;
	includeSamagriKit?: boolean;
	isTempleMember?: boolean;
	totalNOK: number;
	paymentStatus: string;
	stripeSessionId: string;
	paymentIntentId?: string;
	pinCode: string;
}

function formatDemoCategoryLabel(category: string, language: CommunicationLanguage = "en"): string {
	if (language === "ne") {
		if (category === "hall") return "मन्दिर हल / क्षेत्र भाडा (डेमो)";
		if (category === "combined") return "पुजारी + मन्दिर हल भाडा (डेमो)";
		return "पुजारी बुकिङ (डेमो)";
	}
	if (category === "hall") return "Temple Hall / Area Hire (Demo)";
	if (category === "combined") return "Pujari + Temple Hall Hire (Demo)";
	return "Pujari Booking (Demo)";
}

export async function sendDemoBookingUserEmail(payload: DemoBookingEmailPayload) {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const spacedPin = `${payload.pinCode.slice(0, 3)} ${payload.pinCode.slice(3)}`;
	const language = await resolveRecipientLanguage({ email: payload.customerEmail });
	const isNepali = language === "ne";
	const categoryLabel = formatDemoCategoryLabel(payload.category, language);

	const pinCardHtml = isNepali
		? `<div class="pin-card">
	<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#92400e;">एकपटक प्रयोग हुने ६-अंकको गेट किबक्स PIN (डेमो)</div>
	<div class="pin-code">${escapeHtml(spacedPin)}</div>
	<p style="margin:0;font-size:13px;color:#78350f;">मन्दिरको गेट किबक्स खोल्न यो ६-अंकको PIN प्रयोग गर्नुहोस्।<br /><em>(नोट: यो परीक्षणका लागि बनाइएको डेमो PIN हो; हाल कुनै लाइभ लकबक्स जोडिएको छैन।)</em></p>
</div>`
		: `<div class="pin-card">
	<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#92400e;">One-Time 6-Digit Gate Keybox PIN (Demo)</div>
	<div class="pin-code">${escapeHtml(spacedPin)}</div>
	<p style="margin:0;font-size:13px;color:#78350f;">Use this 6-digit PIN code on the temple gate keybox to unlock the key placed inside.<br /><em>(Note: This is a demo PIN generated for preview testing; no live lockbox is connected yet.)</em></p>
</div>`;

	const summaryHtml = `<table style="width:100%;border-collapse:collapse;margin-top:8px;">
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;width:42%;">${isNepali ? "बुकिङ प्रकार" : "Booking Type"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(categoryLabel)}</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "सेवा" : "Service"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.serviceTitle)}</td></tr>
	${payload.hallTitle ? `<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "मन्दिर हल / क्षेत्र" : "Temple Hall / Area"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.hallTitle)}</td></tr>` : ""}
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "स्थान" : "Location"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${payload.locationType === "home_visit" ? (isNepali ? "घरमै पूजा" : "Home Visit") : (isNepali ? "पशुपतिनाथ मन्दिरमा" : "At Pashupatinath Temple")}</td></tr>
	${payload.homeAddress ? `<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "ठेगाना" : "Visit Address"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.homeAddress)}</td></tr>` : ""}
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "छानिएको पुजारी" : "Preferred Pujari"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.pujariName)}</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "मिति र समय" : "Date &amp; Time"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "सामग्री किट" : "Samagri Kit"}</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">${payload.includeSamagriKit ? (isNepali ? "समावेश (+350 NOK)" : "Included (+350 NOK)") : (isNepali ? "भक्तले आफैँ ल्याउने" : "Devotee brings own")}</td></tr>
	<tr><td style="padding:9px 0;color:#6b7280;">${isNepali ? "जम्मा भुक्तानी (Stripe)" : "Total Paid (Stripe)"}</td><td style="padding:9px 0;font-weight:600;color:#111827;">${payload.totalNOK} NOK (${escapeHtml(payload.paymentStatus.toUpperCase())})</td></tr>
	${payload.gotraOrNotes ? `<tr><td style="padding:9px 0;border-top:1px solid #f3f4f6;color:#6b7280;">${isNepali ? "संकल्प / टिप्पणी" : "Sankalpa / Notes"}</td><td style="padding:9px 0;border-top:1px solid #f3f4f6;font-weight:600;color:#111827;">${escapeHtml(payload.gotraOrNotes)}</td></tr>` : ""}
</table>`;

	const rendered = await renderServerEmail(
		"demo_booking_user",
		{
			customerName: payload.customerName,
			bookingRef: payload.bookingRef,
			totalNOK: payload.totalNOK,
			pinCode: spacedPin,
		},
		{
			pin_card_block: pinCardHtml,
			booking_summary_block: summaryHtml,
		},
		{
			pin_card_block: isNepali
				? `एकपटक प्रयोग हुने ६-अंकको गेट किबक्स PIN (डेमो): ${payload.pinCode}`
				: `One-Time 6-Digit Gate Keybox PIN (Demo): ${payload.pinCode}`,
		},
		{ language },
	);
	const htmlWithFooter = await appendRecipientFooters(payload.customerEmail, rendered.html, language, false);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [payload.customerEmail],
		subject: rendered.subject,
		text: rendered.text,
		html: htmlWithFooter,
	});

	if (error) {
		throw new Error(`Resend user demo email error: ${JSON.stringify(error)}`);
	}
}

export async function sendDemoBookingAdminEmail(payload: DemoBookingEmailPayload) {
	const adminEmail = process.env.ADMIN_EMAIL || process.env.EMAIL_USER;
	if (!adminEmail) {
		throw new Error("ADMIN_EMAIL / EMAIL_USER is not configured");
	}
	const senderEmail = process.env.EMAIL_USER || adminEmail;
	const categoryLabel = formatDemoCategoryLabel(payload.category);

	const tableHtml = `<table style="width:100%;border-collapse:collapse;font-size:14px;">
	<tr><td style="padding:8px 0;color:#6b7280;width:40%;">Customer Name</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.customerName)}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Customer Email</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.customerEmail)}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Customer Phone</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.customerPhone || "Not provided")}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Booking Type</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(categoryLabel)}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Service</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.serviceTitle)}</td></tr>
	${payload.hallTitle ? `<tr><td style="padding:8px 0;color:#6b7280;">Hall / Area</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.hallTitle)}</td></tr>` : ""}
	<tr><td style="padding:8px 0;color:#6b7280;">Location</td><td style="padding:8px 0;font-weight:600;">${payload.locationType === "home_visit" ? "Home Visit" : "At Temple"}</td></tr>
	${payload.homeAddress ? `<tr><td style="padding:8px 0;color:#6b7280;">Address</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.homeAddress)}</td></tr>` : ""}
	<tr><td style="padding:8px 0;color:#6b7280;">Pujari</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.pujariName)}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Date &amp; Time</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Generated 6-Digit PIN</td><td style="padding:8px 0;font-weight:800;font-family:monospace;font-size:16px;color:#991b1b;">${escapeHtml(payload.pinCode)}</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Payment Status</td><td style="padding:8px 0;font-weight:700;color:#059669;">${escapeHtml(payload.paymentStatus.toUpperCase())} — ${payload.totalNOK} NOK</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Stripe Session ID</td><td style="padding:8px 0;font-family:monospace;font-size:12px;">${escapeHtml(payload.stripeSessionId)}</td></tr>
	${payload.paymentIntentId ? `<tr><td style="padding:8px 0;color:#6b7280;">Payment Intent</td><td style="padding:8px 0;font-family:monospace;font-size:12px;">${escapeHtml(payload.paymentIntentId)}</td></tr>` : ""}
	${payload.gotraOrNotes ? `<tr><td style="padding:8px 0;color:#6b7280;">Sankalpa / Notes</td><td style="padding:8px 0;">${escapeHtml(payload.gotraOrNotes)}</td></tr>` : ""}
</table>`;

	const rendered = await renderServerEmail(
		"demo_booking_admin",
		{
			bookingRef: payload.bookingRef,
			totalNOK: payload.totalNOK,
			customerName: payload.customerName,
		},
		{ admin_booking_table_block: tableHtml },
	);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Booking Demo" <${senderEmail}>`,
		to: [adminEmail],
		subject: rendered.subject,
		text: rendered.text,
		html: rendered.html,
	});

	if (error) {
		throw new Error(`Resend admin demo email error: ${JSON.stringify(error)}`);
	}
}

export interface PujariDecisionEmailPayload {
	bookingRef: string;
	action: "accepted" | "declined" | "remarks_updated";
	pujariName: string;
	pujariEmail?: string;
	customerName: string;
	customerEmail: string;
	serviceTitle: string;
	date: string;
	timeSlot: string;
	reason?: string;
	remarks?: string;
}

export async function sendPujariDecisionEmails(payload: PujariDecisionEmailPayload): Promise<{
	userEmailSent: boolean;
	adminEmailSent: boolean;
}> {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const adminEmail = process.env.ADMIN_EMAIL || process.env.EMAIL_USER;

	const actionLabel =
		payload.action === "accepted"
			? "Booking Accepted by Pujari"
			: payload.action === "declined"
				? "Booking Declined by Pujari"
				: "Pujari Remarks Updated";

	const followUpText =
		payload.action === "declined"
			? "Our temple administration has been notified and will assist you with rescheduling, assigning another Pujari, or processing a refund if needed."
			: "If you have any questions, please reply to this email or contact Pashupatinath Norway Temple.";

	let userEmailSent = false;
	let adminEmailSent = false;

	if (payload.customerEmail) {
		try {
			const userLanguage = await resolveRecipientLanguage({ email: payload.customerEmail });
			const isNepali = userLanguage === "ne";
			const localizedActionLabel = isNepali
				? payload.action === "accepted"
					? "पुजारीद्वारा बुकिङ स्वीकार"
					: payload.action === "declined"
						? "पुजारीद्वारा बुकिङ अस्वीकार"
						: "पुजारीको टिप्पणी अद्यावधिक"
				: actionLabel;
			const localizedFollowUpText = isNepali
				? payload.action === "declined"
					? "हाम्रो मन्दिर प्रशासनलाई जानकारी गराइएको छ र मिति सार्न, अर्को पुजारी तोक्न वा आवश्यक परेमा रकम फिर्ता गर्न मद्दत गर्नेछ।"
					: "कुनै प्रश्न भएमा कृपया यो इमेलको जवाफ दिनुहोस् वा पशुपतिनाथ नर्वे मन्दिरमा सम्पर्क गर्नुहोस्।"
				: followUpText;
			const localizedUserNoticesHtml = [
				payload.reason ? `<div style="background:#fef2f2;border-left:4px solid #dc2626;padding:12px 16px;border-radius:6px;margin:14px 0;"><strong>${isNepali ? "कारण:" : "Reason:"}</strong> ${escapeHtml(payload.reason)}</div>` : "",
				payload.remarks ? `<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:6px;margin:14px 0;"><strong>${isNepali ? "पुजारीको टिप्पणी:" : "Pujari Remarks:"}</strong> ${escapeHtml(payload.remarks)}</div>` : "",
			]
				.filter(Boolean)
				.join("\n");

			const renderedUser = await renderServerEmail(
				"pujari_decision_user",
				{
					bookingRef: payload.bookingRef,
					actionLabel: localizedActionLabel,
					customerName: payload.customerName,
					pujariName: payload.pujariName,
					serviceTitle: payload.serviceTitle,
					date: payload.date,
					timeSlot: payload.timeSlot,
					followUpText: localizedFollowUpText,
				},
				{ decision_notices_block: localizedUserNoticesHtml },
				{},
				{ language: userLanguage },
			);
			const htmlWithFooter = await appendRecipientFooters(payload.customerEmail, renderedUser.html, userLanguage, false);
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [payload.customerEmail],
				subject: renderedUser.subject,
				text: renderedUser.text,
				html: htmlWithFooter,
			});
			if (!error) userEmailSent = true;
			else console.error("[PujariDecision] User email error:", error);
		} catch (err) {
			console.error("[PujariDecision] User email exception:", err);
		}
	}

	if (adminEmail) {
		try {
			const adminNoticesHtml = [
				payload.reason ? `<p><strong>Decline Reason:</strong> ${escapeHtml(payload.reason)}</p>` : "",
				payload.remarks ? `<p><strong>Pujari Remarks:</strong> ${escapeHtml(payload.remarks)}</p>` : "",
			]
				.filter(Boolean)
				.join("\n");

			const renderedAdmin = await renderServerEmail(
				"pujari_decision_admin",
				{
					bookingRef: payload.bookingRef,
					actionLabel,
					pujariName: payload.pujariName,
					pujariEmail: payload.pujariEmail || "",
					customerName: payload.customerName,
					customerEmail: payload.customerEmail,
					serviceTitle: payload.serviceTitle,
					date: payload.date,
					timeSlot: payload.timeSlot,
				},
				{ decision_notices_block: adminNoticesHtml },
			);
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Booking" <${senderEmail}>`,
				to: [adminEmail],
				subject: renderedAdmin.subject,
				text: renderedAdmin.text,
				html: renderedAdmin.html,
			});
			if (!error) adminEmailSent = true;
			else console.error("[PujariDecision] Admin email error:", error);
		} catch (err) {
			console.error("[PujariDecision] Admin email exception:", err);
		}
	}

	return { userEmailSent, adminEmailSent };
}

export async function sendPujariRoleAssignedEmail(params: { name: string; email: string; setupToken?: string }) {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const baseUrl = (process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
	const pujariLanguage = await resolveRecipientLanguage({ email: params.email });
	const isNepali = pujariLanguage === "ne";
	const actionUrl = params.setupToken
		? `${baseUrl}/${pujariLanguage}/set-password?token=${params.setupToken}`
		: `${baseUrl}/${pujariLanguage}/login`;
	const ctaLabel = isNepali
		? params.setupToken
			? "पासवर्ड सेट गरी ड्यासबोर्ड खोल्नुहोस्"
			: "सदस्य ड्यासबोर्डमा लगइन गर्नुहोस्"
		: params.setupToken
			? "Set Your Password & Open Dashboard"
			: "Log In to Member Dashboard";

	const rendered = await renderServerEmail(
		"pujari_role_assigned",
		{
			name: params.name,
			actionUrl,
			ctaLabel,
		},
		{},
		{},
		{ language: pujariLanguage },
	);
	const htmlWithFooter = await appendRecipientFooters(params.email, rendered.html, pujariLanguage, false);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [params.email],
		subject: rendered.subject,
		text: rendered.text,
		html: htmlWithFooter,
	});

	if (error) {
		throw new Error(`Resend Pujari assignment email error: ${JSON.stringify(error)}`);
	}
}

export interface BookingCancelledEmailPayload {
	bookingRef: string;
	customerName: string;
	customerEmail: string;
	customerPhone?: string;
	serviceTitle: string;
	hallTitle?: string;
	date: string;
	timeSlot: string;
	totalNOK: number;
	feePercent: number;
	feeAmountNOK: number;
	refundAmountNOK: number;
	stripeRefundId?: string;
	isEmergency?: boolean;
	reason?: string;
	pujariEmail?: string;
	pujariName?: string;
	pujariRecipients?: Array<{ email: string; name: string }>;
}

export async function sendBookingCancelledEmails(payload: BookingCancelledEmailPayload): Promise<{
	userEmailSent: boolean;
	adminEmailSent: boolean;
	pujariEmailsSent: number;
}> {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const adminEmail = process.env.ADMIN_EMAIL || process.env.EMAIL_USER;
	let userEmailSent = false;
	let adminEmailSent = false;
	let pujariEmailsSent = 0;

	const serviceSummary = payload.hallTitle ? `${payload.serviceTitle} + ${payload.hallTitle}` : payload.serviceTitle;

	if (payload.customerEmail) {
		try {
			const cancelUserLang = await resolveRecipientLanguage({ email: payload.customerEmail });
			const isNepali = cancelUserLang === "ne";
			const renderedUser = await renderServerEmail(
				"booking_cancelled_user",
				{
					bookingRef: payload.bookingRef,
					customerName: payload.customerName,
					serviceSummary,
					date: payload.date,
					timeSlot: payload.timeSlot,
				},
				{
					refund_summary_block: `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
	<tr><td style="padding:6px 0;color:#6b7280;">${isNepali ? "तिरेको मूल रकम" : "Original Amount Paid"}</td><td style="padding:6px 0;font-weight:600;text-align:right;">${payload.totalNOK} NOK</td></tr>
	<tr><td style="padding:6px 0;color:#6b7280;">${isNepali ? `रद्द / प्रशासन शुल्क (${payload.feePercent}%)` : `Cancellation / Admin Fee (${payload.feePercent}%)`}</td><td style="padding:6px 0;font-weight:600;text-align:right;color:#b91c1c;">-${payload.feeAmountNOK} NOK</td></tr>
	<tr style="border-top:1px solid #e5e7eb;"><td style="padding:8px 0;font-weight:700;">${isNepali ? "फिर्ता हुने रकम" : "Refund Amount"}</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#059669;">${payload.refundAmountNOK} NOK</td></tr>
</table>`,
					refund_note_block: payload.stripeRefundId
						? isNepali
							? `<p style="font-size:12px;color:#4b5563;">Stripe Refund ID: <code>${escapeHtml(payload.stripeRefundId)}</code>। फिर्ता रकम सामान्यतया ५–१० कार्य दिनभित्र तपाईंको कार्डमा देखिन्छ।</p>`
							: `<p style="font-size:12px;color:#4b5563;">Stripe Refund ID: <code>${escapeHtml(payload.stripeRefundId)}</code>. Refunds typically appear on your card within 5–10 business days.</p>`
						: isNepali
							? `<p style="font-size:12px;color:#4b5563;">हाम्रो रद्द नीतिअनुसार निर्धारित समयको २४ घण्टाभित्र रद्द गरिएमा वा उपस्थित नभएमा रकम फिर्ता हुँदैन।</p>`
							: `<p style="font-size:12px;color:#4b5563;">Per our cancellation policy, no refund applies to cancellations within 24 hours of the scheduled time or no-shows.</p>`,
					reason_block: payload.reason
						? `<p style="font-size:13px;color:#4b5563;"><strong>${isNepali ? "कारण:" : "Reason provided:"}</strong> ${escapeHtml(payload.reason)}</p>`
						: "",
				},
				{},
				{ language: cancelUserLang },
			);
			const htmlWithFooter = await appendRecipientFooters(payload.customerEmail, renderedUser.html, cancelUserLang, false);

			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [payload.customerEmail],
				subject: renderedUser.subject,
				text: renderedUser.text,
				html: htmlWithFooter,
			});
			if (error) console.error("[CancelEmail] Resend user error:", error);
			else userEmailSent = true;
		} catch (err) {
			console.error("[CancelEmail] Failed sending user cancellation email:", err);
		}
	}

	if (adminEmail) {
		try {
			const renderedAdmin = await renderServerEmail("booking_cancelled_admin", {
				bookingRef: payload.bookingRef,
				customerName: payload.customerName,
				customerEmail: payload.customerEmail,
				customerPhone: payload.customerPhone || "no phone",
				serviceTitle: payload.serviceTitle,
				date: payload.date,
				timeSlot: payload.timeSlot,
				isEmergencyLabel: payload.isEmergency ? "Yes" : "No",
				reason: payload.reason || "None",
				feePercent: payload.feePercent,
				feeAmountNOK: payload.feeAmountNOK,
				refundAmountNOK: payload.refundAmountNOK,
				stripeRefundId: payload.stripeRefundId || "N/A",
			});

			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Booking" <${senderEmail}>`,
				to: [adminEmail],
				subject: renderedAdmin.subject,
				text: renderedAdmin.text,
				html: renderedAdmin.html,
			});
			if (error) console.error("[CancelEmail] Resend admin error:", error);
			else adminEmailSent = true;
		} catch (err) {
			console.error("[CancelEmail] Failed sending admin cancellation email:", err);
		}
	}

	const pujariList: Array<{ email: string; name: string }> =
		payload.pujariRecipients && payload.pujariRecipients.length > 0
			? payload.pujariRecipients
			: payload.pujariEmail
				? [{ email: payload.pujariEmail, name: payload.pujariName || "Pujari" }]
				: [];

	const seenEmails = new Set<string>();
	for (const pj of pujariList) {
		const cleanEmail = pj.email?.trim().toLowerCase();
		if (!cleanEmail || seenEmails.has(cleanEmail)) continue;
		seenEmails.add(cleanEmail);
		try {
			const pujariCancelLang = await resolveRecipientLanguage({ email: cleanEmail });
			const isNepali = pujariCancelLang === "ne";
			const renderedPujari = await renderServerEmail(
				"booking_cancelled_pujari",
				{
					pujariName: pj.name || (isNepali ? "पुजारी" : "Pujari"),
					bookingRef: payload.bookingRef,
					serviceTitle: payload.serviceTitle,
					date: payload.date,
					timeSlot: payload.timeSlot,
					customerName: payload.customerName,
				},
				{
					reason_block: payload.reason
						? `<p><strong>${isNepali ? "कारण:" : "Reason:"}</strong> ${escapeHtml(payload.reason)}</p>`
						: "",
				},
				{},
				{ language: pujariCancelLang },
			);
			const htmlWithFooter = await appendRecipientFooters(cleanEmail, renderedPujari.html, pujariCancelLang, false);

			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [cleanEmail],
				subject: renderedPujari.subject,
				text: renderedPujari.text,
				html: htmlWithFooter,
			});
			if (error) console.error("[CancelEmail] Resend pujari error:", cleanEmail, error);
			else pujariEmailsSent += 1;
		} catch (err) {
			console.error("[CancelEmail] Failed notifying Pujari of cancellation:", cleanEmail, err);
		}
	}

	return { userEmailSent, adminEmailSent, pujariEmailsSent };
}

export interface EventRegistrationEmailPayload {
	name: string;
	email: string;
	registrationId: string;
	checkInToken: string;
	eventId: string;
	eventName: string;
	eventDescription?: string;
	eventDate?: string;
	eventTime?: string;
	eventVenue?: string;
	eventMode?: EventMode;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
	registrationType: "member" | "guest";
	attendeeCount: number;
	selectedFamilyMembers?: Array<{ name?: string; relationship?: string }>;
	paymentAmount: number;
	donationAmount: number;
	paymentStatus: string;
}

export async function sendEventRegistrationConfirmationEmail(payload: EventRegistrationEmailPayload): Promise<boolean> {
	if (!payload.email) return false;
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const eventLang = await resolveRecipientLanguage({ email: payload.email });
	const isNepali = eventLang === "ne";

	const eventMode = normalizeEventMode(payload.eventMode);
	const isOnlineOnly = eventMode === "online";
	const isHybrid = eventMode === "hybrid";
	const hasOnline = isOnlineOnly || isHybrid;
	const includeQrPass = !isOnlineOnly;
	const safeMeetingLink = hasOnline ? normalizeMeetingLink(payload.onlineMeetingLink) : "";
	const resolvedPlatform = hasOnline
		? getResolvedPlatform({
				eventMode,
				onlineMeetingLink: safeMeetingLink,
				onlinePlatform: payload.onlinePlatform,
			})
		: "";
	const formatLabel = isNepali
		? isOnlineOnly
			? resolvedPlatform
				? `अनलाइन · ${resolvedPlatform}`
				: "अनलाइन"
			: isHybrid
				? resolvedPlatform
					? `हाइब्रिड (प्रत्यक्ष र अनलाइन · ${resolvedPlatform})`
					: "हाइब्रिड (प्रत्यक्ष र अनलाइन)"
				: "प्रत्यक्ष"
		: isOnlineOnly
			? resolvedPlatform
				? `Online · ${resolvedPlatform}`
				: "Online"
			: isHybrid
				? resolvedPlatform
					? `Hybrid (In-Person & Online · ${resolvedPlatform})`
					: "Hybrid (In-Person & Online)"
				: "In-Person";

	const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const eventUrl = `${baseUrl}/${eventLang}/events/${payload.eventId}`;

	const qrBuffer = includeQrPass
		? await QRCode.toBuffer(
				buildEventPassQrPayload({
					registrationId: payload.registrationId,
					eventId: payload.eventId,
					checkInToken: payload.checkInToken,
				}),
				{
					type: "png",
					width: 280,
					margin: 2,
					color: { dark: "#1c1917", light: "#ffffff" },
				},
			)
		: null;

	const icsContent = payload.eventDate
		? buildEventIcs({
				id: payload.eventId,
				title: payload.eventName,
				description: payload.eventDescription,
				date: payload.eventDate,
				time: payload.eventTime,
				eventMode,
				venue: payload.eventVenue,
				onlineMeetingLink: safeMeetingLink || undefined,
				onlinePlatform: resolvedPlatform || undefined,
				eventUrl,
				registrationId: payload.registrationId,
			})
		: null;

	const formattedDate = payload.eventDate
		? new Date(payload.eventDate).toLocaleDateString(isNepali ? "ne-NP" : "en-GB", {
				year: "numeric",
				month: "short",
				day: "numeric",
			})
		: isNepali
			? "पछि जानकारी दिइने"
			: "TBA";

	const totalAmount = (payload.paymentAmount || 0) + (payload.donationAmount || 0);
	const familyNames = (payload.selectedFamilyMembers || [])
		.map((fm) => (fm.relationship ? `${fm.name} (${fm.relationship})` : fm.name))
		.filter(Boolean) as string[];

	const familyHtml =
		familyNames.length > 0
			? `<tr><td style="padding:8px 0;color:#57534e;vertical-align:top;">${isNepali ? "परिवारका सदस्यहरू" : "Family Members"}</td><td style="padding:8px 0;font-weight:600;text-align:right;color:#1c1917;">${familyNames.map((n) => escapeHtml(n)).join("<br/>")}</td></tr>`
			: "";

	const introCopy = isNepali
		? isOnlineOnly
			? `${payload.eventName} मा दर्ता गर्नुभएकोमा धन्यवाद। यो अनलाइन कार्यक्रम हो—सुरु हुने समयमा तलको बैठक लिंक प्रयोग गरी जोडिनुहोस्।`
			: isHybrid
				? `${payload.eventName} मा दर्ता गर्नुभएकोमा धन्यवाद। तपाईं तलको QR पास देखाई प्रत्यक्ष सहभागी हुन वा बैठक लिंक प्रयोग गरी अनलाइन जोडिन सक्नुहुन्छ।`
				: `${payload.eventName} मा दर्ता गर्नुभएकोमा धन्यवाद। छिटो चेक-इनको लागि कृपया मन्दिर प्रवेशद्वारमा तलको QR पास देखाउनुहोस्।`
		: isOnlineOnly
			? `Thank you for registering for ${payload.eventName}. This is an online event—use the meeting link below when it is time to join.`
			: isHybrid
				? `Thank you for registering for ${payload.eventName}. You can attend in person using the QR pass below, or join online using the meeting link.`
				: `Thank you for registering for ${payload.eventName}. Please present the QR pass below at the temple entrance for quick check-in.`;

	const subjectPrefix = isNepali
		? isOnlineOnly
			? "अनलाइन कार्यक्रम लिंक र पुष्टि"
			: isHybrid
				? "कार्यक्रम पास, अनलाइन लिंक र पुष्टि"
				: "कार्यक्रम पास र पुष्टि"
		: isOnlineOnly
			? "Online Event Link & Confirmation"
			: isHybrid
				? "Event Pass, Online Link & Confirmation"
				: "Event Pass & Confirmation";

	const onlineBlockHtml = safeMeetingLink
		? `<div style="text-align:center;margin:22px 0;padding:18px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
				<p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:0.04em;">${isNepali ? (isHybrid ? "अनलाइन सहभागी हुनुहोस्" : "अनलाइन बैठकमा जोडिनुहोस्") : isHybrid ? "Attend Online" : "Join Online Meeting"}${resolvedPlatform ? ` · ${escapeHtml(resolvedPlatform)}` : ""}</p>
				<p style="margin:0 0 14px;font-size:13px;color:#57534e;">${isNepali ? "निर्धारित मिति र समयमा जोडिन यो लिंक सुरक्षित राख्नुहोस्।" : "Save this link to join at the scheduled date and time."}</p>
				<a href="${escapeHtml(safeMeetingLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#CC0000;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;">${isNepali ? "अनलाइन बैठकमा जोडिनुहोस्" : "Join Online Meeting"}</a>
				<p style="margin:12px 0 0;font-size:12px;color:#78716c;word-break:break-all;">${isNepali ? "वा खोल्नुहोस्:" : "Or open:"} <a href="${escapeHtml(safeMeetingLink)}" style="color:#CC0000;">${escapeHtml(safeMeetingLink)}</a></p>
			</div>`
		: "";

	const qrBlockHtml = includeQrPass
		? `<div style="text-align:center;margin:22px 0;padding:18px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;">
				<p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#1c1917;text-transform:uppercase;letter-spacing:0.04em;">${isNepali ? (isHybrid ? "प्रत्यक्ष चेक-इन QR पास" : "चेक-इन QR पास") : isHybrid ? "In-Person Check-In QR Pass" : "Check-In QR Pass"}</p>
				<img src="cid:event-pass-qr" alt="Event Check-In QR Pass" width="220" height="220" style="display:block;margin:0 auto;border-radius:6px;background:#ffffff;padding:6px;border:1px solid #e7e5e4;" />
				<p style="margin:10px 0 0;font-size:12px;color:#57534e;font-family:monospace;">${isNepali ? "दर्ता आईडी:" : "Registration ID:"} ${escapeHtml(payload.registrationId)}</p>
			</div>`
		: `<div style="text-align:center;margin:18px 0;padding:12px 16px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;">
				<p style="margin:0;font-size:13px;color:#57534e;font-family:monospace;">${isNepali ? "दर्ता आईडी:" : "Registration ID:"} <strong style="color:#1c1917;">${escapeHtml(payload.registrationId)}</strong></p>
			</div>`;

	const detailsTableHtml = `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "कार्यक्रम" : "Event"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(payload.eventName)}</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "स्वरूप" : "Format"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(formatLabel)}</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "मिति र समय" : "Date &amp; Time"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(formattedDate)}${payload.eventTime ? ` · ${escapeHtml(payload.eventTime)}` : ""}</td></tr>
	${!isOnlineOnly && payload.eventVenue ? `<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "स्थान" : "Venue"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(payload.eventVenue)}</td></tr>` : ""}
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "दर्ता प्रकार" : "Registration Type"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;text-transform:capitalize;">${escapeHtml(payload.registrationType)}</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">${isNepali ? "सहभागी संख्या" : "Attendees"}</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${payload.attendeeCount}</td></tr>
	${familyHtml}
	<tr><td style="padding:8px 0;color:#57534e;">${isNepali ? "जम्मा रकम" : "Total Amount"}</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#CC0000;">${totalAmount} NOK (${escapeHtml(payload.paymentStatus)})</td></tr>
</table>`;

	const footerNote = isNepali
		? isOnlineOnly
			? `अनलाइन जोडिनको लागि यो इमेल सुरक्षित राख्नुहोस्।${icsContent ? " क्यालेन्डरमा थप्नको लागि क्यालेन्डर निमन्त्रणा (.ics) संलग्न गरिएको छ।" : ""}`
			: isHybrid
				? `यो इमेल सुरक्षित राख्नुहोस्—प्रत्यक्ष उपस्थित हुँदा QR कोड वा अनलाइन जोडिन माथिको लिंक प्रयोग गर्नुहोस्।${icsContent ? " क्यालेन्डर निमन्त्रणा (.ics) संलग्न गरिएको छ।" : ""}`
				: `कार्यक्रम स्थलमा आउँदा यो इमेल सुरक्षित राख्नुहोस्। तपाईंको QR कोड PNG छविको रूपमा पनि संलग्न गरिएको छ।${icsContent ? " क्यालेन्डर निमन्त्रणा (.ics) संलग्न गरिएको छ।" : ""}`
		: isOnlineOnly
			? `Keep this email handy when joining online.${icsContent ? " A calendar invite (.ics) is attached so you can add this event to your calendar." : ""}`
			: isHybrid
				? `Keep this email handy—use the QR code if attending in person, or the link above to join online.${icsContent ? " A calendar invite (.ics) is attached." : ""}`
				: `Keep this email handy when arriving at the venue. Your QR code is also attached as a PNG image.${icsContent ? " A calendar invite (.ics) is attached." : ""}`;

	const rendered = await renderServerEmail(
		"event_registration_confirmation",
		{
			name: payload.name,
			eventName: payload.eventName,
			registrationId: payload.registrationId,
			subjectPrefix,
			introCopy,
			footerNote,
		},
		{
			online_meeting_block: onlineBlockHtml,
			qr_pass_block: qrBlockHtml,
			event_details_table: detailsTableHtml,
		},
		{
			online_meeting_block: safeMeetingLink
				? `${isNepali ? "अनलाइन बैठकमा जोडिनुहोस्" : "Join Online Meeting"}: ${safeMeetingLink}`
				: "",
			qr_pass_block: `${isNepali ? "दर्ता आईडी" : "Registration ID"}: ${payload.registrationId}`,
		},
		{ language: eventLang },
	);
	const htmlWithFooter = await appendRecipientFooters(payload.email, rendered.html, eventLang, false);

	const attachments: Array<{
		filename: string;
		content: Buffer;
		contentType: string;
		contentId?: string;
	}> = [];

	if (qrBuffer) {
		attachments.push({
			filename: `event-pass-${payload.registrationId}.png`,
			content: qrBuffer,
			contentType: "image/png",
			contentId: "event-pass-qr",
		});
	}

	if (icsContent) {
		attachments.push({
			filename: `event-${payload.registrationId}.ics`,
			content: Buffer.from(icsContent, "utf-8"),
			contentType: "text/calendar; charset=utf-8",
		});
	}

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
			to: [payload.email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
			attachments,
		});

		if (error) {
			console.error("[EventRegistrationEmail] Resend error:", error);
			return false;
		}
		return true;
	} catch (err) {
		console.error("[EventRegistrationEmail] Failed sending confirmation email:", err);
		return false;
	}
}

export async function sendElectionOtpEmail({
	email,
	memberName,
	electionTitle,
	code,
	purpose,
}: {
	email: string;
	memberName: string;
	electionTitle: string;
	code: string;
	purpose: "vote" | "nominate";
}): Promise<boolean> {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const otpLang = await resolveRecipientLanguage({ email });
	const isNepali = otpLang === "ne";
	const actionLabel = isNepali
		? purpose === "nominate"
			? "उम्मेदवारी स्व-मनोनयन"
			: "गोप्य मतदान"
		: purpose === "nominate"
			? "Candidate Self-Nomination"
			: "Secret Ballot Voting";
	const rendered = await renderServerEmail(
		"election_otp",
		{
			memberName,
			electionTitle,
			actionLabel,
			code,
		},
		{},
		{},
		{ language: otpLang },
	);
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, otpLang, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});
		if (error) {
			console.error("[ElectionOtpEmail] Resend error:", error);
			return false;
		}
		return true;
	} catch (err) {
		console.error("[ElectionOtpEmail] Failed sending OTP email:", err);
		return false;
	}
}

export async function sendElectionPhaseNotificationEmail({
	email,
	memberName,
	electionTitle,
	tenureLabel,
	phase,
	voteUrl,
	portalUrl,
	deadlineText,
}: {
	email: string;
	memberName: string;
	electionTitle: string;
	tenureLabel: string;
	phase: "nomination" | "voting" | "results_published";
	voteUrl: string;
	portalUrl: string;
	deadlineText?: string;
}): Promise<boolean> {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const templateKey =
		phase === "nomination"
			? "election_phase_nomination"
			: phase === "voting"
				? "election_phase_voting"
				: "election_phase_results_published";

	const phaseLang = await resolveRecipientLanguage({ email });
	const isNepali = phaseLang === "ne";
	const localizedVoteUrl = isNepali ? voteUrl.replace(/\/en(\/|$)/, "/ne$1") : voteUrl;
	const localizedPortalUrl = isNepali ? portalUrl.replace(/\/en(\/|$)/, "/ne$1") : portalUrl;
	const scheduleLabel = isNepali ? "समयतालिका:" : "Schedule:";

	const rendered = await renderServerEmail(
		templateKey,
		{
			memberName,
			electionTitle,
			tenureLabel,
			voteUrl: localizedVoteUrl,
			portalUrl: localizedPortalUrl,
		},
		{
			deadline_block: deadlineText
				? `<p style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#78350f;"><strong>${scheduleLabel}</strong> ${escapeHtml(deadlineText)}</p>`
				: "",
		},
		{
			deadline_block: deadlineText ? `${scheduleLabel} ${deadlineText}` : "",
		},
		{ language: phaseLang },
	);
	const htmlWithFooter = await appendRecipientFooters(email, rendered.html, phaseLang, false);

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
			to: [email],
			subject: rendered.subject,
			text: rendered.text,
			html: htmlWithFooter,
		});
		if (error) {
			console.error("[ElectionNotificationEmail] Resend error:", error);
			return false;
		}
		return true;
	} catch (err) {
		console.error("[ElectionNotificationEmail] Failed sending notification:", err);
		return false;
	}
}
