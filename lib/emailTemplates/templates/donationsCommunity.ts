import type { EmailTemplateDefinition } from "../types";

export const DONATIONS_COMMUNITY_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	{
		key: "donation_thank_you",
		category: "donations_community",
		name: "Donation Thank You Receipt",
		description: "Sent to donors after a successful Stripe or Vipps donation.",
		recipientType: "Donor",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🙏 Thank You for Your Donation!",
		headerSubtitle: "Your generosity supports our temple mission",
		headerBackground: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
		headerTextColor: "#ffffff",
		subject: "Thank You for Your Donation! - Pashupatinath Norway Temple",
		bodyHtml: `<p>Dear <strong>{{name}}</strong>,</p>
<p>Thank you for your generous donation of <strong>{{amount}} {{currency}}</strong> to Pashupatinath Norway Temple! Your contribution helps us continue our sacred mission to build the first Nepali Hindu temple in Norway and serve our community.</p>
{{donation_details_block}}
<p>Your generosity makes a real difference in the lives of many. We are deeply grateful for your support and trust in our mission.</p>
<p><strong>What happens next:</strong></p>
<ul>
	<li>You will receive a separate email with your tax receipt if applicable</li>
	<li>Your contribution will be used to support temple construction and community programs</li>
	<li>You may receive updates about our progress and upcoming events</li>
</ul>
<p>If you have any questions about your donation or need additional information, please don't hesitate to contact our admin team.</p>
<p>With heartfelt gratitude,<br /><strong>Pashupatinath Temple Norway Team</strong></p>`,
		footerText: "This is an automated receipt. Please keep it for your records. Questions? Contact us at {{contactEmail}}",
		translations: {
			ne: {
				subject: "तपाईंको दानको लागि धन्यवाद! - पशुपतिनाथ नर्वे मन्दिर",
				headerTitle: "🙏 तपाईंको दानको लागि हार्दिक धन्यवाद!",
				headerSubtitle: "तपाईंको उदार सहयोगले हाम्रो मन्दिर मिशनलाई साथ दिन्छ",
				bodyHtml: `<p>आदरणीय <strong>{{name}}</strong> जी,</p>
<p>पशुपतिनाथ नर्वे मन्दिरमा <strong>{{amount}} {{currency}}</strong> को उदार दान गर्नुभएकोमा हार्दिक धन्यवाद! तपाईंको योगदानले नर्वेमा पहिलो नेपाली हिन्दू मन्दिर निर्माण गर्ने हाम्रो पवित्र मिशनलाई निरन्तरता दिन मद्दत गर्दछ।</p>
{{donation_details_block}}
<p><strong>आगामी चरणहरू:</strong></p>
<ul>
	<li>लागू भएमा कर रसिद सहित छुट्टै इमेल प्राप्त गर्नुहुनेछ</li>
	<li>तपाईंको योगदान मन्दिर निर्माण र सामुदायिक कार्यक्रमहरूमा प्रयोग गरिनेछ</li>
	<li>हाम्रो प्रगति र आगामी कार्यक्रमहरूको अद्यावधिक प्राप्त गर्नुहुनेछ</li>
</ul>
<p>यदि तपाईंसँग कुनै प्रश्नहरू छन् भने कृपया हाम्रो प्रशासन टोलीलाई सम्पर्क गर्नुहोस्।</p>
<p>हार्दिक आभार सहित,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong></p>`,
				footerText: "यो स्वचालित रसिद हो। कृपया यसलाई रेकर्डका लागि सुरक्षित राख्नुहोस्। सम्पर्क: {{contactEmail}}",
			},
		},
		variables: [
			{ key: "name", label: "Donor Name", sampleValue: "Suman Karki" },
			{ key: "amount", label: "Amount", sampleValue: "1000" },
			{ key: "currency", label: "Currency", sampleValue: "NOK" },
			{ key: "formattedDate", label: "Date", sampleValue: "December 23, 2026" },
			{ key: "transactionId", label: "Transaction ID", sampleValue: "TXN-2026-98421" },
			{ key: "contactEmail", label: "Temple Contact Email", sampleValue: "post@nepalihindu.no" },
			{ key: "donation_details_block", label: "Donation Details Box", sampleValue: "", isBlock: true, description: "Auto-includes amount, date, transaction ID, optional message & membership ID" },
		],
		sampleBlocks: {
			donation_details_block: `<div class="donation-details">
	<h4 style="margin: 0 0 12px 0; color: #10b981;">📋 Donation Details</h4>
	<p style="margin: 6px 0;"><strong>Amount:</strong> 1000 NOK</p>
	<p style="margin: 6px 0;"><strong>Date:</strong> December 23, 2026</p>
	<p style="margin: 6px 0;"><strong>Transaction ID:</strong> TXN-2026-98421</p>
	<p style="margin: 6px 0;"><strong>Message:</strong> For the temple construction fund</p>
	<p style="margin: 6px 0;"><strong>Membership ID:</strong> PNT-2026-0042</p>
</div>`,
		},
	},
	{
		key: "donation_accounting_notification",
		category: "donations_community",
		name: "Donation Accounting Copy (Admin)",
		description: "Internal receipt sent to the accounting inbox (regnskap@nepalihindu.no) for every successful donation.",
		recipientType: "Accounting",
		language: "English",
		shellVariant: "compact_admin",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "New Donation Received ({{amount}} {{currency}})",
		headerSubtitle: "Pashupatinath Norway Temple — Accounting Copy",
		headerBackground: "#059669",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		subject: "New Donation: {{amount}} {{currency}} - {{displayDonorName}} ({{paymentMethod}})",
		bodyHtml: `<p style="color:#4b5563;margin-top:0;">A new successful donation has been recorded. Details below:</p>
{{accounting_table_block}}`,
		footerText: "",
		variables: [
			{ key: "amount", label: "Amount", sampleValue: "1000" },
			{ key: "currency", label: "Currency", sampleValue: "NOK" },
			{ key: "displayDonorName", label: "Donor Display Name", sampleValue: "Suman Karki" },
			{ key: "paymentMethod", label: "Payment Method", sampleValue: "Vipps" },
			{ key: "accounting_table_block", label: "Donation Details Table", sampleValue: "", isBlock: true, description: "Full key-value table of donor & payment metadata" },
		],
		sampleBlocks: {
			accounting_table_block: `<table style="width:100%;border-collapse:collapse;font-size:14px;">
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;width:160px;">Donor Name</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">Suman Karki</td></tr>
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;">Amount</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">1000 NOK</td></tr>
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;">Payment Method</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">Vipps</td></tr>
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;">Transaction ID</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">TXN-2026-98421</td></tr>
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;">Donor Email</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">suman@example.com</td></tr>
	<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-weight:600;">Purpose</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">Temple Construction</td></tr>
</table>`,
		},
	},
	{
		key: "birthday_wish",
		category: "donations_community",
		name: "Birthday Wish (Nepali)",
		description: "Sent automatically by daily birthday job or manually from the Birthdays dashboard.",
		recipientType: "Member",
		language: "Nepali",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "🎂 जन्मदिनको शुभकामना",
		headerSubtitle: "पशुपतिनाथले कल्याण गरून्",
		headerBackground: "linear-gradient(135deg, #d4418e 0%, #ff6b6b 100%)",
		headerTextColor: "#ffffff",
		headerPadding: "38px 30px",
		bodyTextAlign: "center",
		subject: "जन्मदिनको शुभकामना {{name}}! - Pashupatinath Norway Temple",
		bodyHtml: `<p>आदरणीय <strong>{{name}}</strong> ज्यू,</p>
<p>पशुपतिनाथ मन्दिर नर्वे परिवारको तर्फबाट तपाईंको <strong>{{age}} औं</strong> जन्मदिनको अवसरमा हार्दिक शुभकामना व्यक्त गर्दछौं।</p>
<div class="mantra-box">
	<span class="mantra-sanskrit">ॐ त्वं जीव शतं वर्धमान:।</span>
	<p style="font-style: italic; color: #555; margin: 5px 0;">"तपाईंको आयु सय वर्ष होस् र तपाईंको निरन्तर उन्नति होस्।"</p>
</div>
<div class="age-badge">{{age}} वर्ष प्रवेश 🎊</div>
<p style="margin-top:20px;">भगवान श्री पशुपतिनाथको कृपाले तपाईंको जीवनमा सुख, शान्ति, सुस्वास्थ्य र आध्यात्मिक उन्नति प्राप्त भइरहोस्।</p>
<p>हाम्रो मन्दिर समुदायको एक महत्वपूर्ण सदस्यको रूपमा तपाईंको उपस्थितिको हामी उच्च कदर गर्दछौं।</p>
<p><strong>शुभकामना!</strong></p>
<p style="margin-top: 24px;">सादर,<br /><strong>पशुपतिनाथ मन्दिर नर्वे टोली</strong></p>`,
		footerText: "यो एक स्वचालित सन्देश हो। कृपया यसमा जवाफ नपठाउनुहोला।",
		translations: {
			en: {
				subject: "Happy Birthday {{name}}! - Pashupatinath Norway Temple",
				headerTitle: "🎂 Happy Birthday!",
				headerSubtitle: "May Lord Pashupatinath bless you",
				bodyHtml: `<p>Dear <strong>{{name}}</strong>,</p>
<p>On behalf of the entire Pashupatinath Norway Temple family, we wish you a very happy <strong>{{age}}th</strong> birthday!</p>
<div class="mantra-box">
	<span class="mantra-sanskrit">ॐ त्वं जीव शतं वर्धमान:।</span>
	<p style="font-style: italic; color: #555; margin: 5px 0;">"May you live a hundred years in good health and continuous prosperity."</p>
</div>
<div class="age-badge">Celebrating {{age}} Years 🎊</div>
<p style="margin-top:20px;">May Lord Pashupatinath bless your life with joy, peace, good health, and spiritual growth.</p>
<p>We deeply value your presence as an important member of our temple community.</p>
<p style="margin-top: 24px;">Warm regards,<br /><strong>Pashupatinath Norway Temple Team</strong></p>`,
				footerText: "This is an automated message. Please do not reply to this email.",
			},
		},
		variables: [
			{ key: "name", label: "Member Name", sampleValue: "अनिता थापा" },
			{ key: "age", label: "Age", sampleValue: "35" },
		],
	},
	{
		key: "newsletter_subscription_thank_you",
		category: "donations_community",
		name: "Newsletter Subscription Welcome",
		description: "Sent when a visitor subscribes to the temple newsletter.",
		recipientType: "Subscriber",
		language: "English",
		shellVariant: "classic",
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Thank You for Subscribing!",
		headerSubtitle: "Welcome to the Pashupatinath Norway Temple Community",
		headerBackground: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
		headerTextColor: "#ffffff",
		headerPadding: "38px 30px",
		subject: "Thank You for Subscribing to Pashupatinath Norway Temple Newsletter!",
		bodyHtml: `<p>Dear Subscriber,</p>
<div class="welcome-box">
	<h3 style="margin: 0 0 10px 0; color: #10b981;">Welcome to Our Newsletter!</h3>
	<p style="margin: 0;">Thank you for subscribing to the Pashupatinath Norway Temple newsletter. We're thrilled to have you join our community!</p>
</div>
<p>You're now part of a vibrant community dedicated to serving the Nepali community in Norway. Through our newsletter, you'll stay connected with our mission and activities.</p>
<div class="feature-list">
	<h4 style="margin: 0 0 12px 0;">What You Can Expect:</h4>
	<ul>
		<li><strong>Latest News &amp; Updates</strong> — Stay informed about Pashupatinath Norway Temple's latest activities and achievements</li>
		<li><strong>Upcoming Events</strong> — Be the first to know about community events and gatherings</li>
		<li><strong>Community Initiatives</strong> — Learn about opportunities to get involved and make a difference</li>
		<li><strong>Ways to Support</strong> — Discover how you can contribute to our mission</li>
	</ul>
</div>
<p>We respect your inbox and promise to send only valuable content. You can unsubscribe at any time using the link in our emails.</p>
<div style="text-align: center; margin: 26px 0;">
	<a href="{{websiteUrl}}" class="button" style="background: #667eea;">Visit Our Website</a>
</div>
<p>We're excited to have you with us on this journey. Together, we can make a meaningful impact!</p>
<p>Best regards,<br /><strong>Pashupatinath Norway Temple Team</strong><br /><a href="mailto:{{contactEmail}}" style="color: #667eea;">{{contactEmail}}</a></p>`,
		footerText: "Pashupatinath Norway Temple · You're receiving this email because you subscribed to our newsletter. Questions? Contact us at {{contactEmail}}",
		translations: {
			ne: {
				subject: "पशुपतिनाथ नर्वे मन्दिरको न्यूजलेटरमा सदस्यता लिनुभएकोमा धन्यवाद!",
				headerTitle: "सदस्यता लिनुभएकोमा धन्यवाद!",
				headerSubtitle: "पशुपतिनाथ नर्वे मन्दिर समुदायमा स्वागत छ",
				bodyHtml: `<p>आदरणीय सदस्य,</p>
<div class="welcome-box">
	<h3 style="margin: 0 0 10px 0; color: #10b981;">हाम्रो न्यूजलेटरमा स्वागत छ!</h3>
	<p style="margin: 0;">पशुपतिनाथ नर्वे मन्दिरको न्यूजलेटरमा जोडिनुभएकोमा हार्दिक धन्यवाद।</p>
</div>
<p>अब तपाईंले मन्दिरका समाचार, आगामी कार्यक्रमहरू, र सामुदायिक गतिविधिहरूको जानकारी नियमित रूपमा पाउनुहुनेछ।</p>
<div style="text-align: center; margin: 26px 0;">
	<a href="{{websiteUrl}}" class="button" style="background: #667eea;">हाम्रो वेबसाइट हेर्नुहोस्</a>
</div>
<p>सादर,<br /><strong>पशुपतिनाथ नर्वे मन्दिर टोली</strong><br /><a href="mailto:{{contactEmail}}" style="color: #667eea;">{{contactEmail}}</a></p>`,
				footerText: "पशुपतिनाथ नर्वे मन्दिर · सम्पर्क: {{contactEmail}}",
			},
		},
		variables: [
			{ key: "websiteUrl", label: "Website URL", sampleValue: "https://nepalihindu.no" },
			{ key: "contactEmail", label: "Contact Email", sampleValue: "post@nepalihindu.no" },
		],
	},
];
