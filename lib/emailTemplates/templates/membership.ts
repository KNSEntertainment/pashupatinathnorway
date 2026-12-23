import type { EmailTemplateDefinition } from "../types";

export const MEMBERSHIP_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	{
		key: "general_member_welcome",
		category: "membership",
		name: "General Member Welcome (Bilingual)",
		description: "Sent immediately in Nepali + English when a new member submits the membership form, including BRREG notice.",
		recipientType: "Member",
		language: "Bilingual",
		shellVariant: "card_stone",
		maxWidth: 620,
		hasHeader: true,
		hasFooter: true,
		headerTitle: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!",
		headerSubtitle: "Welcome to Pashupatinath Norway Temple!",
		headerBackground: "#991b1b",
		headerTextColor: "#ffffff",
		headerBorderBottom: "3px solid #d97706",
		headerPadding: "28px 24px",
		subject: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ - सदस्यता दर्ता सफल | Welcome to Pashupatinath Norway Temple",
		bodyHtml: `<p>नमस्ते <strong>{{name}}</strong> जी,</p>
<p>पशुपतिनाथ नर्वे मन्दिरमा तपाईंलाई हार्दिक स्वागत छ! तपाईंको सदस्यता आवेदन सफलतापूर्वक प्राप्त भएको छ र तपाईं हाम्रो <strong>साधारण सदस्य (General Member)</strong> को रूपमा दर्ता हुनुभएको छ।</p>
<div class="id-box">
	<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">तपाईंको सदस्यता आईडी (Membership ID)</p>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">{{membershipId}}</p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">कृपया यो आईडी आफ्नो रेकर्डका लागि सुरक्षित राख्नुहोस्।</p>
	{{nepali_family_block}}
</div>
<div class="notice-box">
	<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">महत्त्वपूर्ण सूचना: BRREG र अनुदान-योग्य सदस्यता</h3>
	<p style="margin: 0 0 10px 0; font-size: 14px;">तपाईंको नाम <strong>आगामी वर्ष</strong> हाम्रो <strong>अनुदान-योग्य (Grant-Eligible) सदस्य</strong>को रूपमा <a href="{{brregUrl}}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> मा अपडेट गरिनेछ।</p>
	<p style="margin: 0 0 12px 0; font-size: 14px;">यदि तपाईं हाल <strong>अन्य कुनै मन्दिर वा धार्मिक संस्थाको सदस्य</strong> हुनुहुन्छ भने, कृपया तल दिइएको BRREG लिंकमा गई आफ्नो सदस्यता जाँच गर्नुहोस् र <strong>डिसेम्बर महिनाभित्र (३१ डिसेम्बर भित्र)</strong> उक्त संस्थाबाट आफ्नो सदस्यता हटाउनुहुन विनम्र अनुरोध गर्दछौं।</p>
	<div style="text-align: center; margin: 12px 0;">
		<a href="{{brregUrl}}" class="button">BRREG मा सदस्यता जाँच गर्नुहोस्</a>
	</div>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG लिंक: <a href="{{brregUrl}}" style="color: #991b1b;">{{brregUrl}}</a></p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">अन्य संस्थाबाट सदस्यता हटाउने फारम (PDF): <a href="{{cancellationPdfUrl}}" style="color: #991b1b;">{{cancellationPdfUrl}}</a></p>
</div>
<div class="steps-box">
	<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">आउने चरणहरू:</h4>
	<ul>
		<li>तपाईंको आवेदन हाम्रो प्रशासन टोलीद्वारा समीक्षा तथा प्रमाणीकरण गरिनेछ।</li>
		<li>प्रमाणीकरण र स्वीकृति पछि तपाईं सक्रिय सदस्य (Active Member) बन्नुहुनेछ र सदस्य पोर्टलमा लगइन गर्न पासवर्ड सेट गर्ने इमेल प्राप्त गर्नुहुनेछ।</li>
		<li>मन्दिरका कार्यक्रम तथा गतिविधिहरूको जानकारी नियमित रूपमा पाउनुहुनेछ।</li>
	</ul>
</div>
<hr />
<p>Hello <strong>{{name}}</strong>,</p>
<p>Welcome to Pashupatinath Norway Temple! Your membership registration has been successfully received, and you are now registered as a <strong>General Member</strong> of our community.</p>
<div class="id-box">
	<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">Your Membership ID</p>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">{{membershipId}}</p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">Please keep this ID for your records.</p>
	{{english_family_block}}
</div>
<div class="notice-box">
	<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">Important Notice: BRREG &amp; Grant-Eligible Membership</h3>
	<p style="margin: 0 0 10px 0; font-size: 14px;">You will be updated in <a href="{{brregUrl}}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> as our <strong>grant-eligible member next year</strong>.</p>
	<p style="margin: 0 0 12px 0; font-size: 14px;">If you are currently a member of <strong>any other temple or religious organization</strong>, we kindly request that you check your existing memberships on BRREG using the link below and remove/cancel it <strong>within December (by December 31)</strong>.</p>
	<div style="text-align: center; margin: 12px 0;">
		<a href="{{brregUrl}}" class="button">Check Your Membership on BRREG</a>
	</div>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG Link: <a href="{{brregUrl}}" style="color: #991b1b;">{{brregUrl}}</a></p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">Cancellation Form (PDF): <a href="{{cancellationPdfUrl}}" style="color: #991b1b;">{{cancellationPdfUrl}}</a></p>
</div>
<div class="steps-box">
	<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">What Happens Next:</h4>
	<ul>
		<li>Your application will be reviewed and verified by our admin team.</li>
		<li>Once verified and approved, you will become an Active Member and receive an email to set up your password for the member portal.</li>
		<li>You will stay connected with updates about temple events and community programs.</li>
	</ul>
</div>
<p style="margin-top: 20px;">कुनै जिज्ञासा भएमा / If you have any questions, contact us at <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a>.</p>
<p>धन्यवाद / Best regards,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली / Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्। / This is an automated email. Please do not reply.",
		translations: {
			en: {
				subject: "Welcome to Pashupatinath Norway Temple - Registration Received",
				headerTitle: "Welcome to Pashupatinath Norway Temple!",
				headerSubtitle: "Your General Membership is registered",
				bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Welcome to Pashupatinath Norway Temple! Your membership registration has been successfully received, and you are now registered as a <strong>General Member</strong> of our community.</p>
<div class="id-box">
	<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">Your Membership ID</p>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">{{membershipId}}</p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">Please keep this ID for your records.</p>
	{{english_family_block}}
</div>
<div class="notice-box">
	<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">Important Notice: BRREG &amp; Grant-Eligible Membership</h3>
	<p style="margin: 0 0 10px 0; font-size: 14px;">You will be updated in <a href="{{brregUrl}}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> as our <strong>grant-eligible member next year</strong>.</p>
	<p style="margin: 0 0 12px 0; font-size: 14px;">If you are currently a member of <strong>any other temple or religious organization</strong>, we kindly request that you check your existing memberships on BRREG using the link below and remove/cancel it <strong>within December (by December 31)</strong>.</p>
	<div style="text-align: center; margin: 12px 0;">
		<a href="{{brregUrl}}" class="button">Check Your Membership on BRREG</a>
	</div>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG Link: <a href="{{brregUrl}}" style="color: #991b1b;">{{brregUrl}}</a></p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">Cancellation Form (PDF): <a href="{{cancellationPdfUrl}}" style="color: #991b1b;">{{cancellationPdfUrl}}</a></p>
</div>
<div class="steps-box">
	<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">What Happens Next:</h4>
	<ul>
		<li>Your application will be reviewed and verified by our admin team.</li>
		<li>Once verified and approved, you will become an Active Member and receive an email to set up your password for the member portal.</li>
		<li>You will stay connected with updates about temple events and community programs.</li>
	</ul>
</div>
<p style="margin-top: 20px;">If you have any questions, contact us at <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a>.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
				footerText: "This is an automated email. Please do not reply.",
			},
			ne: {
				subject: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ - सदस्यता दर्ता सफल",
				headerTitle: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!",
				headerSubtitle: "तपाईंको साधारण सदस्यता दर्ता भएको छ",
				bodyHtml: `<p>नमस्ते <strong>{{name}}</strong> जी,</p>
<p>पशुपतिनाथ नर्वे मन्दिरमा तपाईंलाई हार्दिक स्वागत छ! तपाईंको सदस्यता आवेदन सफलतापूर्वक प्राप्त भएको छ र तपाईं हाम्रो <strong>साधारण सदस्य (General Member)</strong> को रूपमा दर्ता हुनुभएको छ।</p>
<div class="id-box">
	<p style="margin: 0 0 4px 0; font-size: 13px; font-weight: bold; color: #991b1b;">तपाईंको सदस्यता आईडी</p>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace; color: #1c1917;">{{membershipId}}</p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e;">कृपया यो आईडी आफ्नो रेकर्डका लागि सुरक्षित राख्नुहोस्।</p>
	{{nepali_family_block}}
</div>
<div class="notice-box">
	<h3 style="margin: 0 0 10px 0; font-size: 16px; color: #92400e;">महत्त्वपूर्ण सूचना: BRREG र अनुदान-योग्य सदस्यता</h3>
	<p style="margin: 0 0 10px 0; font-size: 14px;">तपाईंको नाम <strong>आगामी वर्ष</strong> हाम्रो <strong>अनुदान-योग्य सदस्य</strong>को रूपमा <a href="{{brregUrl}}" style="color: #991b1b; font-weight: bold; text-decoration: underline;">Brønnøysundregistrene (BRREG)</a> मा अपडेट गरिनेछ।</p>
	<p style="margin: 0 0 12px 0; font-size: 14px;">यदि तपाईं हाल <strong>अन्य कुनै मन्दिर वा धार्मिक संस्थाको सदस्य</strong> हुनुहुन्छ भने, कृपया तल दिइएको BRREG लिंकमा गई आफ्नो सदस्यता जाँच गर्नुहोस् र <strong>डिसेम्बर महिनाभित्र (३१ डिसेम्बर भित्र)</strong> उक्त संस्थाबाट आफ्नो सदस्यता हटाउनुहुन विनम्र अनुरोध गर्दछौं।</p>
	<div style="text-align: center; margin: 12px 0;">
		<a href="{{brregUrl}}" class="button">BRREG मा सदस्यता जाँच गर्नुहोस्</a>
	</div>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">BRREG लिंक: <a href="{{brregUrl}}" style="color: #991b1b;">{{brregUrl}}</a></p>
	<p style="margin: 6px 0 0 0; font-size: 13px; color: #57534e; word-break: break-all;">अन्य संस्थाबाट सदस्यता हटाउने फारम (PDF): <a href="{{cancellationPdfUrl}}" style="color: #991b1b;">{{cancellationPdfUrl}}</a></p>
</div>
<div class="steps-box">
	<h4 style="margin: 0 0 10px 0; font-size: 15px; color: #1c1917;">आउने चरणहरू:</h4>
	<ul>
		<li>तपाईंको आवेदन हाम्रो प्रशासन टोलीद्वारा समीक्षा तथा प्रमाणीकरण गरिनेछ।</li>
		<li>प्रमाणीकरण र स्वीकृति पछि तपाईं सक्रिय सदस्य बन्नुहुनेछ र सदस्य पोर्टलमा लगइन गर्न पासवर्ड सेट गर्ने इमेल प्राप्त गर्नुहुनेछ।</li>
		<li>मन्दिरका कार्यक्रम तथा गतिविधिहरूको जानकारी नियमित रूपमा पाउनुहुनेछ।</li>
	</ul>
</div>
<p style="margin-top: 20px;">कुनै जिज्ञासा भएमा <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a> मा सम्पर्क गर्नुहोस्।</p>
<p>धन्यवाद,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्।",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Sita Sharma" },
			{ key: "membershipId", label: "Membership ID", sampleValue: "PNT-2026-0042" },
			{ key: "brregUrl", label: "BRREG Portal URL", sampleValue: "https://person.brreg.no/en/minside/tros-og-livssyn" },
			{ key: "cancellationPdfUrl", label: "Cancellation PDF URL", sampleValue: "https://nepalihindu.no/utmeldingsblankett-juli2006.pdf" },
			{ key: "nepali_family_block", label: "Nepali Family Block", sampleValue: "", isBlock: true, description: "Shown when family members are registered" },
			{ key: "english_family_block", label: "English Family Block", sampleValue: "", isBlock: true, description: "Shown when family members are registered" },
		],
		sampleBlocks: {
			nepali_family_block: `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>परिवारका सदस्यहरू दर्ता:</strong> Aarav Sharma, Maya Sharma</p>`,
			english_family_block: `<p style="margin: 8px 0 0 0; font-size: 14px; color: #44403c;"><strong>Family Members Registered:</strong> Aarav Sharma, Maya Sharma</p>`,
		},
	},
	{
		key: "children_member_welcome",
		category: "membership",
		name: "Children Member Welcome (Under 15)",
		description: "Sent when a child under 15 is registered and approved under Children Membership.",
		recipientType: "Member",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Welcome to Pashupatinath Norway Temple!",
		headerSubtitle: "Children Membership Registered",
		headerBackground: "linear-gradient(135deg, #ec4899 0%, #f97316 100%)",
		headerTextColor: "#ffffff",
		subject: "Welcome to Pashupatinath Norway Temple - Children Membership Registered",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Welcome to Pashupatinath Norway Temple! Your <strong>Children Membership</strong> (for members under 15) has been registered and approved.</p>
<div style="background: #fdf2f8; border-left: 4px solid #ec4899; padding: 20px; margin: 20px 0; border-radius: 5px;">
	<h3 style="margin: 0 0 10px 0; color: #be185d;">Your Membership ID</h3>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace;">{{membershipId}}</p>
</div>
<p>When you turn <strong>15 years old</strong>, the system will automatically promote your membership and send an email with instructions to set up your own personal email and password for your member portal.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		translations: {
			ne: {
				subject: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ - बाल सदस्यता दर्ता",
				headerTitle: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!",
				headerSubtitle: "बाल सदस्यता दर्ता भएको छ",
				bodyHtml: `<p>नमस्ते <strong>{{name}}</strong>,</p>
<p>पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ! तपाईंको <strong>बाल सदस्यता</strong> (१५ वर्ष मुनिका सदस्यहरूको लागि) दर्ता र स्वीकृत भएको छ।</p>
<div style="background: #fdf2f8; border-left: 4px solid #ec4899; padding: 20px; margin: 20px 0; border-radius: 5px;">
	<h3 style="margin: 0 0 10px 0; color: #be185d;">तपाईंको सदस्यता आईडी</h3>
	<p style="margin: 0; font-size: 18px; font-weight: bold; font-family: monospace;">{{membershipId}}</p>
</div>
<p>तपाईं <strong>१५ वर्ष</strong> पुग्नुभएपछि प्रणालीले स्वतः तपाईंको सदस्यता पदोन्नति गरी व्यक्तिगत इमेल र पासवर्ड सेट गर्ने निर्देशन पठाउनेछ।</p>
<p>सादर,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्।",
			},
		},
		variables: [
			{ key: "name", label: "Child Name", sampleValue: "Aarav Sharma" },
			{ key: "membershipId", label: "Membership ID", sampleValue: "PNT-2026-0118" },
		],
	},
	{
		key: "age_15_promotion_active",
		category: "membership",
		name: "Age-15 Promotion (Active Member)",
		description: "Sent automatically when a verified child member turns 15 and is promoted directly to Active Member.",
		recipientType: "Member",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎉 Congratulations on Turning 15!",
		headerSubtitle: "Your Membership Has Been Promoted",
		headerBackground: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
		headerTextColor: "#ffffff",
		subject: "Congratulations on Turning 15! Your Membership is Now Active - Pashupatinath Norway Temple",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Happy 15th birthday! Your Children Membership (ID: <code>{{membershipId}}</code>) with Pashupatinath Norway Temple has been automatically promoted to <strong>Active Member</strong>.</p>
<div class="box">
	<p style="margin: 0;"><strong>Next Step: Set Up Your Email &amp; Password</strong></p>
	<p style="margin: 8px 0 0 0;">{{emailPromptText}}</p>
</div>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #059669;">Set Up Email &amp; Password</a>
</div>
<p style="background: #f9fafb; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
<p><strong>Note:</strong> This link is valid for 7 days.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		translations: {
			ne: {
				subject: "१५ वर्ष पुग्नुभएकोमा बधाई छ! तपाईंको सदस्यता अब सक्रिय छ - पशुपतिनाथ नर्वे मन्दिर",
				headerTitle: "🎉 १५ वर्ष पुग्नुभएकोमा बधाई छ!",
				headerSubtitle: "तपाईंको सदस्यता पदोन्नति भएको छ",
				bodyHtml: `<p>नमस्ते <strong>{{name}}</strong> जी,</p>
<p>१५ औं जन्मदिनको हार्दिक शुभकामना! पशुपतिनाथ नर्वे मन्दिरमा तपाईंको बाल सदस्यता (ID: <code>{{membershipId}}</code>) स्वतः <strong>सक्रिय सदस्य (Active Member)</strong> मा पदोन्नति भएको छ।</p>
<div class="box">
	<p style="margin: 0;"><strong>अर्को चरण: आफ्नो इमेल र पासवर्ड सेट गर्नुहोस्</strong></p>
	<p style="margin: 8px 0 0 0;">{{emailPromptText}}</p>
</div>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #059669;">इमेल र पासवर्ड सेट गर्नुहोस्</a>
</div>
<p style="background: #f9fafb; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
<p><strong>नोट:</strong> यो लिंक ७ दिनको लागि मान्य छ।</p>
<p>सादर,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्।",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Aarav Sharma" },
			{ key: "membershipId", label: "Membership ID", sampleValue: "PNT-2026-0118" },
			{ key: "emailPromptText", label: "Email Setup Instruction", sampleValue: "Because your account currently shares a family email address, you will be asked to enter your own personal email address and create a password." },
			{ key: "setupUrl", label: "Password Setup URL", sampleValue: "https://nepalihindu.no/en/set-password?token=sample-token" },
		],
	},
	{
		key: "age_15_promotion_general",
		category: "membership",
		name: "Age-15 Promotion (General Review)",
		description: "Sent when an unverified child member turns 15 and moves to General Member pending verification.",
		recipientType: "Member",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎉 Congratulations on Turning 15!",
		headerSubtitle: "Your Membership Has Been Promoted",
		headerBackground: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
		headerTextColor: "#ffffff",
		subject: "Congratulations on Turning 15! Membership Promoted to General Member - Pashupatinath Norway Temple",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Happy 15th birthday! Your Children Membership (ID: <code>{{membershipId}}</code>) with Pashupatinath Norway Temple has been automatically promoted to <strong>General Member</strong>.</p>
<div class="box">
	<p style="margin: 0;"><strong>What Happens Next?</strong></p>
	<p style="margin: 8px 0 0 0;">Your membership is now in review/verification to become an <strong>Active Member</strong>. Once approved, you will receive an email inviting you to set up your own email and password for the member portal.</p>
</div>
<p>If your profile currently uses a parent or guardian's email address and you would like to update it to your own email, please contact us at <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a>.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		translations: {
			ne: {
				subject: "१५ वर्ष पुग्नुभएकोमा बधाई छ! साधारण सदस्यमा पदोन्नति - पशुपतिनाथ नर्वे मन्दिर",
				headerTitle: "🎉 १५ वर्ष पुग्नुभएकोमा बधाई छ!",
				headerSubtitle: "तपाईंको सदस्यता पदोन्नति भएको छ",
				bodyHtml: `<p>नमस्ते <strong>{{name}}</strong> जी,</p>
<p>१५ औं जन्मदिनको हार्दिक शुभकामना! पशुपतिनाथ नर्वे मन्दिरमा तपाईंको बाल सदस्यता (ID: <code>{{membershipId}}</code>) स्वतः <strong>साधारण सदस्य (General Member)</strong> मा पदोन्नति भएको छ।</p>
<div class="box">
	<p style="margin: 0;"><strong>अब के हुन्छ?</strong></p>
	<p style="margin: 8px 0 0 0;">तपाईंको सदस्यता <strong>सक्रिय सदस्य (Active Member)</strong> बन्नको लागि समीक्षा/प्रमाणीकरण प्रक्रियामा छ। स्वीकृत भएपछि तपाईंले सदस्य पोर्टलको लागि आफ्नो इमेल र पासवर्ड सेट गर्ने इमेल प्राप्त गर्नुहुनेछ।</p>
</div>
<p>यदि तपाईंको प्रोफाइलमा हाल अभिभावकको इमेल छ र आफ्नो व्यक्तिगत इमेल राख्न चाहनुहुन्छ भने कृपया <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a> मा सम्पर्क गर्नुहोस्।</p>
<p>सादर,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ नदिनुहोस्।",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Aarav Sharma" },
			{ key: "membershipId", label: "Membership ID", sampleValue: "PNT-2026-0118" },
		],
	},
	{
		key: "active_member_approval_en",
		category: "membership",
		name: "Active Member Approval (English)",
		description: "Sent in English when an admin approves a member as an Active Member with password setup link.",
		recipientType: "Member",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎉 Congratulations!",
		headerSubtitle: "You are now an Active Member!",
		headerBackground: "linear-gradient(135deg, #CC0000 0%, #E32636 100%)",
		headerTextColor: "#ffffff",
		subject: "Congratulations! You are now an Active Member - Pashupatinath Norway Temple",
		bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Congratulations! Your membership has been approved and you are now an <strong style="color: #CC0000;">Active Member</strong> of Pashupatinath Norway Temple!</p>
{{family_members_block}}
<p>To access your member dashboard and start enjoying your Active Member benefits, please set your password:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button">Set Your Password</a>
</div>
<p>Or copy and paste this link in your browser:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
<p><strong>Note:</strong> This link is valid for 24 hours. If it expires, please contact our support team.</p>
<div class="benefits-list">
	<h4 style="margin: 0 0 12px 0;">🌟 Active Member Benefits:</h4>
	<ul>
		<li><strong>Member Dashboard</strong> — Access your personal member dashboard</li>
		<li><strong>Events &amp; Programs</strong> — Participate in temple events and cultural programs</li>
		<li><strong>Temple Construction</strong> — Contribute to our temple construction mission</li>
		<li><strong>Community Connection</strong> — Connect with fellow Nepalese community members</li>
		<li><strong>Voting Rights</strong> — Vote in community decisions</li>
		<li><strong>Exclusive Resources</strong> — Access exclusive member resources</li>
	</ul>
</div>
<p>We are thrilled to have you as an Active Member of our sacred mission to build the first Nepali Hindu temple in Norway and unite our community.</p>
<p>If you have any questions, feel free to reach out to us.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please do not reply to this message.",
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Ram Adhikari" },
			{ key: "setupUrl", label: "Password Setup URL", sampleValue: "https://nepalihindu.no/en/set-password?token=sample-token" },
			{ key: "family_members_block", label: "Family Members Block", sampleValue: "", isBlock: true, description: "Auto-shown when family members are registered" },
		],
		sampleBlocks: {
			family_members_block: `<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 16px 20px; margin: 20px 0; border-radius: 5px; border-top: 1px solid #f5f5f4; border-right: 1px solid #f5f5f4; border-bottom: 1px solid #f5f5f4;">
	<h3 style="margin: 0 0 6px 0; color: #CC0000; font-size: 15px;">Family Members Registered</h3>
	<p style="margin: 0; font-weight: bold;">Sita Adhikari, Maya Adhikari</p>
</div>`,
		},
	},
	{
		key: "active_member_approval_ne",
		category: "membership",
		name: "Active Member Approval (Nepali)",
		description: "Sent in Nepali when an admin approves a member as an Active Member with password setup link.",
		recipientType: "Member",
		language: "Nepali",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎉 बधाई छ!",
		headerSubtitle: "तपाईं अब सक्रिय सदस्य हुनुहुन्छ!",
		headerBackground: "linear-gradient(135deg, #CC0000 0%, #E32636 100%)",
		headerTextColor: "#ffffff",
		subject: "बधाई छ! तपाईं अब सक्रिय सदस्य हुनुहुन्छ - पशुपतिनाथ नर्वे मन्दिर",
		bodyHtml: `<p>नमस्ते <strong>{{name}}</strong>,</p>
<p>बधाई छ! तपाईंको सदस्यता स्वीकृत भएको छ र तपाईं अब पशुपतिनाथ नर्वे मन्दिरको <strong style="color: #CC0000;">सक्रिय सदस्य</strong> हुनुहुन्छ!</p>
{{family_members_block}}
<p>आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्न र सक्रिय सदस्य सुविधाहरू आनन्द लिन आफ्नो पासवर्ड सेट गर्नुहोस्:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button">आफ्नो पासवर्ड सेट गर्नुहोस्</a>
</div>
<p>वा यो लिंक आफ्नो ब्राउजरमा कपी गर्नुहोस्:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
<p><strong>नोट:</strong> यो लिंक २४ घण्टाको लागि मान्य छ। यो समय सकिएमा, कृपया हाम्रो समर्थन टोलीलाई सम्पर्क गर्नुहोस्।</p>
<div class="benefits-list">
	<h4 style="margin: 0 0 12px 0;">🌟 सक्रिय सदस्य सुविधाहरू:</h4>
	<ul>
		<li><strong>सदस्य ड्यासबोर्ड</strong> — आफ्नो व्यक्तिगत सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्</li>
		<li><strong>कार्यक्रमहरू</strong> — मन्दिर कार्यक्रमहरू र सांस्कृतिक कार्यक्रमहरूमा सहभागी हुनुहोस्</li>
		<li><strong>मन्दिर निर्माण</strong> — हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्</li>
		<li><strong>समुदाय जडान</strong> — अन्य नेपाली समुदायका सदस्यहरूसँग जोडिनुहोस्</li>
		<li><strong>मतदान अधिकार</strong> — समुदाय निर्णयहरूमा मतदान गर्नुहोस्</li>
		<li><strong>विशेष स्रोतहरू</strong> — विशेष सदस्य स्रोतहरू पहुँच गर्नुहोस्</li>
	</ul>
</div>
<p>हामी नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने पवित्र मिशनको सक्रिय सदस्यको रूपमा तपाईंलाई पाएर धेरै खुशी छौं।</p>
<p>यदि तपाईंसँग कुनै प्रश्नहरू छन् भने, कृपया हामीलाई सम्पर्क गर्नुहोस्।</p>
<p>शुभकामना,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
		footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।",
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "राम अधिकारी" },
			{ key: "setupUrl", label: "Password Setup URL", sampleValue: "https://nepalihindu.no/ne/set-password?token=sample-token" },
			{ key: "family_members_block", label: "Family Members Block", sampleValue: "", isBlock: true, description: "Auto-shown when family members are registered" },
		],
		sampleBlocks: {
			family_members_block: `<div style="background: #ffffff; border-left: 4px solid #CC0000; padding: 16px 20px; margin: 20px 0; border-radius: 5px; border-top: 1px solid #f5f5f4; border-right: 1px solid #f5f5f4; border-bottom: 1px solid #f5f5f4;">
	<h3 style="margin: 0 0 6px 0; color: #CC0000; font-size: 15px;">परिवारका सदस्यहरू दर्ता</h3>
	<p style="margin: 0; font-weight: bold;">सीता अधिकारी, माया अधिकारी</p>
</div>`,
		},
	},
	{
		key: "brreg_verification_followup",
		category: "membership",
		name: "BRREG Verification Follow-up (Bilingual)",
		description: "Sent when one or more members are flagged or rejected during BRREG verification.",
		recipientType: "Member",
		language: "Bilingual",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "📋 BRREG प्रमाणीकरण आवश्यक",
		headerSubtitle: "Membership Verification Follow-up Required",
		headerBackground: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
		headerTextColor: "#ffffff",
		subject: "पशुपतिनाथ नर्वे मन्दिर - BRREG सदस्यता प्रमाणीकरण आवश्यक / BRREG Membership Verification Follow-up",
		bodyHtml: `<p>नमस्ते / Hello <strong>{{name}}</strong>,</p>
{{members_list_block}}
<p><strong>यो सामान्यतया दुई कारणले हुन्छ / Common reasons:</strong></p>
<ul>
	<li>व्यक्तिगत नम्बर वा D-नम्बर गलत हुनु (Invalid personal number or D-number)</li>
	<li>अन्य धार्मिक संस्थामा पहिले नै सदस्यता हुनु (Already registered with another religious organization)</li>
</ul>
<p><strong>कृपया निम्न कदम चाल्नुहोस् / Next steps:</strong></p>
<ol>
	<li>अन्य संस्थामा तपाईंको सदस्यता हेर्नुहोस् (Check existing memberships): <a href="{{brregMinsideUrl}}">{{brregMinsideUrl}}</a></li>
	<li>अन्य संस्थाबाट सदस्यता रद्द गर्न फारम (Download cancellation form PDF): <a href="{{cancellationPdfUrl}}">{{cancellationPdfUrl}}</a></li>
	{{child_phone_notice_block}}
	<li>यदि व्यक्तिगत नम्बर सच्याउनु पर्ने भएमा <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a> मा सम्पर्क गर्नुहोस्।</li>
</ol>
<p>शुभकामना / Best regards,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली / Pashupatinath Norway Temple Team</strong></p>`,
		footerText: "This is an automated email. Please contact post@nepalihindu.no if you need assistance.",
		translations: {
			en: {
				subject: "Action Required: BRREG Membership Verification Follow-up - Pashupatinath Norway Temple",
				headerTitle: "📋 BRREG Verification Required",
				headerSubtitle: "Membership Verification Follow-up",
				bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
{{members_list_block}}
<p><strong>Common reasons:</strong></p>
<ul>
	<li>Invalid personal number or D-number</li>
	<li>Already registered with another religious organization</li>
</ul>
<p><strong>Next steps:</strong></p>
<ol>
	<li>Check existing memberships on BRREG: <a href="{{brregMinsideUrl}}">{{brregMinsideUrl}}</a></li>
	<li>Download the cancellation form (PDF): <a href="{{cancellationPdfUrl}}">{{cancellationPdfUrl}}</a></li>
	{{child_phone_notice_block}}
	<li>If your personal number needs to be corrected, contact <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a>.</li>
</ol>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
				footerText: "This is an automated email. Please contact post@nepalihindu.no if you need assistance.",
			},
			ne: {
				subject: "पशुपतिनाथ नर्वे मन्दिर - BRREG सदस्यता प्रमाणीकरण आवश्यक",
				headerTitle: "📋 BRREG प्रमाणीकरण आवश्यक",
				headerSubtitle: "सदस्यता प्रमाणीकरणमा थप जानकारी चाहिन्छ",
				bodyHtml: `<p>नमस्ते <strong>{{name}}</strong> जी,</p>
{{members_list_block}}
<p><strong>यो सामान्यतया दुई कारणले हुन्छ:</strong></p>
<ul>
	<li>व्यक्तिगत नम्बर वा D-नम्बर गलत हुनु</li>
	<li>अन्य धार्मिक संस्थामा पहिले नै सदस्यता दर्ता हुनु</li>
</ul>
<p><strong>कृपया निम्न कदम चाल्नुहोस्:</strong></p>
<ol>
	<li>अन्य संस्थामा तपाईंको सदस्यता हेर्नुहोस्: <a href="{{brregMinsideUrl}}">{{brregMinsideUrl}}</a></li>
	<li>अन्य संस्थाबाट सदस्यता रद्द गर्न फारम (PDF): <a href="{{cancellationPdfUrl}}">{{cancellationPdfUrl}}</a></li>
	{{child_phone_notice_block}}
	<li>यदि व्यक्तिगत नम्बर सच्याउनु पर्ने भएमा <a href="mailto:post@nepalihindu.no">post@nepalihindu.no</a> मा सम्पर्क गर्नुहोस्।</li>
</ol>
<p>शुभकामना,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो एक स्वचालित इमेल हो। सहायताका लागि post@nepalihindu.no मा सम्पर्क गर्नुहोस्।",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "Hari Bahadur Thapa" },
			{ key: "brregMinsideUrl", label: "BRREG Minside URL", sampleValue: "https://person.brreg.no/en/minside/tros-og-livssyn" },
			{ key: "cancellationPdfUrl", label: "Cancellation PDF URL", sampleValue: "https://nepalihindu.no/utmeldingsblankett-juli2006.pdf" },
			{ key: "members_list_block", label: "Flagged Members Block", sampleValue: "", isBlock: true, description: "Auto-generated list of flagged/rejected members" },
			{ key: "child_phone_notice_block", label: "Children BRREG Phone Notice", sampleValue: "", isBlock: true, description: "Shown automatically if a child member is flagged" },
		],
		sampleBlocks: {
			members_list_block: `<div class="warning-box">
	<h3 style="margin: 0 0 10px 0; color: #b45309;">⚠️ BRREG बाट अस्वीकृत / Flagged by BRREG</h3>
	<ul style="margin: 0; padding-left: 20px;">
		<li style="margin: 8px 0;"><strong>Hari Bahadur Thapa</strong> (<code>120390*****</code>)<br /><span style="color:#b45309;font-size:13px;">Already registered in another religious community</span></li>
		<li style="margin: 8px 0;"><strong>Nisha Thapa</strong> <span style="background:#fce7f3;color:#9d174d;padding:1px 6px;border-radius:4px;font-size:11px;">Children</span> (<code>150516*****</code>)</li>
	</ul>
</div>`,
			child_phone_notice_block: `<li style="margin: 8px 0;">बालबालिका कुन संस्थामा आबद्ध छन् भनेर बुझ्न (For children under 15, Minside only shows adults — call BRREG): <strong>+47 75 00 75 00</strong> (Mon–Fri 09:00–12:00)</li>`,
		},
	},
	{
		key: "brreg_verification_approval",
		category: "membership",
		name: "BRREG / Oslo Verification Approval (Nepali)",
		description: "Sent in Nepali once BRREG verification succeeds, with password setup button.",
		recipientType: "Member",
		language: "Nepali",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎉 बधाई छ! प्रमाणीकरण पूर्ण",
		headerSubtitle: "ओस्लो कम्युन द्वारा स्वीकृत",
		headerBackground: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
		headerTextColor: "#ffffff",
		subject: "बधाई छ! ओस्लो कम्युन द्वारा प्रमाणीकरण पूर्ण - पशुपतिनाथ नर्वे मन्दिर",
		bodyHtml: `<p>नमस्ते <strong>{{name}}</strong>,</p>
<p>बधाई छ! ओस्लो कम्युन द्वारा तपाईंको सदस्यता प्रमाणीकरण पूर्ण भएको छ र तपाईंको सदस्यता स्वीकृत भएको छ।</p>
<div class="success-box">
	<h3 style="margin: 0 0 10px 0; color: #059669;">✅ प्रमाणीकरण सफल</h3>
	<p style="margin: 0;">तपाईं अब आधिकारिक रूपमा पशुपतिनाथ नर्वे मन्दिरको सदस्य हुनुहुन्छ! हामी तपाईंलाई हाम्रो समुदायमा स्वागत गर्दछौं।</p>
</div>
<p><strong>आफ्नो खाता सुरु गर्नुहोस्:</strong></p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #10b981;">पासवर्ड सेट गर्नुहोस्</a>
</div>
<p style="text-align: center; color: #666; font-size: 14px;">यो लिंक २४ घण्टाको लागि मान्य छ</p>
<div class="features">
	<h4 style="margin: 0 0 12px 0; color: #374151;">🌟 सदस्य लाभहरू:</h4>
	<ul>
		<li>आफ्नो सदस्य ड्यासबोर्ड पहुँच गर्नुहोस्</li>
		<li>आफ्नो प्रोफाइल जानकारी अपडेट गर्नुहोस्</li>
		<li>मन्दिर कार्यक्रमहरूमा सहभागी हुनुहोस्</li>
		<li>हाम्रो मन्दिर निर्माण मिशनमा योगदान पुर्याउनुहोस्</li>
		<li>अन्य समुदाय सदस्यहरूसँग जोडिनुहोस्</li>
	</ul>
</div>
<p>तपाईंको प्रमाणीकरण पूरा भएकोमा हामी धेरै खुशी छौं।</p>
<p>शुभकामना,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
		footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।",
		translations: {
			en: {
				subject: "Congratulations! BRREG Verification Complete - Pashupatinath Norway Temple",
				headerTitle: "🎉 Congratulations! Verification Complete",
				headerSubtitle: "Approved via BRREG / Oslo Kommune",
				bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Congratulations! Your membership verification has been completed and your membership has been approved.</p>
<div class="success-box">
	<h3 style="margin: 0 0 10px 0; color: #059669;">✅ Verification Successful</h3>
	<p style="margin: 0;">You are now an official member of Pashupatinath Norway Temple! We warmly welcome you to our community.</p>
</div>
<p><strong>Activate your account:</strong></p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #10b981;">Set Your Password</a>
</div>
<p style="text-align: center; color: #666; font-size: 14px;">This link is valid for 24 hours</p>
<div class="features">
	<h4 style="margin: 0 0 12px 0; color: #374151;">🌟 Member Benefits:</h4>
	<ul>
		<li>Access your member dashboard</li>
		<li>Update your profile information</li>
		<li>Participate in temple events and programs</li>
		<li>Contribute to our temple construction mission</li>
		<li>Connect with fellow community members</li>
	</ul>
</div>
<p>We are delighted to have your verification completed.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
				footerText: "This is an automated email. Please do not reply to this message.",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "गीता पौडेल" },
			{ key: "setupUrl", label: "Password Setup URL", sampleValue: "https://nepalihindu.no/ne/set-password?token=sample-token" },
		],
	},
	{
		key: "welcome_email_legacy",
		category: "membership",
		name: "Welcome Email with Setup Link (Nepali)",
		description: "Used by bulk-upload and legacy welcome endpoints to send a password setup link in Nepali.",
		recipientType: "Member",
		language: "Nepali",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ!",
		headerSubtitle: "सँगै हाम्रो पवित्र मन्दिर बनाउँदै",
		headerBackground: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
		headerTextColor: "#ffffff",
		subject: "पशुपतिनाथ नर्वे मन्दिरमा स्वागत - आफ्नो पासवर्ड सेट गर्नुहोस्",
		bodyHtml: `<p>नमस्ते <strong>{{name}}</strong>,</p>
<p>बधाई छ! तपाईंको सदस्यता आवेदन स्वीकृत भएको छ। तपाईं अब नर्वेमा पहिलो नेपाली हिन्दू मन्दिर बनाउने र हाम्रो समुदायलाई एकजुट गर्ने हाम्रो पवित्र मिशनको भाग हुनुहुन्छ।</p>
{{family_members_block}}
<p>सँगै, हामी एक आध्यात्मिक घर बनाउँदैछौं जहाँ हाम्रो सांस्कृतिक विरासत र धार्मिक परम्पराहरू आउँदा पुस्ताहरूका लागि फल्न सक्छन्। तपाईंको सदस्यताले हामीलाई नर्वेमा हाम्रो समृद्ध, जोडिएको नेपाली समुदायको दृष्टिकोण नजिक लैजान्छ।</p>
<p>आफ्नो खाता सेटअप पूरा गर्न, कृपया तल दिइएको बटनमा क्लिक गरेर आफ्नो पासवर्ड सेट गर्नुहोस्:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #667eea;">आफ्नो पासवर्ड सेट गर्नुहोस्</a>
</div>
<p>वा यो लिंक आफ्नो ब्राउजरमा कपी गर्नुहोस्:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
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
<p>शुभकामना,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
		footerText: "यो एक स्वचालित इमेल हो। कृपया यो सन्देशमा जवाफ दिनुहुँदैन।",
		translations: {
			en: {
				subject: "Welcome to Pashupatinath Norway Temple - Set Your Password",
				headerTitle: "Welcome to Pashupatinath Norway Temple!",
				headerSubtitle: "Building our sacred temple together",
				bodyHtml: `<p>Hello <strong>{{name}}</strong>,</p>
<p>Congratulations! Your membership application has been approved. You are now part of our sacred mission to build the first Nepali Hindu temple in Norway and unite our community.</p>
{{family_members_block}}
<p>Together, we are building a spiritual home where our cultural heritage and religious traditions can thrive for generations to come. Your membership brings us closer to a connected, vibrant community in Norway.</p>
<p>To finish setting up your account, please set your password using the button below:</p>
<div style="text-align: center; margin: 20px 0;">
	<a href="{{setupUrl}}" class="button" style="background: #667eea;">Set Your Password</a>
</div>
<p>Or copy and paste this link into your browser:</p>
<p style="background: #f5f5f4; padding: 10px; border-radius: 5px; word-break: break-all; font-size: 13px;">{{setupUrl}}</p>
<p><strong>Note:</strong> This link is valid for 24 hours. If it expires, please contact our support team.</p>
<p>Once you have set your password, you can:</p>
<ul>
	<li>Access your member dashboard</li>
	<li>Update your profile information</li>
	<li>Participate in temple events and cultural programs</li>
	<li>Contribute to our temple construction mission</li>
	<li>Connect with fellow Nepali community members</li>
	<li>Help preserve our cultural and religious heritage</li>
</ul>
<p>If you have any questions, please feel free to contact us.</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
				footerText: "This is an automated email. Please do not reply to this message.",
				sampleBlocks: {
					family_members_block: `<div style="background: #f9fafb; border-left: 4px solid #10b981; padding: 16px 20px; margin: 20px 0; border-radius: 5px;">
	<h3 style="margin: 0 0 6px 0; color: #10b981; font-size: 15px;">Family Members Registered</h3>
	<p style="margin: 0; font-weight: bold;">Sunita Gurung</p>
</div>`,
				},
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "बिकाश गुरुङ" },
			{ key: "setupUrl", label: "Password Setup URL", sampleValue: "https://nepalihindu.no/ne/set-password?token=sample-token" },
			{ key: "family_members_block", label: "Family Members Block", sampleValue: "", isBlock: true, description: "Auto-shown when family members are registered" },
		],
		sampleBlocks: {
			family_members_block: `<div style="background: #f9fafb; border-left: 4px solid #10b981; padding: 16px 20px; margin: 20px 0; border-radius: 5px;">
	<h3 style="margin: 0 0 6px 0; color: #10b981; font-size: 15px;">परिवारका सदस्यहरू दर्ता</h3>
	<p style="margin: 0; font-weight: bold;">सुनिता गुरुङ</p>
</div>`,
		},
	},
];
