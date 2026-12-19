import { Resend } from "resend";
import QRCode from "qrcode";
import { addEmailFooter } from "./emailUtils";
import { buildGeneralMemberWelcomeEmailContent } from "./membership/welcomeEmailContent";
import { buildEventPassQrPayload } from "./eventPass";
import { buildEventIcs } from "./calendar";
import { EventMode, getResolvedPlatform, normalizeEventMode, normalizeMeetingLink } from "./eventFormat";

// Create Resend client
const resend = new Resend(process.env.RESEND_API_KEY);

// Contact form email sender
type sendContactEmail = {
	name: string;
	email: string;
	message: string;
};
export async function sendContactEmail({ name, email, message }: sendContactEmail) {
	const mailOptions = {
		from: `"Contact Form" <${process.env.EMAIL_USER}>`,
		to: process.env.EMAIL_USER,
		subject: `New Contact Form Submission from ${name}`,
		text: `Name: ${name}\nEmail: ${email}\nMessage:\n${message}`,
		html: `
			<h2>New Contact Form Submission</h2>
			<p><strong>Name:</strong> ${name}</p>
			<p><strong>Email:</strong> ${email}</p>
			<p><strong>Message:</strong></p>
			<div style="background:#f9f9f9;padding:16px;border-radius:8px;border:1px solid #eee;">${message.replace(/\n/g, "<br/>")}</div>
		`,
	};
	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		const { error } = await resend.emails.send({
			from: `"Contact Form" <${process.env.EMAIL_USER!}>`,
			to: [process.env.EMAIL_USER!],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
		});

		if (error) {
			console.error("Error sending contact form email:", error);
			throw new Error("Failed to send contact form email");
		}

		console.log("Contact form email sent");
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
	familyMembers?: string[]; // Array of family member names
};
export async function sendGeneralMemberWelcomeEmail({ name, email, membershipId, familyMembers }: sendGeneralMemberWelcomeEmail) {
	return sendGeneralMemberWelcomeEmailNepali({ name, email, membershipId, familyMembers });
}

// Children Member welcome email (under 15)
type sendChildrenMemberWelcomeEmail = {
	name: string;
	email: string;
	membershipId: string;
};

export async function sendChildrenMemberWelcomeEmail({ name, email, membershipId }: sendChildrenMemberWelcomeEmail) {
	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "Welcome to Pashupatinath Norway Temple - Children Membership Registered",
		text: `Hello ${name},\n\nWelcome to Pashupatinath Norway Temple! Your Children Membership (under 15) has been registered and approved.\n\nYour Membership ID: ${membershipId}\nPlease keep this ID for your records.\n\nWhen you turn 15 years old, your membership will automatically be promoted and we will notify you with instructions to set up your own email and password for the member portal.\n\nBest regards,\nPashupatinath Norway Temple Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #ec4899 0%, #f97316 100%); color: #ffffff; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Welcome to Pashupatinath Norway Temple!</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">Children Membership Registered</p>
					</div>
					<div class="content">
						<p>Hello <strong>${name}</strong>,</p>
						<p>Welcome to Pashupatinath Norway Temple! Your <strong>Children Membership</strong> (for members under 15) has been registered and approved.</p>
						<div style="background: #fdf2f8; border-left: 4px solid #ec4899; padding: 20px; margin: 20px 0; border-radius: 5px;">
							<h3 style="margin: 0 0 10px 0; color: #be185d;">Your Membership ID</h3>
							<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace;">${membershipId}</p>
						</div>
						<p>When you turn <strong>15 years old</strong>, the system will automatically promote your membership and send an email with instructions to set up your own personal email and password for your member portal.</p>
						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please do not reply to this message.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
	mailOptions.html = htmlContentWithFooter;

	const { error } = await resend.emails.send({
		from: mailOptions.from,
		to: [email],
		subject: mailOptions.subject,
		text: mailOptions.text,
		html: mailOptions.html,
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
};

export async function sendAge15PromotionEmail({ name, email, membershipId, promotedTo, setupToken, requiresEmailSetup = false }: sendAge15PromotionEmail) {
	const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
	const setupUrl = setupToken ? `${baseUrl}/en/set-password?token=${setupToken}` : "";
	const isActive = promotedTo === "Active" && Boolean(setupUrl);

	const subject = isActive ? "Congratulations on Turning 15! Your Membership is Now Active - Pashupatinath Norway Temple" : "Congratulations on Turning 15! Membership Promoted to General Member - Pashupatinath Norway Temple";

	const emailPromptText = requiresEmailSetup ? "Because your account currently shares a family email address, you will be asked to enter your own personal email address and create a password." : "Please set your password (and verify your personal email if needed) to access your member portal.";

	const text = isActive
		? `Hello ${name},\n\nCongratulations on turning 15! Your Children Membership (ID: ${membershipId}) with Pashupatinath Norway Temple has been automatically promoted to Active Member.\n\n${emailPromptText}\n\nSet up your account here:\n${setupUrl}\n\nThis link is valid for 7 days.\n\nBest regards,\nPashupatinath Norway Temple Team`
		: `Hello ${name},\n\nCongratulations on turning 15! Your Children Membership (ID: ${membershipId}) with Pashupatinath Norway Temple has been automatically promoted to General Member.\n\nYour membership is now queued for verification and admin approval to become an Active Member. Once approved, we will send you a link to set up your own personal email and password for the member portal.\n\nIf you would like to update your email address from a parent's email to your own email, please contact us at post@nepalihindu.no.\n\nBest regards,\nPashupatinath Norway Temple Team`;

	const html = `
		<!DOCTYPE html>
		<html>
		<head>
			<style>
				body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
				.container { max-width: 600px; margin: 0 auto; padding: 20px; }
				.header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #ffffff; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
				.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
				.button { display: inline-block; background: #059669; color: #ffffff !important; padding: 12px 28px; text-decoration: none; border-radius: 6px; margin: 20px 0; font-weight: bold; }
				.box { background: #f0fdf4; border-left: 4px solid #10b981; padding: 16px; margin: 20px 0; border-radius: 5px; }
				.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
			</style>
		</head>
		<body>
			<div class="container">
				<div class="header">
					<h1>🎉 Congratulations on Turning 15!</h1>
					<p style="margin: 10px 0 0 0; font-size: 18px;">Your Membership Has Been Promoted</p>
				</div>
				<div class="content">
					<p>Hello <strong>${name}</strong>,</p>
					<p>Happy 15th birthday! Your Children Membership (ID: <code>${membershipId}</code>) with Pashupatinath Norway Temple has been automatically promoted to <strong>${promotedTo} Member</strong>.</p>
					${
						isActive
							? `
						<div class="box">
							<p style="margin: 0;"><strong>Next Step: Set Up Your Email & Password</strong></p>
							<p style="margin: 8px 0 0 0;">${emailPromptText}</p>
						</div>
						<center>
							<a href="${setupUrl}" class="button">Set Up Email & Password</a>
						</center>
						<p style="background: #f9fafb; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">${setupUrl}</p>
						<p><strong>Note:</strong> This link is valid for 7 days.</p>
					`
							: `
						<div class="box">
							<p style="margin: 0;"><strong>What Happens Next?</strong></p>
							<p style="margin: 8px 0 0 0;">Your membership is now in review/verification to become an <strong>Active Member</strong>. Once approved, you will receive an email inviting you to set up your own email and password for the member portal.</p>
						</div>
						<p>If your profile currently uses a parent or guardian's email address and you would like to update it to your own email, please contact us at <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a>.</p>
					`
					}
					<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
				</div>
				<div class="footer">
					<p>This is an automated email. Please do not reply to this message.</p>
				</div>
			</div>
		</body>
		</html>
	`;

	const htmlWithFooter = await addEmailFooter(email, html);

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: [email],
		subject,
		text,
		html: htmlWithFooter,
	});

	if (error) {
		console.error("Error sending age-15 promotion email:", error);
		throw new Error("Failed to send age-15 promotion email");
	}
}

// Bilingual (Devanagari Nepali + English) General Member welcome email (sent immediately on form submission)
type sendGeneralMemberWelcomeEmailNepali = {
	name: string;
	email: string;
	membershipId: string;
	familyMembers?: string[]; // Array of family member names
};
export async function sendGeneralMemberWelcomeEmailNepali({ name, email, membershipId, familyMembers }: sendGeneralMemberWelcomeEmailNepali) {
	const { subject, text, html } = buildGeneralMemberWelcomeEmailContent({
		name,
		membershipId,
		familyMembers,
	});

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, html);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject,
			text,
			html: htmlContentWithFooter,
		});

		if (error) {
			console.error("Error sending General Member welcome email:", error);
			throw new Error("Failed to send General Member welcome email");
		}

		console.log("Bilingual General Member welcome email sent to:", email);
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
	familyMembers?: string[]; // Array of family member names
};
export async function sendActiveMemberApprovalEmailEnglish({ name, email, setupToken, familyMembers }: sendActiveMemberApprovalEmailEnglish) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/en/set-password?token=${setupToken}`;

	const familyMembersText = familyMembers && familyMembers.length > 0 ? `\n\nFamily Members Registered: ${familyMembers.join(", ")}` : "";

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "Congratulations! You are now an Active Member - Pashupatinath Norway Temple",
		text: `Hello ${name},\n\nCongratulations! Your membership has been approved and you are now an <strong>Active Member</strong> of Pashupatinath Norway Temple!${familyMembersText}\n\nYour application has been reviewed and approved by our admin team. You now have full access to all member benefits and can participate actively in our temple activities.\n\nPlease set your password by clicking the link below to access your member dashboard:\n${setupUrl}\n\nThis link is valid for 24 hours.\n\nAs an Active Member, you can:\n• Access your member dashboard\n• Update your profile information\n• Participate in temple events and cultural programs\n• Contribute to our temple construction mission\n• Connect with fellow Nepalese community members\n• Help preserve our cultural and religious heritage\n• Vote in community decisions\n• Access exclusive member resources\n\nWe are thrilled to have you as an Active Member of our sacred mission to build the first Nepali Hindu temple in Norway.\n\nBest regards,\nPashupatinath Temple Norway Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #CC0000 0%, #E32636 100%); color: #ffffff; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.button { display: inline-block; background: #CC0000; color: #ffffff !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.approval-box { background: #ffffff; border-left: 4px solid #CC0000; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.benefits-list { background: #ffffff; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.benefit-item { display: flex; align-items: center; margin: 15px 0; }
					.benefit-icon { width: 40px; height: 40px; background: #CC0000; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #ffffff; margin-right: 15px; flex-shrink: 0; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>🎉 Congratulations!</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">You are now an Active Member!</p>
					</div>
					<div class="content">
						<p>Hello <strong>${name}</strong>,</p>
						<p>Congratulations! Your membership has been approved and you are now an <strong style="color: #CC0000;">Active Member</strong> of Pashupatinath Norway Temple!</p>
						
						${
							familyMembers && familyMembers.length > 0
								? `
						<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 20px; margin: 20px 0; border-radius: 5px;">
							<h3 style="margin: 0 0 10px 0; color: #CC0000; font-weight: bold;">Family Members Registered</h3>
							<p style="margin: 0; font-weight: bold;">${familyMembers.join(", ")}</p>
						</div>
						`
								: ""
						}
						
					
						
						<p>To access your member dashboard and start enjoying your Active Member benefits, please set your password:</p>
						<center>
							<a href="${setupUrl}" class="button">Set Your Password</a>
						</center>
						<p>Or copy and paste this link in your browser:</p>
						<p style="background: white; padding: 10px; border-radius: 5px; word-break: break-all;">${setupUrl}</p>
						<p><strong>Note:</strong> This link is valid for 24 hours. If it expires, please contact our support team.</p>
						
						<div class="benefits-list">
							<h4 style="margin: 0 0 20px 0;">🌟 Active Member Benefits:</h4>
							<ul style="margin: 0; padding-left: 20px; color: #333;">
								<li style="margin: 10px 0;">
									<strong>Member Dashboard</strong><br>
									<span style="color: #666;">Access your personal member dashboard</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>Events & Programs</strong><br>
									<span style="color: #666;">Participate in temple events and cultural programs</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>Temple Construction</strong><br>
									<span style="color: #666;">Contribute to our temple construction mission</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>Community Connection</strong><br>
									<span style="color: #666;">Connect with fellow Nepalese community members</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>Voting Rights</strong><br>
									<span style="color: #666;">Vote in community decisions</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>Exclusive Resources</strong><br>
									<span style="color: #666;">Access exclusive member resources</span>
								</li>
							</ul>
						</div>
						
						<p>We are thrilled to have you as an Active Member of our sacred mission to build the first Nepali Hindu temple in Norway and unite our community.</p>
						
						<p>If you have any questions, feel free to reach out to us.</p>
						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please do not reply to this message.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	familyMembers?: string[]; // Array of family member names
};

export async function sendActiveMemberApprovalEmail({ name, email, setupToken, familyMembers }: sendActiveMemberApprovalEmail) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/ne/set-password?token=${setupToken}`;

	const familyMembersText = familyMembers && familyMembers.length > 0 ? `\n\nपरिवारका सदस्यहरू दर्ता: ${familyMembers.join(", ")}` : "";

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "बधाई छ! तपाईं अब सक्रिय सदस्य हुनुहुन्छ - पशुपतिनाथ नर्वे मन्दिर",
		text: `नमस्ते ${name},\n\nबधाई छ! तपाईंको सदस्यता स्वीकृत भएको छ र तपाईं अब पशुपतिनाथ नर्वे मन्दिरको <strong>सक्रिय सदस्य</strong> हुनुहुन्छ!${familyMembersText}\n\nतपाईंको आवेदन हाम्रो प्रशासन टोलीले समीक्षा गरी स्वीकृत गरेको छ। अब तपाईंसँग सबै सदस्य सुविधाहरू पूर्ण पहुँच छ र तपाईं हाम्रो मन्दिर गतिविधिहरूमा सक्रिय रूपमा सहभागी हुन सक्नुहुन्छ।\n\nकृपया तल दिइएको लिंकमा क्लिक गरेर आफ्नो पासवर्ड सेट गर्नुहोस् र आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्:\n${setupUrl}\n\nयो लिंक १ वर्षको लागि मान्य छ।\n\nसक्रिय सदस्यको रूपमा, तपाईंले गर्न सक्नुहुन्छ:\n• आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्\n• आफ्नो प्रोफाइल जानकारी अपडेट गर्नुहोस्\n• मन्दिर कार्यक्रमहरू र सांस्कृतिक कार्यक्रमहरूमा सहभागी हुनुहोस्\n• हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्\n• अन्य नेपाली समुदायका सदस्यहरूसँग जोडिनुहोस्\n• हाम्रो सांस्कृतिक र धार्मिक विरासतलाई सुरक्षित राख्न मद्दत गर्नुहोस्\n• समुदाय निर्णयहरूमा मतदान गर्नुहोस्\n• विशेष सदस्य स्रोतहरू पहुँच गर्नुहोस्\n\nहामी नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने पवित्र मिशनको सक्रिय सदस्यको रूपमा तपाईंलाई पाएर धेरै खुशी छौं।\n\nशुभकामना,\nपशुपतिनाथ नर्वे मन्दिर टोली`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<meta charset="UTF-8">
				<style>
					body { font-family: 'Arial', sans-serif; line-height: 1.6; color: #333; direction: ltr; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #CC0000 0%, #E32636 100%); color: #ffffff; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.button { display: inline-block; background: #CC0000; color: #ffffff !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.approval-box { background: #ffffff; border-left: 4px solid #CC0000; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.benefits-list { background: #ffffff; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.benefit-item { display: flex; align-items: center; margin: 15px 0; }
					.benefit-icon { width: 40px; height: 40px; background: #CC0000; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #ffffff; margin-right: 15px; flex-shrink: 0; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>🎉 बधाई छ!</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">तपाईं अब सक्रिय सदस्य हुनुहुन्छ!</p>
					</div>
					<div class="content">
						<p>नमस्ते <strong>${name}</strong>,</p>
						<p>बधाई छ! तपाईंको सदस्यता स्वीकृत भएको छ र तपाईं अब पशुपतिनाथ नर्वे मन्दिरको <strong style="color: #CC0000;">सक्रिय सदस्य</strong> हुनुहुन्छ!</p>
						
						${
							familyMembers && familyMembers.length > 0
								? `
						<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 20px; margin: 20px 0; border-radius: 5px;">
							<h3 style="margin: 0 0 10px 0; color: #CC0000; font-weight: bold;">परिवारका सदस्यहरू दर्ता</h3>
							<p style="margin: 0; font-weight: bold;">${familyMembers.join(", ")}</p>
						</div>
						`
								: ""
						}
						
						<p>आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्न र सक्रिय सदस्य सुविधाहरू आनन्द लिन आफ्नो पासवर्ड सेट गर्नुहोस्:</p>
						<center>
							<a href="${setupUrl}" class="button">आफ्नो पासवर्ड सेट गर्नुहोस्</a>
						</center>
						<p>वा यो लिंक आफ्नो ब्राउजरमा कपी गर्नुहोस्:</p>
						<p style="background: white; padding: 10px; border-radius: 5px; word-break: break-all;">${setupUrl}</p>
						<p><strong>नोट:</strong> यो लिंक २४ घण्टाको लागि मान्य छ। यो समय सकिएमा, कृपया हाम्रो समर्थन टोलीलाई सम्पर्क गर्नुहोस्।</p>
						
						<div class="benefits-list">
							<h4 style="margin: 0 0 20px 0;">🌟 सक्रिय सदस्य सुविधाहरू:</h4>
							<ul style="margin: 0; padding-left: 20px; color: #333;">
								<li style="margin: 10px 0;">
									<strong>सदस्य ड्यासबोर्ड</strong><br>
									<span style="color: #666;">आफ्नो व्यक्तिगत सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>कार्यक्रमहरू र कार्यक्रमहरू</strong><br>
									<span style="color: #666;">मन्दिर कार्यक्रमहरू र सांस्कृतिक कार्यक्रमहरूमा सहभागी हुनुहोस्</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>मन्दिर निर्माण</strong><br>
									<span style="color: #666;">हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>समुदाय जडान</strong><br>
									<span style="color: #666;">अन्य नेपाली समुदायका सदस्यहरूसँग जोडिनुहोस्</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>मतदान अधिकार</strong><br>
									<span style="color: #666;">समुदाय निर्णयहरूमा मतदान गर्नुहोस्</span>
								</li>
								<li style="margin: 10px 0;">
									<strong>विशेष स्रोतहरू</strong><br>
									<span style="color: #666;">विशेष सदस्य स्रोतहरू पहुँच गर्नुहोस्</span>
								</li>
							</ul>
						</div>
						
						<p>हामी नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने पवित्र मिशनको सक्रिय सदस्यको रूपमा तपाईंलाई पाएर धेरै खुशी छौं।</p>
						
						<p>यदि तपाईंसँग कुनै प्रश्नहरू छन् भने, कृपया हामीलाई सम्पर्क गर्नुहोस्।</p>
						<p>शुभकामना,<br><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>
					</div>
					<div class="footer">
						<p>यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	membershipId?: string; // Optional - for members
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
	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER}>`,
		to: email,
		subject: "Membership Status Verification Code",
		text: `Hello ${name},\n\nYou requested to check your membership status with Pashupatinath Norway Temple.\n\nYour verification code is: ${verificationCode}\n\nThis code will expire in 2 minutes. Please enter it on the verification page to proceed with your membership status lookup.\n\nIf you did not request this, please ignore this email.\n\nBest regards,\nPashupatinath Norway Temple Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #ffc445 0%, #FF7722 100%); color: #000000; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.code-box { background: #f8f9fa; border: 2px solid #ffc445; padding: 20px; margin: 20px 0; border-radius: 8px; text-align: center; }
					.code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #FF7722; font-family: monospace; }
					.timer { color: #666; font-size: 14px; margin-top: 10px; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Membership Status Verification</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">Pashupatinath Norway Temple</p>
					</div>
					<div class="content">
						<p>Hello <strong>${name}</strong>,</p>
						<p>You requested to check your membership status with Pashupatinath Norway Temple.</p>
						
						<div class="code-box">
							<p style="margin: 0 0 10px 0; font-weight: bold; color: #333;">Your Verification Code:</p>
							<div class="code">${verificationCode}</div>
							<p class="timer">⏰ This code will expire in 2 minutes</p>
						</div>
						
						<p>Please enter this code on the verification page to proceed with your membership status lookup.</p>
						
						<div style="background: #fff3cd; border-left: 4px solid #ffc445; padding: 15px; margin: 20px 0; border-radius: 5px;">
							<p style="margin: 0; color: #856404;"><strong>Security Notice:</strong> Never share this code with anyone. Our team will never ask for your verification code.</p>
						</div>
						
						<p>If you did not request this, please ignore this email.</p>
						
						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please do not reply to this message.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	const formattedDate = new Date(date).toLocaleDateString("en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
	});

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
		to: email,
		subject: "Thank You for Your Donation! - Pashupatinath Norway Temple",
		text: `Dear ${name},\n\nThank you for your generous donation of ${amount} ${currency} to Pashupatinath Norway Temple! Your contribution helps us continue our sacred mission to build the first Nepali Hindu temple in Norway and serve our community.\n\nYour donation details:\n• Amount: ${amount} ${currency}\n• Date: ${formattedDate}\n• Transaction ID: ${transactionId}\n${message ? `• Message: ${message}` : ""}${membershipId ? `\n• Membership ID: ${membershipId}` : ""}\n\nYour generosity makes a real difference in the lives of many. We are deeply grateful for your support and trust in our mission.\n\nWhat happens next:\n• You will receive a separate email with your tax receipt if applicable\n• Your contribution will be used to support temple construction and community programs\n• You may receive updates about our progress and upcoming events\n\nIf you have any questions about your donation or need additional information, please don't hesitate to contact our admin team.\n\nWith heartfelt gratitude,\nPashupatinath Temple Norway Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.donation-details { background: #f9fafb; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.detail-item { margin: 10px 0; }
					.detail-label { font-weight: bold; color: #374151; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>🙏 Thank You for Your Donation!</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">Your generosity supports our temple mission</p>
					</div>
					<div class="content">
						<p>Dear <strong>${name}</strong>,</p>
						<p>Thank you for your generous donation of <strong>${amount} ${currency}</strong> to Pashupatinath Norway Temple! Your contribution helps us continue our sacred mission to build the first Nepali Hindu temple in Norway and serve our community.</p>
						
						<div class="donation-details">
							<h4 style="margin: 0 0 15px 0; color: #10b981;">📋 Donation Details</h4>
							<div class="detail-item">
								<span class="detail-label">Amount:</span>
								<span>${amount} ${currency}</span>
							</div>
							<div class="detail-item">
								<span class="detail-label">Date:</span>
								<span>${formattedDate}</span>
							</div>
							<div class="detail-item">
								<span class="detail-label">Transaction ID:</span>
								<span>${transactionId}</span>
							</div>
							${
								message
									? `
							<div class="detail-item">
								<span class="detail-label">Message:</span>
								<span>${message}</span>
							</div>
							`
									: ""
							}
							${
								membershipId
									? `
							<div class="detail-item">
								<span class="detail-label">Membership ID:</span>
								<span>${membershipId}</span>
							</div>
							`
									: ""
							}
						</div>
						
						<p>Your generosity makes a real difference in the lives of many. We are deeply grateful for your support and trust in our mission.</p>
						
						<p><strong>What happens next:</strong></p>
						<ul style="margin: 20px 0; padding-left: 20px;">
							<li>You will receive a separate email with your tax receipt if applicable</li>
							<li>Your contribution will be used to support temple construction and community programs</li>
							<li>You may receive updates about our progress and upcoming events</li>
						</ul>
						
						<p>If you have any questions about your donation or need additional information, please don't hesitate to contact our admin team.</p>
						
						<p>With heartfelt gratitude,<br><strong>Pashupatinath Temple Norway Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated receipt. Please keep it for your records.</p>
						<p style="color: #999; margin-top: 10px;">Questions? Contact us at ${process.env.EMAIL_USER}</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	const validDonorEmail =
		payload.donorEmail &&
		payload.donorEmail !== "anonymous@rspnorway.org" &&
		payload.donorEmail !== "anonymous@nepalihindu.no"
			? payload.donorEmail
			: undefined;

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

	const textLines = [
		"New successful donation received at Pashupatinath Norway Temple.",
		"",
		...detailRows.map(([label, value]) => `${label}: ${value}`),
	];

	const htmlRows = detailRows
		.map(
			([label, value]) =>
				`<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;width:160px;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escapeHtml(value)}</td></tr>`,
		)
		.join("");

	const html = `
		<!DOCTYPE html>
		<html>
		<head><meta charset="utf-8" /></head>
		<body style="font-family:Arial,sans-serif;color:#1f2937;background:#f9fafb;padding:20px;">
			<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">
				<div style="background:#059669;color:#ffffff;padding:20px 24px;">
					<h2 style="margin:0;font-size:18px;">New Donation Received (${escapeHtml(String(payload.amount))} ${escapeHtml(currency)})</h2>
					<p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Pashupatinath Norway Temple — Accounting Copy</p>
				</div>
				<div style="padding:20px 24px;">
					<table style="width:100%;border-collapse:collapse;font-size:14px;">
						${htmlRows}
					</table>
				</div>
			</div>
		</body>
		</html>
	`;

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [accountingEmail],
		subject: `New Donation: ${payload.amount} ${currency} - ${displayDonorName} (${payload.paymentMethod})`,
		text: textLines.join("\n"),
		html,
	});

	if (error) {
		console.error("Error sending donation accounting notification email:", error);
		throw new Error("Failed to send donation accounting notification email");
	}

	console.log("Donation accounting notification email sent to:", accountingEmail);
}

export async function sendDonationSuccessEmails(payload: DonationAccountingNotificationPayload) {
	const validDonorEmail =
		payload.donorEmail &&
		payload.donorEmail !== "anonymous@rspnorway.org" &&
		payload.donorEmail !== "anonymous@nepalihindu.no"
			? payload.donorEmail
			: undefined;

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
	const baseUrl = process.env.NEXTAUTH_URL || "https://nepalihindu.no";
	const cancellationPdfUrl = `${baseUrl}/utmeldingsblankett-juli2006.pdf`;
	const brregMinsideUrl = "https://person.brreg.no/en/minside/tros-og-livssyn";

	const membersList = affectedMembers && affectedMembers.length > 0 ? affectedMembers : [{ name, personalNumber, reason }];

	const hasChildMember = membersList.some((m) => m.membershipType === "Children");
	const childPhoneNoticeText = hasChildMember ? `\n• बालबालिकाको सदस्यता जाँच गर्न BRREG मा फोन गर्नुहोस् / For children under 15, call BRREG: +47 75 00 75 00 (Mon–Fri 09:00–12:00)` : "";
	const childPhoneNoticeHtml = hasChildMember ? `<li style="margin: 8px 0;">बालबालिका कुन संस्थामा आबद्ध छन् भनेर बुझ्न (For children under 15, Minside only shows adults — call BRREG): <strong>+47 75 00 75 00</strong> (Mon–Fri 09:00–12:00)</li>` : "";

	const maskPn = (pn: string) => (pn && pn.length === 11 ? `${pn.slice(0, 6)}*****` : pn);

	const membersTextBlock = membersList.map((m) => `• ${m.name}${m.membershipType === "Children" ? " [Children]" : ""} (${maskPn(m.personalNumber)})${m.reason ? ` — ${m.reason}` : ""}`).join("\n");

	const membersHtmlBlock = membersList.map((m) => `<li style="margin: 8px 0;"><strong>${m.name}</strong>${m.membershipType === "Children" ? ' <span style="background:#fce7f3;color:#9d174d;padding:1px 6px;border-radius:4px;font-size:11px;">Children</span>' : ""} (<code>${maskPn(m.personalNumber)}</code>)${m.reason ? `<br><span style="color:#b45309;font-size:13px;">${m.reason}</span>` : ""}</li>`).join("");

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "पशुपतिनाथ नर्वे मन्दिर - BRREG सदस्यता प्रमाणीकरण आवश्यक / BRREG Membership Verification Follow-up",
		text: `नमस्ते ${name},\n\nBRREG (Brønnøysundregistrene) बाट प्राप्त सदस्यता जाँचमा तल उल्लेखित सदस्यतामा समस्या देखिएको छ:\n\n${membersTextBlock}\n\nयो सामान्यतया दुई कारणले हुन्छ:\n१. व्यक्तिगत नम्बर / D-नम्बर गलत हुनु\n२. अन्य धार्मिक संस्थामा पहिले नै सदस्यता दर्ता हुनु\n\nकृपया निम्न कदम चाल्नुहोस्:\n• अन्य संस्थामा सदस्यता जाँच गर्न: ${brregMinsideUrl}\n• अन्य संस्थाको सदस्यता रद्द गर्न फारम: ${cancellationPdfUrl}${childPhoneNoticeText}\n• वा व्यक्तिगत नम्बर सच्याउन post@nepalihindu.no मा सम्पर्क गर्नुहोस्।\n\n---\n\nHello ${name},\n\nDuring our BRREG membership verification, the following registration(s) were flagged and require follow-up:\n\n${membersTextBlock}\n\nThis usually means either the personal/D-number is invalid or there is an active membership in another religious organization.\n\n• Check existing memberships: ${brregMinsideUrl}\n• Download cancellation form: ${cancellationPdfUrl}${childPhoneNoticeText}\n• Contact us to correct your personal number: post@nepalihindu.no\n\nBest regards,\nPashupatinath Norway Temple Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<meta charset="UTF-8">
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; direction: ltr; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.warning-box { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>📋 BRREG प्रमाणीकरण आवश्यक</h1>
						<p style="margin: 10px 0 0 0; font-size: 16px;">Membership Verification Follow-up Required</p>
					</div>
					<div class="content">
						<p>नमस्ते / Hello <strong>${name}</strong>,</p>
						<div class="warning-box">
							<h3 style="margin: 0 0 10px 0; color: #b45309;">⚠️ BRREG बाट अस्वीकृत / Flagged by BRREG</h3>
							<ul style="margin: 0; padding-left: 20px;">${membersHtmlBlock}</ul>
						</div>
						<p><strong>यो सामान्यतया दुई कारणले हुन्छ / Common reasons:</strong></p>
						<ul>
							<li>व्यक्तिगत नम्बर वा D-नम्बर गलत हुनु (Invalid personal number or D-number)</li>
							<li>अन्य धार्मिक संस्थामा पहिले नै सदस्यता हुनु (Already registered with another religious organization)</li>
						</ul>
						<p><strong>कृपया निम्न कदम चाल्नुहोस् / Next steps:</strong></p>
						<ol style="margin: 16px 0; padding-left: 20px;">
							<li style="margin: 8px 0;">अन्य संस्थामा तपाईंको सदस्यता हेर्नुहोस् (Check existing memberships): <a href="${brregMinsideUrl}">${brregMinsideUrl}</a></li>
							<li style="margin: 8px 0;">अन्य संस्थाबाट सदस्यता रद्द गर्न फारम (Download cancellation form PDF): <a href="${cancellationPdfUrl}">${cancellationPdfUrl}</a></li>
							${childPhoneNoticeHtml}
							<li style="margin: 8px 0;">यदि व्यक्तिगत नम्बर सच्याउनु पर्ने भएमा <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a> मा सम्पर्क गर्नुहोस्।</li>
						</ol>
						<p>शुभकामना / Best regards,<br><strong>पशुपतिनाथ नर्वे मन्दिर टोली / Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please contact post@nepalihindu.no if you need assistance.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
};

export async function sendBRREGVerificationApprovalEmail({ name, email, setupToken }: sendBRREGVerificationApprovalEmail) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/ne/set-password?token=${setupToken}`;

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "बधाई छ! ओस्लो कम्युन द्वारा प्रमाणीकरण पूर्ण - पशुपतिनाथ नर्वे मन्दिर",
		text: `नमस्ते ${name},\n\nबधाई छ! ओस्लो कम्युन द्वारा तपाईंको सदस्यता प्रमाणीकरण पूर्ण भएको छ र तपाईंको सदस्यता स्वीकृत भएको छ।\n\nतपाईं अब आधिकारिक रूपमा पशुपतिनाथ नर्वे मन्दिरको सदस्य हुनुहुन्छ! हामी तपाईंलाई हाम्रो समुदायमा स्वागत गर्दछौं।\n\nकृपया तल दिइएको लिंकमा क्लिक गरेर आफ्नो पासवर्ड सेट गर्नुहोस् र आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्:\n${setupUrl}\n\nयो लिंक १ वर्षको लागि मान्य छ।\n\nसदस्यको रूपमा, तपाईंले गर्न सक्नुहुन्छ:\n• आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्\n• आफ्नो प्रोफाइल जानकारी अपडेट गर्नुहोस्\n• मन्दिर कार्यक्रमहरूमा सहभागी हुनुहोस्\n• हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्\n• अन्य समुदाय सदस्यहरूसँग जोडिनुहोस्\n\nतपाईंको प्रमाणीकरण पूरा भएकोमा हामी धेरै खुशी छौं।\n\nशुभकामना,\nपशुपतिनाथ नर्वे मन्दिर टोली`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<meta charset="UTF-8">
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; direction: ltr; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.success-box { background: #d1fae5; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.button { display: inline-block; background: #10b981; color: white !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.features { background: #f9fafb; padding: 20px; border-radius: 5px; margin: 20px 0; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>🎉 बधाई छ! प्रमाणीकरण पूर्ण</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">ओस्लो कम्युन द्वारा स्वीकृत</p>
					</div>
					<div class="content">
						<p>नमस्ते <strong>${name}</strong>,</p>
						<p>बधाई छ! ओस्लो कम्युन द्वारा तपाईंको सदस्यता प्रमाणीकरण पूर्ण भएको छ र तपाईंको सदस्यता स्वीकृत भएको छ।</p>
						
						<div class="success-box">
							<h3 style="margin: 0 0 10px 0; color: #059669;">✅ प्रमाणीकरण सफल</h3>
							<p style="margin: 0;">तपाईं अब आधिकारिक रूपमा पशुपतिनाथ नर्वे मन्दिरको सदस्य हुनुहुन्छ! हामी तपाईंलाई हाम्रो समुदायमा स्वागत गर्दछौं।</p>
						</div>
						
						<p><strong>आफ्नो खाता सुरु गर्नुहोस्:</strong></p>
						<a href="${setupUrl}" class="button">पासवर्ड सेट गर्नुहोस्</a>
						<p style="text-align: center; color: #666; font-size: 14px; margin-top: 10px;">यो लिंक २४ घण्टाको लागि मान्य छ</p>
						
						<div class="features">
							<h4 style="margin: 0 0 15px 0; color: #374151;">🌟 सदस्य लाभहरू:</h4>
							<ul style="margin: 0; padding-left: 20px;">
								<li style="margin: 8px 0;">आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्</li>
								<li style="margin: 8px 0;">आफ्नो प्रोफाइल जानकारी अपडेट गर्नुहोस्</li>
								<li style="margin: 8px 0;">मन्दिर कार्यक्रमहरूमा सहभागी हुनुहोस्</li>
								<li style="margin: 8px 0;">हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्</li>
								<li style="margin: 8px 0;">अन्य समुदाय सदस्यहरूसँग जोडिनुहोस्</li>
							</ul>
						</div>
						
						<p>तपाईंको प्रमाणीकरण पूरा भएकोमा हामी धेरै खुशी छौं।</p>
						<p>हामी तपाईंलाई यो प्रक्रिया पूरा गर्न मद्दत गर्न चाहन्छौं।</p>
						<p>शुभकामना,<br><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>
					</div>
					<div class="footer">
						<p>यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
		});

		if (error) {
			console.error("Error sending Oslo verification approval email:", error);
			throw new Error("Failed to send Oslo verification approval email");
		}

		console.log("Oslo verification approval email sent to:", email);
	} catch (error) {
		console.error("Error sending Oslo verification approval email:", error);
		throw new Error("Failed to send Oslo verification approval email");
	}
}

// Welcome email with password setup link (deprecated, keeping for compatibility)
type sendWelcomeEmail = {
	name: string;
	email: string;
	setupToken: string;
	familyMembers?: string[]; // Array of family member names
};
export async function sendWelcomeEmail({ name, email, setupToken, familyMembers }: sendWelcomeEmail) {
	const setupUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/ne/set-password?token=${setupToken}`;

	const familyMembersText = familyMembers && familyMembers.length > 0 ? `\n\nपरिवारका सदस्यहरू दर्ता: ${familyMembers.join(", ")}` : "";

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत - आफ्नो पासवर्ड सेट गर्नुहोस्",
		text: `नमस्ते ${name},\n\nपशुपतिनाथ नर्वे मन्दिरमा स्वागत छ! तपाईंको सदस्यता स्वीकृत भएको छ।${familyMembersText}\n\nतपाईं अब नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने हाम्रो पवित्र मिशनको भाग हुनुहुन्छ। सँगै, हामी एक आध्यात्मिक घर बनाउँदैछौं जहाँ हाम्रो सांस्कृतिक विरासा र धार्मिक परम्पराहरू आउँदा पुस्ताहरूका लागि फल्न सक्छन्।\n\nकृपया तल दिइएको लिंकमा क्लिक गरेर आफ्नो पासवर्ड सेट गर्नुहोस्:\n${setupUrl}\n\nयो लिंक १ वर्षको लागि मान्य छ।\n\nतपाईंको सदस्यतासँग, तपाईं हाम्रो दृष्टिकोणमा हामीसँग मिल्नुहुन्छ जहाँ नर्वेमा हाम्रो समृद्ध, जोडिएको नेपाली समुदाय छ जहाँ हरेक सदस्यलाई समर्थन, मूल्यवान र आफ्नो विरासतमा गर्व महसुस हुन्छ।\n\nशुभकामना,\nपशुपतिनाथ नर्वे मन्दिर टोली`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<meta charset="UTF-8">
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; direction: ltr; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
					.button { display: inline-block; background: #667eea; color: white !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">सँगै हाम्रो पवित्र मन्दिर बनाउँदै</p>
					</div>
					<div class="content">
						<p>नमस्ते <strong>${name}</strong>,</p>
						<p>बधाई छ! तपाईंको सदस्यता आवेदन स्वीकृत भएको छ। तपाईं अब नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने हाम्रो पवित्र मिशनको भाग हुनुहुन्छ।</p>
						${
							familyMembers && familyMembers.length > 0
								? `
						<div style="background: white; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px;">
							<h3 style="margin: 0 0 10px 0; color: #10b981;">परिवारका सदस्यहरू दर्ता</h3>
							<p style="margin: 0; font-weight: bold;">${familyMembers.join(", ")}</p>
						</div>
						`
								: ""
						}
						<p>सँगै, हामी एक आध्यात्मिक घर बनाउँदैछौं जहाँ हाम्रो सांस्कृतिक विरासा र धार्मिक परम्पराहरू आउँदा पुस्ताहरूका लागि फल्न सक्छन्। तपाईंको सदस्यताले हामीलाई नर्वेमा हाम्रो समृद्ध, जोडिएको नेपाली समुदायको दृष्टिकोण नजिक लैजान्छ।</p>
						<p>आफ्नो खाता सेटअप पूरा गर्न, कृपया तल दिइएको बटनमा क्लिक गरेर आफ्नो पासवर्ड सेट गर्नुहोस्:</p>
						<center>
							<a href="${setupUrl}" class="button">आफ्नो पासवर्ड सेट गर्नुहोस्</a>
						</center>
						<p>वा यो लिंक आफ्नो ब्राउजरमा कपी गर्नुहोस्:</p>
						<p style="background: white; padding: 10px; border-radius: 5px; word-break: break-all;">${setupUrl}</p>
						<p><strong>नोट:</strong> यो लिंक २४ घण्टाको लागि मान्य छ। यो समय सकिएमा, कृपया हाम्रो समर्थन टोलीलाई सम्पर्क गर्नुहोस्।</p>
						<p>एकपटक तपाईंले आफ्नो पासवर्ड सेट गरेपछि, तपाईंले गर्न सक्नुहुन्छ:</p>
						<ul>
							<li>आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्</li>
							<li>आफ्नो प्रोफाइल जानकारी अपडेट गर्नुहोस्</li>
							<li>मन्दिर कार्यक्रमहरू र सांस्कृतिक कार्यक्रमहरूमा सहभागी हुनुहोस्</li>
							<li>हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्</li>
							<li>अन्य नेपाली समुदायका सदस्यहरूसँग जोडिनुहोस्</li>
							<li>हाम्रो सांस्कृतिक र धार्मिक विरासतलाई सुरक्षित राख्न मद्दत गर्नुहोस्</li>
						</ul>
						<p>यदि तपाईंसँग कुनै प्रश्नहरू छन् भने, कृपया हामीलाई सम्पर्क गर्नुहोस्।</p>
						<p>शुभकामना,<br><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>
					</div>
					<div class="footer">
						<p>यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
		});

		if (error) {
			console.error("Error sending welcome email:", error);
			throw new Error(error.message || "Failed to send welcome email");
		}

		console.log("Welcome email sent to:", email);
	} catch (error) {
		console.error("Error sending welcome email:", error);
		throw error;
	}
}

// Newsletter subscription thank you email
export async function sendSubscriptionThankYouEmail(email: string) {
	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: "Thank You for Subscribing to Pashupatinath Norway Temple Newsletter!",
		text: `Thank you for subscribing to the Pashupatinath Norway Temple newsletter!\n\nWe're excited to keep you updated with our latest news, events, and community activities.\n\nWhat you can expect:\n- Latest news and updates from Pashupatinath Norway Temple\n- Information about upcoming events\n- Community initiatives and opportunities\n- Ways to get involved and make a difference\n\nYou can unsubscribe at any time by clicking the unsubscribe link in our emails.\n\nBest regards,\nPashupatinath Temple Norway Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px; text-align: center; border-radius: 10px 10px 0 0; }
					.header h1 { margin: 0; font-size: 28px; }
					.content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
					.welcome-box { background: white; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.feature-list { background: white; padding: 20px; margin: 20px 0; border-radius: 5px; }
					.feature-item { display: flex; align-items: center; margin: 15px 0; }
					.feature-icon { width: 40px; height: 40px; background: #667eea; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; margin-right: 15px; flex-shrink: 0; }
					.footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #eee; color: #666; font-size: 12px; }
					.social-links { margin: 20px 0; }
					.social-links a { margin: 0 10px; color: #667eea; text-decoration: none; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Thank You for Subscribing! </h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">Welcome to the Pashupatinath Norway Temple Community</p>
					</div>
					<div class="content">
						<p>Dear Subscriber,</p>
						
						<div class="welcome-box">
							<h3 style="margin: 0 0 10px 0; color: #10b981;"> Welcome to Our Newsletter! </h3>
							<p style="margin: 0;">Thank you for subscribing to the Pashupatinath Norway Temple newsletter. We're thrilled to have you join our community!</p>
						</div>

						<p>You're now part of a vibrant community dedicated to serving the Nepali community in Norway and supporting democratic values in Nepal. Through our newsletter, you'll stay connected with our mission and activities.</p>

						<div class="feature-list">
							<h4 style="margin: 0 0 20px 0;">What You Can Expect:</h4>
							<div class="feature-item">
								<div class="feature-icon"> </div>
								<div>
									<strong>Latest News & Updates</strong>
									<p style="margin: 5px 0 0 0; color: #666;">Stay informed about Pashupatinath Norway Temple's latest activities and achievements</p>
								</div>
							</div>
							<div class="feature-item">
								<div class="feature-icon"> </div>
								<div>
									<strong>Upcoming Events</strong>
									<p style="margin: 5px 0 0 0; color: #666;">Be the first to know about community events and gatherings</p>
								</div>
							</div>
							<div class="feature-item">
								<div class="feature-icon"> </div>
								<div>
									<strong>Community Initiatives</strong>
									<p style="margin: 5px 0 0 0; color: #666;">Learn about opportunities to get involved and make a difference</p>
								</div>
							</div>
							<div class="feature-item">
								<div class="feature-icon"> </div>
								<div>
									<strong>Ways to Support</strong>
									<p style="margin: 5px 0 0 0; color: #666;">Discover how you can contribute to our mission</p>
								</div>
							</div>
						</div>

						<p>We respect your inbox and promise to send only valuable content. You can unsubscribe at any time using the link in our emails.</p>

						<div style="text-align: center; margin: 30px 0;">
							<a href="${process.env.NEXTAUTH_URL || "http://localhost:3000"}" style="display: inline-block; background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">Visit Our Website</a>
						</div>

						<p>We're excited to have you with us on this journey. Together, we can make a meaningful impact!</p>

						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong><br>
						<a href="mailto:${process.env.EMAIL_USER}" style="color: #667eea;">nepalihindusamfunn@gmail.com</a><br>
						<a href="${process.env.NEXTAUTH_URL || "http://localhost:3000"}" style="color: #667eea;">http://pashupatinathnorway.vercel.app/</a></p>
					</div>
					<div class="footer">
						<p>Pashupatinath Norway Temple</p>
						<p>You're receiving this email because you subscribed to our newsletter.</p>
						<p style="color: #999; margin-top: 10px;">Questions? Contact us at ${process.env.EMAIL_USER}</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	console.log("=== EMAIL VERIFICATION FUNCTION CALLED ===");
	console.log("Sending to:", email);
	console.log("Name:", name);
	console.log("Resend configured:", !!resend);

	const verificationUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/en/verify-email?token=${verificationToken}`;

	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER}>`,
		to: email,
		subject: "Verify Your New Email Address - Pashupatinath Norway Temple",
		text: `Hello ${name},\n\nYou requested to change your email address for your Pashupatinath Norway Temple account. Please click the link below to verify your new email address:\n\n${verificationUrl}\n\nThis link is valid for 1 hour.\n\nIf you didn't request this change, please ignore this email or contact our support team.\n\nBest regards,\nPashupatinath Temple Norway Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #ffc445 0%, #FF7722 100%); color: #000000; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; }
					.button { display: inline-block; background: #ffc445; color: #000000 !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Verify Your New Email Address</h1>
						<p style="margin: 10px 0 0 0; font-size: 18px;">Pashupatinath Norway Temple</p>
					</div>
					<div class="content">
						<p>Hello <strong>${name}</strong>,</p>
						<p>You requested to change your email address for your Pashupatinath Norway Temple account. Password remains same as earlier one. Please click the button below to verify your new email address:</p>
						<center>
							<a href="${verificationUrl}" class="button">Verify Email Address</a>
						</center>
						<p>Or copy and paste this link in your browser:</p>
						<p style="background: white; padding: 10px; border-radius: 5px; word-break: break-all;">${verificationUrl}</p>
						<p><strong>Note:</strong> This link is valid for 1 hour. If you didn't request this change, please ignore this email or contact our support team.</p>
						<p>If you have any questions, feel free to reach out to us.</p>
						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please do not reply to this message.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		// Add unsubscribe footer if user is subscribed
		const htmlContentWithFooter = await addEmailFooter(email, mailOptions.html);
		mailOptions.html = htmlContentWithFooter;

		console.log("=== SENDING EMAIL ===");
		console.log("From:", mailOptions.from);
		console.log("To:", mailOptions.to);
		console.log("Subject:", mailOptions.subject);

		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
		});

		if (error) {
			console.error("Error sending email verification email:", error);
			throw new Error("Failed to send email verification email");
		}

		console.log("Email verification email sent successfully");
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
	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER}>`,
		to: email,
		subject: "Reset Your Password - Pashupatinath Norway Temple",
		text: `Hello ${name},\n\nYou requested to reset your password for your Pashupatinath Norway Temple ${userType} account.\n\nPlease click the link below to reset your password:\n${resetUrl}\n\nThis link is valid for 1 hour.\n\nIf you didn't request this, please ignore this email.\n\nBest regards,\nPashupatinath Temple Norway Team`,
		html: `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: linear-gradient(135deg, #f59e0b 0%, #dc2626 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
					.content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
					.button { display: inline-block; background: #dc2626; color: white !important; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; text-align: center; }
					.footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
					.warning { background: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 5px; margin: 20px 0; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Reset Your Password</h1>
					</div>
					<div class="content">
						<p>Hello <strong>${name}</strong>,</p>
						<p>We received a request to reset the password for your Pashupatinath Norway Temple ${userType} account.</p>
						<p>To reset your password, please click the button below:</p>
						<center>
							<a href="${resetUrl}" class="button">Reset Password</a>
						</center>
						<p>Or copy and paste this link in your browser:</p>
						<p style="background: white; padding: 10px; border-radius: 5px; word-break: break-all;">${resetUrl}</p>
						
						<div class="warning">
							<p><strong>Important:</strong></p>
							<ul>
								<li>This link is valid for 1 hour only</li>
								<li>If you didn't request this, please ignore this email</li>
								<li>Never share this link with anyone</li>
							</ul>
						</div>
						
						<p>If you have any questions or didn't request this password reset, please contact our support team.</p>
						<p>Best regards,<br><strong>Pashupatinath Norway Temple Team</strong></p>
					</div>
					<div class="footer">
						<p>This is an automated email. Please do not reply to this message.</p>
					</div>
				</div>
			</body>
			</html>
		`,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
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
	const mailOptions = {
		from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
		to: email,
		subject: `जन्मदिनको शुभकामना ${name}! - Pashupatinath Norway Temple`,
		text: `आदरणीय ${name},\n\nपशुपतिनाथ मन्दिर नर्वे परिवारको तर्फबाट तपाईंलाई जन्मदिनको हार्दिक मंगलमय शुभकामना व्यक्त गर्दछौं।\n\nपशुपतिनाथले तपाईंलाई सुस्वास्थ्य, दीर्घायु र समृद्धि प्रदान गरून्।\n\n"जीवेत् शरदः शतम्"\n(तपाईं सय वर्षसम्म जीवित रहनुहोस्)\n\nसादर,\nपशुपतिनाथ मन्दिर नर्वे परिवार`,
		html: `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: 'Arial', sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; }
                    .header { background: linear-gradient(135deg, #d4418e 0%, #ff6b6b 100%); color: white; padding: 40px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; text-align: center; }
                    .mantra-box { background: #fff5f5; border: 2px dashed #ff6b6b; padding: 20px; margin: 20px 0; border-radius: 10px; }
                    .mantra-sanskrit { font-size: 22px; color: #b71c1c; font-weight: bold; margin-bottom: 10px; display: block; }
                    .age-badge { background: #ff6b6b; color: white; padding: 8px 20px; border-radius: 25px; display: inline-block; font-weight: bold; margin: 10px 0; }
                    .footer { text-align: center; margin-top: 30px; color: #888; font-size: 12px; border-top: 1px solid #eee; padding-top: 20px; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1 style="margin:0;">🎂 जन्मदिनको शुभकामना</h1>
                        <p style="margin: 10px 0 0 0; font-size: 18px;">पशुपतिनाथले कल्याण गरून्</p>
                    </div>
                    <div class="content">
                        <p>आदरणीय <strong>${name}</strong> ज्यू,</p>
                        
                        <p>पशुपतिनाथ मन्दिर नर्वे परिवारको तर्फबाट तपाईंको <strong>${age} औं</strong> जन्मदिनको अवसरमा हार्दिक शुभकामना व्यक्त गर्दछौं।</p>
                        
                        <div class="mantra-box">
                            <span class="mantra-sanskrit">ॐ त्वं जीव शतं वर्धमान:।</span>
                            <p style="font-style: italic; color: #555; margin: 5px 0;">"तपाईंको आयु सय वर्ष होस् र तपाईंको निरन्तर उन्नति होस्।"</p>
                        </div>
                        
                        <div class="age-badge">${age} वर्ष प्रवेश 🎊</div>
                        
                        <p style="margin-top:20px;">भगवान श्री पशुपतिनाथको कृपाले तपाईंको जीवनमा सुख, शान्ति, सुस्वास्थ्य र आध्यात्मिक उन्नति प्राप्त भइरहोस्।</p>
                        
                        <p>हाम्रो मन्दिर समुदायको एक महत्वपूर्ण सदस्यको रूपमा तपाईंको उपस्थितिको हामी उच्च कदर गर्दछौं।</p>
                        
                        <p><strong>शुभकामना!</strong></p>
                        
                        <p style="margin-top: 30px;">
                            सादर,<br>
                            <strong>पशुपतिनाथ मन्दिर नर्वे टोली</strong>
                        </p>
                    </div>
                    <div class="footer">
                        <p>यो एक स्वचालित सन्देश हो। कृपया यसमा जवाफ नपठाउनुहोला।</p>
                    </div>
                </div>
            </body>
            </html>
        `,
	};

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER || "post@nepalihindu.no"}>`,
			to: [email],
			subject: mailOptions.subject,
			text: mailOptions.text,
			html: mailOptions.html,
		});

		if (error) {
			console.error("Error sending birthday wish email:", error);
			if (error) {
				throw new Error(`Resend error: ${JSON.stringify(error)}`);
			}
		}

		console.log("Birthday wish email sent to:", email);
	} catch (error) {
		console.error("Error sending birthday wish email:", error);
		if (error) {
			throw new Error(`Resend error: ${JSON.stringify(error)}`);
		}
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

function escapeHtml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function formatDemoCategoryLabel(category: string): string {
	if (category === "hall") return "Temple Hall / Area Hire (Demo)";
	if (category === "combined") return "Pujari + Temple Hall Hire (Demo)";
	return "Pujari Booking (Demo)";
}

export async function sendDemoBookingUserEmail(payload: DemoBookingEmailPayload) {
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";
	const spacedPin = `${payload.pinCode.slice(0, 3)} ${payload.pinCode.slice(3)}`;
	const categoryLabel = formatDemoCategoryLabel(payload.category);

	const html = `
	<!DOCTYPE html>
	<html>
	<head>
		<meta charset="utf-8" />
		<style>
			body { font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6; margin: 0; padding: 0; background: #f9fafb; }
			.wrapper { max-width: 620px; margin: 24px auto; background: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #e5e7eb; }
			.header { background: linear-gradient(135deg, #CC0000 0%, #990000 100%); color: #ffffff; padding: 28px 24px; text-align: center; }
			.demo-pill { display: inline-block; background: #ffc445; color: #1f2937; font-size: 11px; font-weight: 700; padding: 4px 12px; border-radius: 999px; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 10px; }
			.content { padding: 28px 24px; }
			.pin-card { background: #fffbeb; border: 2px dashed #f59e0b; border-radius: 12px; padding: 20px; text-align: center; margin: 20px 0; }
			.pin-code { font-size: 36px; font-weight: 800; letter-spacing: 0.18em; color: #991b1b; font-family: monospace; margin: 8px 0; }
			.details { width: 100%; border-collapse: collapse; margin-top: 16px; }
			.details td { padding: 9px 0; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
			.details td.label { color: #6b7280; width: 42%; }
			.details td.val { font-weight: 600; color: #111827; }
			.footer { background: #f3f4f6; padding: 16px 24px; font-size: 12px; color: #6b7280; text-align: center; }
		</style>
	</head>
	<body>
		<div class="wrapper">
			<div class="header">
				<div class="demo-pill">Demo Booking Confirmation</div>
				<h1 style="margin:0;font-size:22px;">Namaste ${escapeHtml(payload.customerName)}!</h1>
				<p style="margin:6px 0 0;opacity:0.9;font-size:14px;">Pashupatinath Norway Temple • Reference ${escapeHtml(payload.bookingRef)}</p>
			</div>
			<div class="content">
				<p>Thank you for testing our <strong>Demo Booking</strong> system. Your Stripe demo payment of <strong>${payload.totalNOK} NOK</strong> has been confirmed.</p>

				<div class="pin-card">
					<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#92400e;">
						One-Time 6-Digit Gate Keybox PIN (Demo)
					</div>
					<div class="pin-code">${escapeHtml(spacedPin)}</div>
					<p style="margin:0;font-size:13px;color:#78350f;">
						Use this 6-digit PIN code on the temple gate keybox to unlock the key placed inside.
						<br /><em>(Note: This is a demo PIN generated for preview testing; no live lockbox is connected yet.)</em>
					</p>
				</div>

				<h3 style="margin:20px 0 8px;font-size:16px;">Booking Summary</h3>
				<table class="details">
					<tr><td class="label">Booking Type</td><td class="val">${escapeHtml(categoryLabel)}</td></tr>
					<tr><td class="label">Service</td><td class="val">${escapeHtml(payload.serviceTitle)}</td></tr>
					${payload.hallTitle ? `<tr><td class="label">Temple Hall / Area</td><td class="val">${escapeHtml(payload.hallTitle)}</td></tr>` : ""}
					<tr><td class="label">Location</td><td class="val">${payload.locationType === "home_visit" ? "Home Visit" : "At Pashupatinath Temple"}</td></tr>
					${payload.homeAddress ? `<tr><td class="label">Visit Address</td><td class="val">${escapeHtml(payload.homeAddress)}</td></tr>` : ""}
					<tr><td class="label">Preferred Pujari</td><td class="val">${escapeHtml(payload.pujariName)}</td></tr>
					<tr><td class="label">Date &amp; Time</td><td class="val">${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</td></tr>
					<tr><td class="label">Samagri Kit</td><td class="val">${payload.includeSamagriKit ? "Included (+350 NOK)" : "Devotee brings own"}</td></tr>
					<tr><td class="label">Total Paid (Stripe)</td><td class="val">${payload.totalNOK} NOK (${escapeHtml(payload.paymentStatus.toUpperCase())})</td></tr>
					${payload.gotraOrNotes ? `<tr><td class="label">Sankalpa / Notes</td><td class="val">${escapeHtml(payload.gotraOrNotes)}</td></tr>` : ""}
				</table>
			</div>
			<div class="footer">
				Booking Preview — Pashupatinath Norway Temple.
			</div>
		</div>
	</body>
	</html>`;

	const text = [`DEMO BOOKING CONFIRMATION (${payload.bookingRef})`, `Namaste ${payload.customerName},`, ``, `Your Stripe demo payment of ${payload.totalNOK} NOK is confirmed.`, `One-Time 6-Digit Gate Keybox PIN (Demo): ${payload.pinCode}`, ``, `Type: ${categoryLabel}`, `Service: ${payload.serviceTitle}`, payload.hallTitle ? `Hall / Area: ${payload.hallTitle}` : null, `Location: ${payload.locationType === "home_visit" ? "Home Visit" : "At Temple"}`, payload.homeAddress ? `Address: ${payload.homeAddress}` : null, `Pujari: ${payload.pujariName}`, `Date & Time: ${payload.date} (${payload.timeSlot})`, ``, `Note: This is a Demo Booking preview; no database record was saved.`].filter(Boolean).join("\n");

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [payload.customerEmail],
		subject: `[DEMO] Booking Confirmed & Your 6-Digit Gate Keybox PIN (${payload.bookingRef})`,
		text,
		html,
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

	const html = `
	<!DOCTYPE html>
	<html>
	<head><meta charset="utf-8" /></head>
	<body style="font-family:Arial,sans-serif;color:#111827;background:#f9fafb;padding:20px;">
		<div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
			<div style="background:#111827;color:#ffffff;padding:20px 24px;">
				<span style="display:inline-block;background:#ffc445;color:#111827;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:uppercase;">Demo Booking &amp; Payment Alert</span>
				<h2 style="margin:10px 0 0;font-size:20px;">New Demo Booking: ${escapeHtml(payload.bookingRef)}</h2>
			</div>
			<div style="padding:24px;">
				<p style="margin-top:0;">A user completed a <strong>Demo Booking</strong> payment via Stripe.</p>
				<table style="width:100%;border-collapse:collapse;font-size:14px;">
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
				</table>
			</div>
		</div>
	</body>
	</html>`;

	const text = [`[ADMIN ALERT] New Demo Booking & Stripe Payment`, `Reference: ${payload.bookingRef}`, `Customer: ${payload.customerName} (${payload.customerEmail}, ${payload.customerPhone || "no phone"})`, `Type: ${categoryLabel}`, `Service: ${payload.serviceTitle}`, payload.hallTitle ? `Hall: ${payload.hallTitle}` : null, `Date & Time: ${payload.date} (${payload.timeSlot})`, `Generated 6-Digit Gate Keybox PIN: ${payload.pinCode}`, `Payment: ${payload.paymentStatus.toUpperCase()} - ${payload.totalNOK} NOK`, `Stripe Session: ${payload.stripeSessionId}`].filter(Boolean).join("\n");

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Booking Demo" <${senderEmail}>`,
		to: [adminEmail],
		subject: `[ADMIN DEMO] Booking & Payment Received: ${payload.bookingRef} (${payload.totalNOK} NOK)`,
		text,
		html,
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

	const actionBadge = payload.action === "accepted" ? { label: "Booking Accepted by Pujari", color: "#059669", bg: "#ecfdf5" } : payload.action === "declined" ? { label: "Booking Declined by Pujari", color: "#dc2626", bg: "#fef2f2" } : { label: "Pujari Remarks Updated", color: "#d97706", bg: "#fffbeb" };

	const userHtml = `
	<!DOCTYPE html>
	<html>
	<head><meta charset="utf-8" /></head>
	<body style="font-family:Arial,sans-serif;color:#1f2937;background:#f9fafb;padding:20px;">
		<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
			<div style="background:#CC0000;color:#ffffff;padding:24px;text-align:center;">
				<span style="display:inline-block;background:${actionBadge.bg};color:${actionBadge.color};font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;text-transform:uppercase;">${escapeHtml(actionBadge.label)}</span>
				<h2 style="margin:12px 0 0;font-size:20px;">Namaste ${escapeHtml(payload.customerName)}</h2>
				<p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Booking Reference: ${escapeHtml(payload.bookingRef)}</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>There is an update from <strong>${escapeHtml(payload.pujariName)}</strong> regarding your booking for <strong>${escapeHtml(payload.serviceTitle)}</strong> on <strong>${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</strong>.</p>
				${payload.reason ? `<div style="background:#fef2f2;border-left:4px solid #dc2626;padding:12px 16px;border-radius:6px;margin:14px 0;"><strong>Reason:</strong> ${escapeHtml(payload.reason)}</div>` : ""}
				${payload.remarks ? `<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:6px;margin:14px 0;"><strong>Pujari Remarks:</strong> ${escapeHtml(payload.remarks)}</div>` : ""}
				${payload.action === "declined" ? `<p style="color:#4b5563;">Our temple administration has been notified and will assist you with rescheduling, assigning another Pujari, or processing a refund if needed.</p>` : `<p style="color:#4b5563;">If you have any questions, please reply to this email or contact Pashupatinath Norway Temple.</p>`}
			</div>
		</div>
	</body>
	</html>`;

	const userText = [`${actionBadge.label} (${payload.bookingRef})`, `Namaste ${payload.customerName},`, `Pujari: ${payload.pujariName}`, `Service: ${payload.serviceTitle}`, `Date & Time: ${payload.date} (${payload.timeSlot})`, payload.reason ? `Reason: ${payload.reason}` : null, payload.remarks ? `Pujari Remarks: ${payload.remarks}` : null].filter(Boolean).join("\n");

	let userEmailSent = false;
	let adminEmailSent = false;

	if (payload.customerEmail) {
		try {
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [payload.customerEmail],
				subject: `[${payload.bookingRef}] ${actionBadge.label}`,
				text: userText,
				html: userHtml,
			});
			if (!error) userEmailSent = true;
			else console.error("[PujariDecision] User email error:", error);
		} catch (err) {
			console.error("[PujariDecision] User email exception:", err);
		}
	}

	if (adminEmail) {
		const adminHtml = `
		<!DOCTYPE html>
		<html>
		<head><meta charset="utf-8" /></head>
		<body style="font-family:Arial,sans-serif;color:#111827;background:#f9fafb;padding:20px;">
			<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
				<div style="background:#111827;color:#ffffff;padding:20px 24px;">
					<span style="display:inline-block;background:${actionBadge.bg};color:${actionBadge.color};font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:uppercase;">${escapeHtml(actionBadge.label)}</span>
					<h2 style="margin:10px 0 0;font-size:18px;">Booking ${escapeHtml(payload.bookingRef)} Updated by Pujari</h2>
				</div>
				<div style="padding:24px;font-size:14px;line-height:1.6;">
					<p><strong>Pujari:</strong> ${escapeHtml(payload.pujariName)} (${escapeHtml(payload.pujariEmail || "")})</p>
					<p><strong>Devotee:</strong> ${escapeHtml(payload.customerName)} (${escapeHtml(payload.customerEmail)})</p>
					<p><strong>Service:</strong> ${escapeHtml(payload.serviceTitle)}</p>
					<p><strong>Date &amp; Time:</strong> ${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</p>
					${payload.reason ? `<p><strong>Decline Reason:</strong> ${escapeHtml(payload.reason)}</p>` : ""}
					${payload.remarks ? `<p><strong>Pujari Remarks:</strong> ${escapeHtml(payload.remarks)}</p>` : ""}
				</div>
			</div>
		</body>
		</html>`;

		try {
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Booking" <${senderEmail}>`,
				to: [adminEmail],
				subject: `[ADMIN] ${actionBadge.label}: ${payload.bookingRef} (${payload.pujariName})`,
				text: `${actionBadge.label} by ${payload.pujariName}\nBooking: ${payload.bookingRef}\nDevotee: ${payload.customerName} (${payload.customerEmail})\nService: ${payload.serviceTitle}\nDate: ${payload.date} (${payload.timeSlot})${payload.reason ? `\nReason: ${payload.reason}` : ""}${payload.remarks ? `\nRemarks: ${payload.remarks}` : ""}`,
				html: adminHtml,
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
	const actionUrl = params.setupToken ? `${baseUrl}/en/set-password?token=${params.setupToken}` : `${baseUrl}/en/login`;

	const html = `
	<!DOCTYPE html>
	<html>
	<head><meta charset="utf-8" /></head>
	<body style="font-family:Arial,sans-serif;color:#1f2937;background:#f9fafb;padding:20px;">
		<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
			<div style="background:#CC0000;color:#ffffff;padding:24px;text-align:center;">
				<h2 style="margin:0;font-size:20px;">Namaste ${escapeHtml(params.name)}!</h2>
				<p style="margin:6px 0 0;font-size:13px;opacity:0.9;">You have been added as a Temple Pujari at Pashupatinath Norway</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>You can now log into your member dashboard where you will see two new Pujari tools in your sidebar:</p>
				<ul>
					<li><strong>Pujari Availability:</strong> Set the dates and time slots when you are available for pujas.</li>
					<li><strong>Booking Requests:</strong> View incoming puja requests, accept or decline with a reason, and add remarks.</li>
				</ul>
				<div style="text-align:center;margin:24px 0;">
					<a href="${actionUrl}" style="display:inline-block;background:#CC0000;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;">
						${params.setupToken ? "Set Your Password & Open Dashboard" : "Log In to Member Dashboard"}
					</a>
				</div>
			</div>
		</div>
	</body>
	</html>`;

	const { error } = await resend.emails.send({
		from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
		to: [params.email],
		subject: "Pujari Dashboard Access Enabled — Pashupatinath Norway Temple",
		text: `Namaste ${params.name},\n\nYou have been added as a Temple Pujari. ${params.setupToken ? "Set your password and log in here:" : "Log in to your member dashboard here:"} ${actionUrl}`,
		html,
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

	const userHtml = `
	<!DOCTYPE html>
	<html>
	<head><meta charset="utf-8" /></head>
	<body style="font-family:Arial,sans-serif;color:#1f2937;background:#f9fafb;padding:20px;">
		<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
			<div style="background:#991b1b;color:#ffffff;padding:24px;text-align:center;">
				<h2 style="margin:0;font-size:20px;">Booking Cancelled (${escapeHtml(payload.bookingRef)})</h2>
				<p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Pashupatinath Norway Temple</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>Namaste <strong>${escapeHtml(payload.customerName)}</strong>,</p>
				<p>Your booking for <strong>${escapeHtml(payload.serviceTitle)}</strong>${payload.hallTitle ? ` + <strong>${escapeHtml(payload.hallTitle)}</strong>` : ""} on <strong>${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</strong> has been cancelled.</p>
				<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
					<tr><td style="padding:6px 0;color:#6b7280;">Original Amount Paid</td><td style="padding:6px 0;font-weight:600;text-align:right;">${payload.totalNOK} NOK</td></tr>
					<tr><td style="padding:6px 0;color:#6b7280;">Cancellation / Admin Fee (${payload.feePercent}%)</td><td style="padding:6px 0;font-weight:600;text-align:right;color:#b91c1c;">-${payload.feeAmountNOK} NOK</td></tr>
					<tr style="border-top:1px solid #e5e7eb;"><td style="padding:8px 0;font-weight:700;">Refund Amount</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#059669;">${payload.refundAmountNOK} NOK</td></tr>
				</table>
				${payload.stripeRefundId ? `<p style="font-size:12px;color:#4b5563;">Stripe Refund ID: <code>${escapeHtml(payload.stripeRefundId)}</code>. Refunds typically appear on your card within 5–10 business days.</p>` : `<p style="font-size:12px;color:#4b5563;">Per our cancellation policy, no refund applies to cancellations within 24 hours of the scheduled time or no-shows.</p>`}
				${payload.reason ? `<p style="font-size:13px;color:#4b5563;"><strong>Reason provided:</strong> ${escapeHtml(payload.reason)}</p>` : ""}
				<p style="font-size:12px;color:#6b7280;margin-top:18px;">Note: Any previously issued gate keybox PIN for this booking has been deactivated.</p>
			</div>
		</div>
	</body>
	</html>`;

	if (payload.customerEmail) {
		try {
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [payload.customerEmail],
				subject: `Booking Cancelled & Refund Summary (${payload.bookingRef})`,
				text: `Namaste ${payload.customerName},\n\nYour booking ${payload.bookingRef} (${payload.serviceTitle} on ${payload.date} ${payload.timeSlot}) has been cancelled.\nOriginal: ${payload.totalNOK} NOK\nFee (${payload.feePercent}%): ${payload.feeAmountNOK} NOK\nRefund: ${payload.refundAmountNOK} NOK${payload.stripeRefundId ? `\nStripe Refund ID: ${payload.stripeRefundId}` : ""}`,
				html: userHtml,
			});
			if (error) console.error("[CancelEmail] Resend user error:", error);
			else userEmailSent = true;
		} catch (err) {
			console.error("[CancelEmail] Failed sending user cancellation email:", err);
		}
	}

	if (adminEmail) {
		try {
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Booking" <${senderEmail}>`,
				to: [adminEmail],
				subject: `[ADMIN] Booking Cancelled by User: ${payload.bookingRef} (Refund ${payload.refundAmountNOK} NOK)`,
				text: `Booking ${payload.bookingRef} cancelled by ${payload.customerName} (${payload.customerEmail}, ${payload.customerPhone || "no phone"}).\nService: ${payload.serviceTitle}\nDate: ${payload.date} (${payload.timeSlot})\nEmergency: ${payload.isEmergency ? "Yes" : "No"}\nReason: ${payload.reason || "None"}\nFee (${payload.feePercent}%): ${payload.feeAmountNOK} NOK\nRefund: ${payload.refundAmountNOK} NOK\nStripe Refund ID: ${payload.stripeRefundId || "N/A"}`,
				html: `<p><strong>Booking ${escapeHtml(payload.bookingRef)} Cancelled by User</strong></p><p><strong>Customer:</strong> ${escapeHtml(payload.customerName)} (${escapeHtml(payload.customerEmail)}, ${escapeHtml(payload.customerPhone || "")})</p><p><strong>Service:</strong> ${escapeHtml(payload.serviceTitle)}</p><p><strong>Date &amp; Time:</strong> ${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</p><p><strong>Emergency:</strong> ${payload.isEmergency ? "Yes" : "No"}</p><p><strong>Reason:</strong> ${escapeHtml(payload.reason || "None")}</p><p><strong>Fee (${payload.feePercent}%):</strong> ${payload.feeAmountNOK} NOK | <strong>Refunded:</strong> ${payload.refundAmountNOK} NOK</p><p><strong>Stripe Refund ID:</strong> ${escapeHtml(payload.stripeRefundId || "N/A")}</p>`,
			});
			if (error) console.error("[CancelEmail] Resend admin error:", error);
			else adminEmailSent = true;
		} catch (err) {
			console.error("[CancelEmail] Failed sending admin cancellation email:", err);
		}
	}

	const pujariList: Array<{ email: string; name: string }> = payload.pujariRecipients && payload.pujariRecipients.length > 0 ? payload.pujariRecipients : payload.pujariEmail ? [{ email: payload.pujariEmail, name: payload.pujariName || "Pujari" }] : [];

	const seenEmails = new Set<string>();
	for (const pj of pujariList) {
		const cleanEmail = pj.email?.trim().toLowerCase();
		if (!cleanEmail || seenEmails.has(cleanEmail)) continue;
		seenEmails.add(cleanEmail);
		try {
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
				to: [cleanEmail],
				subject: `Booking Cancelled by Devotee: ${payload.bookingRef} (${payload.date})`,
				text: `Namaste ${pj.name || "Pujari"},\n\nThe booking ${payload.bookingRef} for ${payload.serviceTitle} on ${payload.date} (${payload.timeSlot}) was cancelled by ${payload.customerName}.${payload.reason ? `\nReason: ${payload.reason}` : ""}\nThat time slot is now open again.`,
				html: `<p>Namaste <strong>${escapeHtml(pj.name || "Pujari")}</strong>,</p><p>The booking <strong>${escapeHtml(payload.bookingRef)}</strong> for <strong>${escapeHtml(payload.serviceTitle)}</strong> on <strong>${escapeHtml(payload.date)} (${escapeHtml(payload.timeSlot)})</strong> was cancelled by <strong>${escapeHtml(payload.customerName)}</strong>.</p>${payload.reason ? `<p><strong>Reason:</strong> ${escapeHtml(payload.reason)}</p>` : ""}<p>That time slot is now free and available again.</p>`,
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

export async function sendEventRegistrationConfirmationEmail(
	payload: EventRegistrationEmailPayload
): Promise<boolean> {
	if (!payload.email) return false;
	const senderEmail = process.env.EMAIL_USER || "post@nepalihindu.no";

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
	const formatLabel = isOnlineOnly
		? resolvedPlatform
			? `Online · ${resolvedPlatform}`
			: "Online"
		: isHybrid
			? resolvedPlatform
				? `Hybrid (In-Person & Online · ${resolvedPlatform})`
				: "Hybrid (In-Person & Online)"
			: "In-Person";

	const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const eventUrl = `${baseUrl}/en/events/${payload.eventId}`;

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
		? new Date(payload.eventDate).toLocaleDateString("en-GB", {
				year: "numeric",
				month: "short",
				day: "numeric",
		  })
		: "TBA";

	const totalAmount = (payload.paymentAmount || 0) + (payload.donationAmount || 0);
	const familyNames = (payload.selectedFamilyMembers || [])
		.map((fm) => (fm.relationship ? `${fm.name} (${fm.relationship})` : fm.name))
		.filter(Boolean) as string[];

	const familyHtml =
		familyNames.length > 0
			? `<tr><td style="padding:8px 0;color:#57534e;vertical-align:top;">Family Members</td><td style="padding:8px 0;font-weight:600;text-align:right;color:#1c1917;">${familyNames
					.map((n) => escapeHtml(n))
					.join("<br/>")}</td></tr>`
			: "";

	const introCopy = isOnlineOnly
		? `Thank you for registering for <strong>${escapeHtml(payload.eventName)}</strong>. This is an <strong>online event</strong>—use the meeting link below when it is time to join.`
		: isHybrid
			? `Thank you for registering for <strong>${escapeHtml(payload.eventName)}</strong>. You can attend in person using the QR pass below, or join online using the meeting link.`
			: `Thank you for registering for <strong>${escapeHtml(payload.eventName)}</strong>. Please present the QR pass below at the temple entrance for quick check-in.`;

	const onlineBlockHtml = safeMeetingLink
		? `<div style="text-align:center;margin:22px 0;padding:18px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
				<p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:0.04em;">${isHybrid ? "Attend Online" : "Join Online Meeting"}${resolvedPlatform ? ` · ${escapeHtml(resolvedPlatform)}` : ""}</p>
				<p style="margin:0 0 14px;font-size:13px;color:#57534e;">Save this link to join at the scheduled date and time.</p>
				<a href="${escapeHtml(safeMeetingLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#CC0000;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;">Join Online Meeting</a>
				<p style="margin:12px 0 0;font-size:12px;color:#78716c;word-break:break-all;">Or open: <a href="${escapeHtml(safeMeetingLink)}" style="color:#CC0000;">${escapeHtml(safeMeetingLink)}</a></p>
			</div>`
		: "";

	const qrBlockHtml = includeQrPass
		? `<div style="text-align:center;margin:22px 0;padding:18px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;">
				<p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#1c1917;text-transform:uppercase;letter-spacing:0.04em;">${isHybrid ? "In-Person Check-In QR Pass" : "Check-In QR Pass"}</p>
				<img src="cid:event-pass-qr" alt="Event Check-In QR Pass" width="220" height="220" style="display:block;margin:0 auto;border-radius:6px;background:#ffffff;padding:6px;border:1px solid #e7e5e4;" />
				<p style="margin:10px 0 0;font-size:12px;color:#57534e;font-family:monospace;">Registration ID: ${escapeHtml(payload.registrationId)}</p>
			</div>`
		: `<div style="text-align:center;margin:18px 0;padding:12px 16px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;">
				<p style="margin:0;font-size:13px;color:#57534e;font-family:monospace;">Registration ID: <strong style="color:#1c1917;">${escapeHtml(payload.registrationId)}</strong></p>
			</div>`;

	const footerCopy = isOnlineOnly
		? `Keep this email handy when joining online.${icsContent ? " A calendar invite (.ics) is attached so you can add this event to your calendar." : ""}`
		: isHybrid
			? `Keep this email handy—use the QR code if attending in person, or the link above to join online.${icsContent ? " A calendar invite (.ics) is attached." : ""}`
			: `Keep this email handy when arriving at the venue. Your QR code is also attached as a PNG image.${icsContent ? " A calendar invite (.ics) is attached." : ""}`;

	const html = `
	<!DOCTYPE html>
	<html>
	<head><meta charset="utf-8" /></head>
	<body style="font-family:Arial,sans-serif;color:#1c1917;background:#fafaf9;padding:20px;">
		<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden;">
			<div style="background:#CC0000;color:#ffffff;padding:24px;text-align:center;">
				<h2 style="margin:0;font-size:20px;">Event Registration Confirmed</h2>
				<p style="margin:6px 0 0;font-size:13px;opacity:0.95;">Pashupatinath Norway Temple</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>Namaste <strong>${escapeHtml(payload.name)}</strong>,</p>
				<p>${introCopy}</p>

				${onlineBlockHtml}
				${qrBlockHtml}

				<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
					<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Event</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(payload.eventName)}</td></tr>
					<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Format</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(formatLabel)}</td></tr>
					<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Date &amp; Time</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(formattedDate)}${payload.eventTime ? ` · ${escapeHtml(payload.eventTime)}` : ""}</td></tr>
					${!isOnlineOnly && payload.eventVenue ? `<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Venue</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${escapeHtml(payload.eventVenue)}</td></tr>` : ""}
					<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Registration Type</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;text-transform:capitalize;">${escapeHtml(payload.registrationType)}</td></tr>
					<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Attendees</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">${payload.attendeeCount}</td></tr>
					${familyHtml}
					<tr><td style="padding:8px 0;color:#57534e;">Total Amount</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#CC0000;">${totalAmount} NOK (${escapeHtml(payload.paymentStatus)})</td></tr>
				</table>

				<p style="font-size:12px;color:#78716c;margin-top:18px;">${footerCopy}</p>
			</div>
		</div>
	</body>
	</html>`;

	const textLines = [
		`Namaste ${payload.name},`,
		"",
		`Your registration for ${payload.eventName} is confirmed!`,
		`Registration ID: ${payload.registrationId}`,
		`Format: ${formatLabel}`,
		`Date: ${formattedDate}${payload.eventTime ? ` ${payload.eventTime}` : ""}`,
	];
	if (!isOnlineOnly && payload.eventVenue) {
		textLines.push(`Venue: ${payload.eventVenue}`);
	}
	if (safeMeetingLink) {
		textLines.push(`Join Online Meeting: ${safeMeetingLink}`);
	}
	textLines.push(`Type: ${payload.registrationType}`);
	textLines.push(`Attendees: ${payload.attendeeCount}`);
	if (familyNames.length > 0) {
		textLines.push(`Family Members: ${familyNames.join(", ")}`);
	}
	textLines.push(`Total Amount: ${totalAmount} NOK (${payload.paymentStatus})`);
	textLines.push("");
	if (isOnlineOnly) {
		textLines.push("Please use the online meeting link above when the event starts.");
	} else if (isHybrid) {
		textLines.push(`Use the attached QR code (event-pass-${payload.registrationId}.png) if attending in person, or join via the link above.`);
	} else {
		textLines.push(`Please show the attached QR code (event-pass-${payload.registrationId}.png) at the entrance for quick check-in.`);
	}
	if (icsContent) {
		textLines.push("A calendar invite (.ics) is attached to this email.");
	}
	textLines.push("", "Pashupatinath Norway Temple");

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
			subject: isOnlineOnly
				? `Online Event Link & Confirmation: ${payload.eventName} (${payload.registrationId})`
				: isHybrid
					? `Event Pass, Online Link & Confirmation: ${payload.eventName} (${payload.registrationId})`
					: `Event Pass & Confirmation: ${payload.eventName} (${payload.registrationId})`,
			text: textLines.join("\n"),
			html,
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
	const actionLabel = purpose === "nominate" ? "Candidate Self-Nomination" : "Secret Ballot Voting";
	const html = `
	<!DOCTYPE html>
	<html>
	<body style="font-family:Arial,sans-serif;background:#f5f5f4;padding:24px;color:#1c1917;">
		<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden;">
			<div style="background:#CC0000;color:#ffffff;padding:20px 24px;">
				<h1 style="margin:0;font-size:20px;">${escapeHtml(actionLabel)} Verification</h1>
				<p style="margin:4px 0 0;font-size:13px;opacity:0.95;">Pashupatinath Norway Temple</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>Namaste <strong>${escapeHtml(memberName)}</strong>,</p>
				<p>Use the verification code below to verify your membership for <strong>${escapeHtml(electionTitle)}</strong>:</p>
				<div style="text-align:center;margin:20px 0;padding:16px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;">
					<span style="font-size:30px;font-weight:700;letter-spacing:6px;color:#CC0000;font-family:monospace;">${escapeHtml(code)}</span>
				</div>
				<p style="font-size:13px;color:#57534e;">This code expires in <strong>10 minutes</strong>. Do not share it with anyone. Your ballot remains strictly anonymous.</p>
			</div>
		</div>
	</body>
	</html>`;

	const text = `Namaste ${memberName},\n\nYour ${actionLabel} verification code for "${electionTitle}" is: ${code}\n\nThis code expires in 10 minutes.\n\nPashupatinath Norway Temple`;

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
			to: [email],
			subject: `${code} — Verification Code for ${electionTitle}`,
			text,
			html,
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
	const subjectMap = {
		nomination: `Nominations Open: ${electionTitle} (${tenureLabel})`,
		voting: `Cast Your Vote: ${electionTitle} (${tenureLabel})`,
		results_published: `Election Results Published: ${electionTitle} (${tenureLabel})`,
	};
	const headingMap = {
		nomination: "Nominations Are Now Open",
		voting: "Voting Is Now Open",
		results_published: "Official Election Results Published",
	};
	const bodyMap = {
		nomination: `Nominations are now open for <strong>${escapeHtml(electionTitle)}</strong> (${escapeHtml(tenureLabel)}). Eligible members may submit a self-nomination and manifesto online.`,
		voting: `Voting is now open for <strong>${escapeHtml(electionTitle)}</strong> (${escapeHtml(tenureLabel)}). Every eligible adult member can cast one secret ballot online — either via your Member Portal login or directly with email verification.`,
		results_published: `The official results for <strong>${escapeHtml(electionTitle)}</strong> (${escapeHtml(tenureLabel)}) have been published.`,
	};
	const ctaMap = {
		nomination: "Submit Nomination",
		voting: "Vote Now",
		results_published: "View Results",
	};

	const html = `
	<!DOCTYPE html>
	<html>
	<body style="font-family:Arial,sans-serif;background:#f5f5f4;padding:24px;color:#1c1917;">
		<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden;">
			<div style="background:#CC0000;color:#ffffff;padding:22px 24px;">
				<h1 style="margin:0;font-size:20px;">${headingMap[phase]}</h1>
				<p style="margin:4px 0 0;font-size:13px;opacity:0.95;">Pashupatinath Norway Temple</p>
			</div>
			<div style="padding:24px;font-size:14px;line-height:1.6;">
				<p>Namaste <strong>${escapeHtml(memberName)}</strong>,</p>
				<p>${bodyMap[phase]}</p>
				${deadlineText ? `<p style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#78350f;"><strong>Schedule:</strong> ${escapeHtml(deadlineText)}</p>` : ""}
				<div style="margin:22px 0;text-align:center;">
					<a href="${escapeHtml(voteUrl)}" style="display:inline-block;background:#CC0000;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:8px;">${ctaMap[phase]} (Email Verification)</a>
				</div>
				<p style="font-size:13px;color:#57534e;">Active, Executive, and Advisor members can also access this directly in the <a href="${escapeHtml(portalUrl)}" style="color:#CC0000;">Member Voting Portal</a>.</p>
			</div>
		</div>
	</body>
	</html>`;

	const text = `Namaste ${memberName},\n\n${headingMap[phase]} — ${electionTitle} (${tenureLabel}).\n${deadlineText ? `Schedule: ${deadlineText}\n` : ""}\nDirect link (Email Verification): ${voteUrl}\nMember Portal: ${portalUrl}\n\nPashupatinath Norway Temple`;

	try {
		const { error } = await resend.emails.send({
			from: `"Pashupatinath Norway Temple" <${senderEmail}>`,
			to: [email],
			subject: subjectMap[phase],
			text,
			html,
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
