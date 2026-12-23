import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email';
import { requireAuthenticatedMember } from '@/lib/apiAuth';
import { resolveRecipientLanguage } from '@/lib/communicationLanguage';
import { escapeHtml } from '@/lib/emailTemplates/renderer';

export async function POST(request: NextRequest) {
	try {
		const auth = await requireAuthenticatedMember();
		if (auth.response) return auth.response;

		const { email, name, fullName } = await request.json();

		if (!email || (!name && !fullName)) {
			return NextResponse.json(
				{ error: 'Email and name are required' },
				{ status: 400 }
			);
		}

		if (auth.session?.user?.email?.toLowerCase() !== email.toLowerCase()) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
		}

		const language = await resolveRecipientLanguage({
			email,
			fallbackLocale: request.headers.get('referer') || undefined,
		});
		const isNepali = language === 'ne';
		const safeName = escapeHtml(name || fullName);

		await sendEmail({
			to: email,
			subject: isNepali ? 'खाता मेटिएको पुष्टि' : 'Account Deletion Confirmation',
			html: isNepali
				? `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
					<h2 style="color: #333;">खाता मेटिएको पुष्टि</h2>
					<p>नमस्ते ${safeName} जी,</p>
					<p>तपाईंको खाता हाम्रो प्रणालीबाट <strong>स्थायी रूपमा मेटाइएको छ</strong>।</p>
					
					<h3 style="color: #666; margin-top: 20px;">स्थायी रूपमा मेटाइएका विवरणहरू:</h3>
					<ul style="color: #666;">
						<li>प्रोफाइल र सदस्यता विवरणहरू</li>
						<li>न्युजलेटर सदस्यता प्राथमिकताहरू</li>
						<li>सबै दान इतिहास र अभिलेखहरू</li>
						<li>कार्यक्रम दर्ता र सहभागिता इतिहास</li>
						<li>सम्पर्क फारम सन्देशहरू</li>
						<li>अर्डर इतिहास र खरिद अभिलेखहरू</li>
						<li>कार्यक्रम उपस्थिति अभिलेखहरू</li>
						<li>अपलोड गरिएका प्रोफाइल फोटोहरू</li>
						<li>पारिवारिक सदस्य विवरणहरू</li>
					</ul>
					
					<p style="margin-top: 20px;">यदि यो गल्तीले भएको हो वा कुनै जिज्ञासा भएमा कृपया हाम्रो समर्थन टोलीलाई सम्पर्क गर्नुहोस्।</p>
					
					<p style="margin-top: 30px;">हाम्रो समुदायको हिस्सा हुनुभएकोमा धन्यवाद। तपाईंलाई उज्ज्वल भविष्यको शुभकामना।</p>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 14px;">सादर,<br>पशुपतिनाथ नर्वे मन्दिर टोली</p>
				</div>
			`
				: `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
					<h2 style="color: #333;">Account Deletion Confirmation</h2>
					<p>Dear ${safeName},</p>
					<p>We're sorry to see you go. Your account has been <strong>permanently deleted</strong> from our system.</p>
					
					<h3 style="color: #666; margin-top: 20px;">What was permanently deleted:</h3>
					<ul style="color: #666;">
						<li>Profile information and membership details</li>
						<li>Newsletter subscription preferences</li>
						<li>All donation history and records</li>
						<li>Event registrations and participation history</li>
						<li>Contact form messages and communications</li>
						<li>Order history and purchase records</li>
						<li>Event attendance records</li>
						<li>Uploaded profile photos</li>
						<li>Family member information</li>
					</ul>
					
					<p style="margin-top: 20px;">If this was a mistake or you have any questions, please contact our support team.</p>
					
					<p style="margin-top: 30px;">Thank you for being part of our community. We wish you all the best in your future endeavors.</p>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 14px;">Best regards,<br>The Pashupatinath Norway Temple Team</p>
				</div>
			`,
		});

		return NextResponse.json(
			{ message: 'Email notification sent successfully' },
			{ status: 200 }
		);
	} catch (error) {
		console.error('Email notification error:', error);
		return NextResponse.json(
			{ error: 'Failed to send email notification' },
			{ status: 500 }
		);
	}
}
