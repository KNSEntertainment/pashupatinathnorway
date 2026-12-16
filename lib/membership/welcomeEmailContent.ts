export const BRREG_MINSIDE_URL = "https://person.brreg.no/en/minside/tros-og-livssyn";

export interface GeneralMemberWelcomeEmailInput {
	name: string;
	membershipId: string;
	familyMembers?: string[];
	baseUrl?: string;
}

export interface EmailContent {
	subject: string;
	text: string;
	html: string;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * Builds the bilingual (Devanagari Nepali + English) welcome email content
 * sent immediately when a new member submits the membership form.
 */
export function buildGeneralMemberWelcomeEmailContent({
	name,
	membershipId,
	familyMembers = [],
	baseUrl,
}: GeneralMemberWelcomeEmailInput): EmailContent {
	const resolvedBaseUrl = (baseUrl || process.env.NEXTAUTH_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const cancellationPdfUrl = `${resolvedBaseUrl}/utmeldingsblankett-juli2006.pdf`;
	const cleanFamilyMembers = familyMembers.map((m) => m.trim()).filter(Boolean);

	const safeName = escapeHtml(name);
	const safeMembershipId = escapeHtml(membershipId);
	const safeFamilyMembers = cleanFamilyMembers.map(escapeHtml);
	const safeBrregUrl = escapeHtml(BRREG_MINSIDE_URL);
	const safeCancellationPdfUrl = escapeHtml(cancellationPdfUrl);

	const subject = "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ - सदस्यता दर्ता सफल | Welcome to Pashupatinath Norway Temple";

	const nepaliFamilyText =
		cleanFamilyMembers.length > 0 ? `\nपरिवारका सदस्यहरू दर्ता: ${cleanFamilyMembers.join(", ")}` : "";
	const englishFamilyText =
		cleanFamilyMembers.length > 0 ? `\nFamily Members Registered: ${cleanFamilyMembers.join(", ")}` : "";

	const text = `नमस्ते ${name} जी,

पशुपतिनाथ नर्वे मन्दिरमा तपाईंलाई हार्दिक स्वागत छ! तपाईंको सदस्यता आवेदन सफलतापूर्वक प्राप्त भएको छ र तपाईं हाम्रो साधारण सदस्य (General Member) को रूपमा दर्ता हुनुभएको छ।

तपाईंको सदस्यता आईडी: ${membershipId}${nepaliFamilyText}
कृपया यो आईडी आफ्नो रेकर्डका लागि सुरक्षित राख्नुहोस्।

महत्त्वपूर्ण सूचना (BRREG र अनुदान-योग्य सदस्यता सम्बन्धी):
• तपाईंको नाम आगामी वर्ष हाम्रो अनुदान-योग्य (Grant-Eligible) सदस्यको रूपमा Brønnøysundregistrene (BRREG) मा अपडेट गरिनेछ।
• यदि तपाईं हाल अन्य कुनै मन्दिर वा धार्मिक संस्थाको सदस्य हुनुहुन्छ भने, कृपया तल दिइएको BRREG लिंकमा गई आफ्नो सदस्यता जाँच गर्नुहोस् र डिसेम्बर महिनाभित्र (३१ डिसेम्बर भित्र) उक्त संस्थाबाट आफ्नो सदस्यता हटाउनुहुन विनम्र अनुरोध गर्दछौं।
• BRREG मा सदस्यता जाँच गर्ने लिंक: ${BRREG_MINSIDE_URL}
• अन्य संस्थाबाट सदस्यता हटाउने फारम (PDF): ${cancellationPdfUrl}

आउने चरणहरू:
• तपाईंको आवेदन हाम्रो प्रशासन टोलीद्वारा समीक्षा तथा प्रमाणीकरण गरिनेछ।
• प्रमाणीकरण र स्वीकृति पछि तपाईं सक्रिय सदस्य (Active Member) बन्नुहुनेछ र सदस्य पोर्टल लगइन गर्न पासवर्ड सेट गर्ने इमेल प्राप्त गर्नुहुनेछ।
• तपाईंले मन्दिरका कार्यक्रम र गतिविधिहरूको जानकारी नियमित रूपमा पाउनुहुनेछ।

---

Hello ${name},

Welcome to Pashupatinath Norway Temple! Your membership registration has been successfully received, and you are now registered as a General Member of our community.

Your Membership ID: ${membershipId}${englishFamilyText}
Please save this ID for your records.

Important Notice (BRREG & Grant-Eligible Membership):
• You will be updated in Brønnøysundregistrene (BRREG) as our grant-eligible member next year.
• If you are currently a member of any other temple or religious organization, we kindly request that you check your membership on BRREG using the link below and remove/cancel it within December (by December 31).
• Check your memberships on BRREG: ${BRREG_MINSIDE_URL}
• Membership cancellation form (PDF): ${cancellationPdfUrl}

What Happens Next:
• Your application will be reviewed and verified by our admin team.
• Once verified and approved, you will become an Active Member and receive an email with instructions to set up your password for the member portal.
• You will stay connected with updates about temple events and community programs.

कुनै जिज्ञासा भएमा / If you have any questions: post@nepalihindu.no

धन्यवाद / Best regards,
पशुपतिनाथ नर्वे मन्दिर टोली / Pashupatinath Norway Temple Team`;

	const nepaliFamilyHtml =
		safeFamilyMembers.length > 0
			? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>परिवारका सदस्यहरू दर्ता:</strong> ${safeFamilyMembers.join(", ")}</p>`
			: "";

	const englishFamilyHtml =
		safeFamilyMembers.length > 0
			? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>Family Members Registered:</strong> ${safeFamilyMembers.join(", ")}</p>`
			: "";

	const html = `
			<!DOCTYPE html>
			<html>
			<head>
				<meta charset="UTF-8">
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #1c1917; background-color: #fafaf9; margin: 0; padding: 0; direction: ltr; }
					.container { max-width: 620px; margin: 0 auto; padding: 20px; }
					.card { background: #ffffff; border: 1px solid #e7e5e4; border-radius: 10px; overflow: hidden; }
					.header { background: #991b1b; border-bottom: 3px solid #d97706; color: #ffffff; padding: 28px 24px; text-align: center; }
					.content { padding: 28px 24px; }
					.id-box { background: #f5f5f4; border-left: 4px solid #CC0000; padding: 16px 18px; margin: 18px 0; border-radius: 6px; }
					.notice-box { background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #d97706; padding: 18px; margin: 20px 0; border-radius: 6px; }
					.steps-box { background: #fafaf9; border: 1px solid #e7e5e4; padding: 18px; margin: 18px 0; border-radius: 6px; }
					.button { display: inline-block; background: #CC0000; color: #ffffff !important; padding: 11px 22px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px; margin: 10px 0; }
					.divider { border: 0; border-top: 2px solid #e7e5e4; margin: 28px 0; }
					.footer { text-align: center; margin-top: 18px; color: #78716c; font-size: 12px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="card">
						<div class="header">
							<h1 style="margin: 0; font-size: 22px;">पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!</h1>
							<p style="margin: 6px 0 0 0; font-size: 16px; opacity: 0.95;">Welcome to Pashupatinath Norway Temple!</p>
						</div>
						<div class="content">
							<!-- Devanagari Nepali Section -->
							<p style="margin: 0 0 12px 0;">नमस्ते <strong>${safeName}</strong> जी,</p>
							<p style="margin: 0 0 14px 0;">पशुपतिनाथ नर्वे मन्दिरमा तपाईंलाई हार्दिक स्वागत छ! तपाईंको सदस्यता आवेदन सफलतापूर्वक प्राप्त भएको छ र तपाईं हाम्रो <strong>साधारण सदस्य (General Member)</strong> को रूपमा दर्ता हुनुभएको छ।</p>

							<div class="id-box">
								<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">तपाईंको सदस्यता आईडी (Membership ID)</p>
								<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">${safeMembershipId}</p>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">कृपया यो आईडी आफ्नो रेकर्डका लागि सुरक्षित राख्नुहोस्।</p>
								${nepaliFamilyHtml}
							</div>

							<div class="notice-box">
								<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">महत्त्वपूर्ण सूचना: BRREG र अनुदान-योग्य सदस्यता</h3>
								<p style="margin: 0 0 10px 0; font-size: 14px;">तपाईंको नाम <strong>आगामी वर्ष</strong> हाम्रो <strong>अनुदान-योग्य (Grant-Eligible) सदस्य</strong>को रूपमा <a href="${safeBrregUrl}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> मा अपडेट गरिनेछ।</p>
								<p style="margin: 0 0 12px 0; font-size: 14px;">यदि तपाईं हाल <strong>अन्य कुनै मन्दिर वा धार्मिक संस्थाको सदस्य</strong> हुनुहुन्छ भने, कृपया तल दिइएको BRREG लिंकमा गई आफ्नो सदस्यता जाँच गर्नुहोस् र <strong>डिसेम्बर महिनाभित्र (३१ डिसेम्बर भित्र)</strong> उक्त संस्थाबाट आफ्नो सदस्यता हटाउनुहुन विनम्र अनुरोध गर्दछौं।</p>
								<div style="text-align: center; margin: 12px 0;">
									<a href="${safeBrregUrl}" class="button">BRREG मा सदस्यता जाँच गर्नुहोस्</a>
								</div>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG लिंक: <a href="${safeBrregUrl}" style="color: #991b1b;">${safeBrregUrl}</a></p>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">अन्य संस्थाबाट सदस्यता हटाउने फारम (PDF): <a href="${safeCancellationPdfUrl}" style="color: #991b1b;">${safeCancellationPdfUrl}</a></p>
							</div>

							<div class="steps-box">
								<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">आउने चरणहरू:</h4>
								<ul style="margin: 0; padding-left: 20px; font-size: 14px; color: #44403c;">
									<li style="margin: 6px 0;">तपाईंको आवेदन हाम्रो प्रशासन टोलीद्वारा समीक्षा तथा प्रमाणीकरण गरिनेछ।</li>
									<li style="margin: 6px 0;">प्रमाणीकरण र स्वीकृति पछि तपाईं सक्रिय सदस्य (Active Member) बन्नुहुनेछ र सदस्य पोर्टलमा लगइन गर्न पासवर्ड सेट गर्ने इमेल प्राप्त गर्नुहुनेछ।</li>
									<li style="margin: 6px 0;">मन्दिरका कार्यक्रम तथा गतिविधिहरूको जानकारी नियमित रूपमा पाउनुहुनेछ।</li>
								</ul>
							</div>

							<hr class="divider" />

							<!-- English Section -->
							<p style="margin: 0 0 12px 0;">Hello <strong>${safeName}</strong>,</p>
							<p style="margin: 0 0 14px 0;">Welcome to Pashupatinath Norway Temple! Your membership registration has been successfully received, and you are now registered as a <strong>General Member</strong> of our community.</p>

							<div class="id-box">
								<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">Your Membership ID</p>
								<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">${safeMembershipId}</p>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">Please keep this ID for your records.</p>
								${englishFamilyHtml}
							</div>

							<div class="notice-box">
								<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">Important Notice: BRREG &amp; Grant-Eligible Membership</h3>
								<p style="margin: 0 0 10px 0; font-size: 14px;">You will be updated in <a href="${safeBrregUrl}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> as our <strong>grant-eligible member next year</strong>.</p>
								<p style="margin: 0 0 12px 0; font-size: 14px;">If you are currently a member of <strong>any other temple or religious organization</strong>, we kindly request that you check your existing memberships on BRREG using the link below and remove/cancel it <strong>within December (by December 31)</strong>.</p>
								<div style="text-align: center; margin: 12px 0;">
									<a href="${safeBrregUrl}" class="button">Check Your Membership on BRREG</a>
								</div>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG Link: <a href="${safeBrregUrl}" style="color: #991b1b;">${safeBrregUrl}</a></p>
								<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">Cancellation Form (PDF): <a href="${safeCancellationPdfUrl}" style="color: #991b1b;">${safeCancellationPdfUrl}</a></p>
							</div>

							<div class="steps-box">
								<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">What Happens Next:</h4>
								<ul style="margin: 0; padding-left: 20px; font-size: 14px; color: #44403c;">
									<li style="margin: 6px 0;">Your application will be reviewed and verified by our admin team.</li>
									<li style="margin: 6px 0;">Once verified and approved, you will become an Active Member and receive an email to set up your password for the member portal.</li>
									<li style="margin: 6px 0;">You will stay connected with updates about temple events and community programs.</li>
								</ul>
							</div>

							<p style="margin: 20px 0 8px 0; font-size: 14px; color: #44403c;">
								कुनै जिज्ञासा भएमा / If you have any questions, contact us at <a href="mailto:post@nepalihindu.no" style="color: #991b1b;">post@nepalihindu.no</a>.
							</p>
							<p style="margin: 12px 0 0 0; font-size: 14px;">
								धन्यवाद / Best regards,<br>
								<strong>पशुपतिनाथ नर्वे मन्दिर टोली / Pashupatinath Norway Temple Team</strong>
							</p>
						</div>
					</div>
					<div class="footer">
						<p>यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्। / This is an automated email. Please do not reply.</p>
					</div>
				</div>
			</body>
			</html>
		`;

	return { subject, text, html };
}
