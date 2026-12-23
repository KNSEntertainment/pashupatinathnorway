import type { EmailTemplateDefinition } from "../types";

export const EVENTS_ELECTIONS_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	{
		key: "event_registration_confirmation",
		category: "events_elections",
		name: "Event Registration & QR Pass",
		description: "Sent after event registration with inline QR check-in pass (for in-person/hybrid), online meeting link, and .ics calendar invite.",
		recipientType: "Devotee",
		language: "English",
		shellVariant: "card_stone",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Event Registration Confirmed",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerPadding: "24px",
		subject: "{{subjectPrefix}}: {{eventName}} ({{registrationId}})",
		bodyHtml: `<p>Namaste <strong>{{name}}</strong>,</p>
<p>{{introCopy}}</p>
{{online_meeting_block}}
{{qr_pass_block}}
{{event_details_table}}
<p style="font-size:12px;color:#78716c;margin-top:18px;">{{footerNote}}</p>`,
		footerText: "",
		notes: "QR pass image (CID attachment) and .ics calendar invite are automatically attached when applicable.",
		variables: [
			{ key: "name", label: "Attendee Name", sampleValue: "Sita Sharma" },
			{ key: "eventName", label: "Event Name", sampleValue: "Maha Shivaratri Celebration 2027" },
			{ key: "registrationId", label: "Registration ID", sampleValue: "EVT-2027-0219" },
			{ key: "subjectPrefix", label: "Subject Prefix", sampleValue: "Event Pass & Confirmation" },
			{ key: "introCopy", label: "Intro Copy (Auto by mode)", sampleValue: "Thank you for registering for Maha Shivaratri Celebration 2027. Please present the QR pass below at the temple entrance for quick check-in." },
			{ key: "footerNote", label: "Footer Note (Auto by mode)", sampleValue: "Keep this email handy when arriving at the venue. Your QR code is also attached as a PNG image. A calendar invite (.ics) is attached." },
			{ key: "online_meeting_block", label: "Online Meeting Link Card", sampleValue: "", isBlock: true, description: "Auto-shown for online and hybrid events" },
			{ key: "qr_pass_block", label: "QR Check-In Pass Card", sampleValue: "", isBlock: true, description: "Embedded QR pass (in-person/hybrid) or ID badge (online)" },
			{ key: "event_details_table", label: "Event Details Table", sampleValue: "", isBlock: true, description: "Event name, format, date/time, venue, type, attendees, family & total" },
		],
		sampleBlocks: {
			online_meeting_block: `<div style="text-align:center;margin:20px 0;padding:18px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
	<p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:0.04em;">Attend Online · Zoom</p>
	<p style="margin:0 0 12px;font-size:13px;color:#57534e;">Save this link to join at the scheduled date and time.</p>
	<a href="https://zoom.us/j/1234567890" style="display:inline-block;background:#CC0000;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:10px 22px;border-radius:8px;">Join Online Meeting</a>
</div>`,
			qr_pass_block: `<div style="text-align:center;margin:20px 0;padding:18px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;">
	<p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#1c1917;text-transform:uppercase;letter-spacing:0.04em;">Check-In QR Pass</p>
	<div style="width:150px;height:150px;margin:0 auto;border:2px dashed #d6d3d1;border-radius:8px;background:#ffffff;display:flex;align-items:center;justify-content:center;color:#78716c;font-size:12px;">[QR Code Attached on Send]</div>
	<p style="margin:10px 0 0;font-size:12px;color:#57534e;font-family:monospace;">Registration ID: EVT-2027-0219</p>
</div>`,
			event_details_table: `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Event</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">Maha Shivaratri Celebration 2027</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Format</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">Hybrid (In-Person &amp; Online · Zoom)</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Date &amp; Time</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">6 Mar 2027 · 17:00</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Venue</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">Ammerudhellinga 39, Oslo</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;border-bottom:1px solid #f5f5f4;">Attendees</td><td style="padding:8px 0;font-weight:600;text-align:right;border-bottom:1px solid #f5f5f4;">2</td></tr>
	<tr><td style="padding:8px 0;color:#57534e;">Total Amount</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#CC0000;">250 NOK (paid)</td></tr>
</table>`,
		},
	},
	{
		key: "election_otp",
		category: "events_elections",
		name: "Election Verification OTP",
		description: "One-time verification code sent for anonymous ballot voting or candidate self-nomination.",
		recipientType: "Member",
		language: "English",
		shellVariant: "card_stone",
		maxWidth: 560,
		hasHeader: true,
		hasFooter: false,
		headerTitle: "{{actionLabel}} Verification",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		subject: "{{code}} — Verification Code for {{electionTitle}}",
		bodyHtml: `<p>Namaste <strong>{{memberName}}</strong>,</p>
<p>Use the verification code below to verify your membership for <strong>{{electionTitle}}</strong>:</p>
<div style="text-align:center;margin:20px 0;padding:16px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;">
	<span style="font-size:30px;font-weight:700;letter-spacing:6px;color:#CC0000;font-family:monospace;">{{code}}</span>
</div>
<p style="font-size:13px;color:#57534e;">This code expires in <strong>10 minutes</strong>. Do not share it with anyone. Your ballot remains strictly anonymous.</p>`,
		footerText: "",
		variables: [
			{ key: "memberName", label: "Member Name", sampleValue: "Ram Adhikari" },
			{ key: "electionTitle", label: "Election Title", sampleValue: "Executive Committee Election 2027" },
			{ key: "actionLabel", label: "Action Label", sampleValue: "Secret Ballot Voting" },
			{ key: "code", label: "OTP Code", sampleValue: "493821" },
		],
	},
	{
		key: "election_phase_nomination",
		category: "events_elections",
		name: "Election: Nominations Open",
		description: "Notifies eligible members when candidate self-nominations open.",
		recipientType: "Member",
		language: "English",
		shellVariant: "card_stone",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Nominations Are Now Open",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "22px 24px",
		subject: "Nominations Open: {{electionTitle}} ({{tenureLabel}})",
		bodyHtml: `<p>Namaste <strong>{{memberName}}</strong>,</p>
<p>Nominations are now open for <strong>{{electionTitle}}</strong> ({{tenureLabel}}). Eligible members may submit a self-nomination and manifesto online.</p>
{{deadline_block}}
<div style="margin:22px 0;text-align:center;">
	<a href="{{voteUrl}}" class="button">Submit Nomination (Email Verification)</a>
</div>
<p style="font-size:13px;color:#57534e;">Active, Executive, and Advisor members can also access this directly in the <a href="{{portalUrl}}" style="color:#CC0000;">Member Voting Portal</a>.</p>`,
		footerText: "",
		variables: [
			{ key: "memberName", label: "Member Name", sampleValue: "Ram Adhikari" },
			{ key: "electionTitle", label: "Election Title", sampleValue: "Executive Committee Election 2027" },
			{ key: "tenureLabel", label: "Tenure Label", sampleValue: "2027–2029" },
			{ key: "voteUrl", label: "Direct Link", sampleValue: "https://nepalihindu.no/en/vote" },
			{ key: "portalUrl", label: "Member Portal Link", sampleValue: "https://nepalihindu.no/en/profile" },
			{ key: "deadline_block", label: "Schedule Box", sampleValue: "", isBlock: true, description: "Shown when a schedule/deadline text is set" },
		],
		sampleBlocks: {
			deadline_block: `<p style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#78350f;"><strong>Schedule:</strong> Open until January 15, 2027 at 23:59</p>`,
		},
	},
	{
		key: "election_phase_voting",
		category: "events_elections",
		name: "Election: Voting Open",
		description: "Notifies eligible members when secret ballot voting begins.",
		recipientType: "Member",
		language: "English",
		shellVariant: "card_stone",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Voting Is Now Open",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "22px 24px",
		subject: "Cast Your Vote: {{electionTitle}} ({{tenureLabel}})",
		bodyHtml: `<p>Namaste <strong>{{memberName}}</strong>,</p>
<p>Voting is now open for <strong>{{electionTitle}}</strong> ({{tenureLabel}}). Every eligible adult member can cast one secret ballot online — either via your Member Portal login or directly with email verification.</p>
{{deadline_block}}
<div style="margin:22px 0;text-align:center;">
	<a href="{{voteUrl}}" class="button">Vote Now (Email Verification)</a>
</div>
<p style="font-size:13px;color:#57534e;">Active, Executive, and Advisor members can also access this directly in the <a href="{{portalUrl}}" style="color:#CC0000;">Member Voting Portal</a>.</p>`,
		footerText: "",
		variables: [
			{ key: "memberName", label: "Member Name", sampleValue: "Ram Adhikari" },
			{ key: "electionTitle", label: "Election Title", sampleValue: "Executive Committee Election 2027" },
			{ key: "tenureLabel", label: "Tenure Label", sampleValue: "2027–2029" },
			{ key: "voteUrl", label: "Direct Link", sampleValue: "https://nepalihindu.no/en/vote" },
			{ key: "portalUrl", label: "Member Portal Link", sampleValue: "https://nepalihindu.no/en/profile" },
			{ key: "deadline_block", label: "Schedule Box", sampleValue: "", isBlock: true, description: "Shown when a schedule/deadline text is set" },
		],
		sampleBlocks: {
			deadline_block: `<p style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#78350f;"><strong>Schedule:</strong> Voting closes January 25, 2027 at 20:00</p>`,
		},
	},
	{
		key: "election_phase_results_published",
		category: "events_elections",
		name: "Election: Results Published",
		description: "Notifies members when official election results are published.",
		recipientType: "Member",
		language: "English",
		shellVariant: "card_stone",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Official Election Results Published",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "22px 24px",
		subject: "Election Results Published: {{electionTitle}} ({{tenureLabel}})",
		bodyHtml: `<p>Namaste <strong>{{memberName}}</strong>,</p>
<p>The official results for <strong>{{electionTitle}}</strong> ({{tenureLabel}}) have been published.</p>
{{deadline_block}}
<div style="margin:22px 0;text-align:center;">
	<a href="{{voteUrl}}" class="button">View Results (Email Verification)</a>
</div>
<p style="font-size:13px;color:#57534e;">Active, Executive, and Advisor members can also access this directly in the <a href="{{portalUrl}}" style="color:#CC0000;">Member Voting Portal</a>.</p>`,
		footerText: "",
		variables: [
			{ key: "memberName", label: "Member Name", sampleValue: "Ram Adhikari" },
			{ key: "electionTitle", label: "Election Title", sampleValue: "Executive Committee Election 2027" },
			{ key: "tenureLabel", label: "Tenure Label", sampleValue: "2027–2029" },
			{ key: "voteUrl", label: "Direct Link", sampleValue: "https://nepalihindu.no/en/vote" },
			{ key: "portalUrl", label: "Member Portal Link", sampleValue: "https://nepalihindu.no/en/profile" },
			{ key: "deadline_block", label: "Schedule Box", sampleValue: "", isBlock: true, description: "Shown when a schedule/deadline text is set" },
		],
		sampleBlocks: {
			deadline_block: `<p style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#78350f;"><strong>Schedule:</strong> Certified January 26, 2027</p>`,
		},
	},
];
