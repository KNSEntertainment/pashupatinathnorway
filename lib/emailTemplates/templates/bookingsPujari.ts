import type { EmailTemplateDefinition } from "../types";

export const BOOKINGS_PUJARI_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	{
		key: "demo_booking_user",
		category: "bookings_pujari",
		name: "Booking Confirmation & Gate PIN (User)",
		description: "Sent to the devotee after a booking payment completes, including the 6-digit gate keybox PIN and summary.",
		recipientType: "Devotee",
		language: "English",
		shellVariant: "card_wrapper",
		maxWidth: 620,
		hasHeader: true,
		hasFooter: true,
		headerTitle: "Namaste {{customerName}}!",
		headerSubtitle: "Pashupatinath Norway Temple · Reference {{bookingRef}}",
		headerBadge: "Demo Booking Confirmation",
		headerBackground: "linear-gradient(135deg, #CC0000 0%, #990000 100%)",
		headerTextColor: "#ffffff",
		headerPadding: "28px 24px",
		subject: "[DEMO] Booking Confirmed & Your 6-Digit Gate Keybox PIN ({{bookingRef}})",
		bodyHtml: `<p>Thank you for testing our <strong>Demo Booking</strong> system. Your Stripe demo payment of <strong>{{totalNOK}} NOK</strong> has been confirmed.</p>
{{pin_card_block}}
<h3 style="margin:20px 0 8px;font-size:16px;">Booking Summary</h3>
{{booking_summary_block}}`,
		footerText: "Booking Preview — Pashupatinath Norway Temple.",
		variables: [
			{ key: "customerName", label: "Customer Name", sampleValue: "Prakash Bhattarai" },
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "totalNOK", label: "Total Paid (NOK)", sampleValue: "1500" },
			{ key: "pinCode", label: "Gate PIN Code", sampleValue: "482 910" },
			{ key: "pin_card_block", label: "6-Digit Gate PIN Card", sampleValue: "", isBlock: true, description: "Highlighted box showing the one-time gate keybox PIN" },
			{ key: "booking_summary_block", label: "Booking Summary Table", sampleValue: "", isBlock: true, description: "Service, hall, location, pujari, date/time, samagri, total, notes" },
		],
		sampleBlocks: {
			pin_card_block: `<div class="pin-card">
	<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#92400e;">One-Time 6-Digit Gate Keybox PIN (Demo)</div>
	<div class="pin-code">482 910</div>
	<p style="margin:0;font-size:13px;color:#78350f;">Use this 6-digit PIN code on the temple gate keybox to unlock the key placed inside.<br /><em>(Note: This is a demo PIN generated for preview testing; no live lockbox is connected yet.)</em></p>
</div>`,
			booking_summary_block: `<table style="width:100%;border-collapse:collapse;margin-top:8px;">
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;width:42%;">Booking Type</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">Pujari Booking (Demo)</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Service</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">Satyanarayan Puja</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Location</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">At Pashupatinath Temple</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Preferred Pujari</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">Pt. Ramesh Sharma</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Date &amp; Time</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">2026-12-28 (10:00 – 12:00)</td></tr>
	<tr><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;">Samagri Kit</td><td style="padding:9px 0;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">Included (+350 NOK)</td></tr>
	<tr><td style="padding:9px 0;color:#6b7280;">Total Paid (Stripe)</td><td style="padding:9px 0;font-weight:600;color:#111827;">1500 NOK (PAID)</td></tr>
</table>`,
		},
	},
	{
		key: "demo_booking_admin",
		category: "bookings_pujari",
		name: "Booking & Payment Alert (Admin)",
		description: "Sent to temple admin when a booking payment completes via Stripe.",
		recipientType: "Admin",
		language: "English",
		shellVariant: "compact_admin",
		maxWidth: 620,
		hasHeader: true,
		hasFooter: false,
		headerTitle: "New Demo Booking: {{bookingRef}}",
		headerSubtitle: "",
		headerBadge: "Demo Booking & Payment Alert",
		headerBackground: "#111827",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		badgeStyle: "display:inline-block;background:#ffc445;color:#111827;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:uppercase;margin-bottom:8px;",
		subject: "[ADMIN DEMO] Booking & Payment Received: {{bookingRef}} ({{totalNOK}} NOK)",
		bodyHtml: `<p style="margin-top:0;">A user completed a <strong>Demo Booking</strong> payment via Stripe.</p>
{{admin_booking_table_block}}`,
		footerText: "",
		variables: [
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "totalNOK", label: "Total Paid (NOK)", sampleValue: "1500" },
			{ key: "customerName", label: "Customer Name", sampleValue: "Prakash Bhattarai" },
			{ key: "admin_booking_table_block", label: "Admin Booking Table", sampleValue: "", isBlock: true, description: "Full table with customer, service, PIN, payment & Stripe session info" },
		],
		sampleBlocks: {
			admin_booking_table_block: `<table style="width:100%;border-collapse:collapse;font-size:14px;">
	<tr><td style="padding:8px 0;color:#6b7280;width:40%;">Customer Name</td><td style="padding:8px 0;font-weight:600;">Prakash Bhattarai</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Customer Email</td><td style="padding:8px 0;font-weight:600;">prakash@example.com</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Service</td><td style="padding:8px 0;font-weight:600;">Satyanarayan Puja</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Pujari</td><td style="padding:8px 0;font-weight:600;">Pt. Ramesh Sharma</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Date &amp; Time</td><td style="padding:8px 0;font-weight:600;">2026-12-28 (10:00 – 12:00)</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Generated 6-Digit PIN</td><td style="padding:8px 0;font-weight:800;font-family:monospace;font-size:16px;color:#991b1b;">482910</td></tr>
	<tr><td style="padding:8px 0;color:#6b7280;">Payment Status</td><td style="padding:8px 0;font-weight:700;color:#059669;">PAID — 1500 NOK</td></tr>
</table>`,
		},
	},
	{
		key: "pujari_decision_user",
		category: "bookings_pujari",
		name: "Pujari Decision Update (Devotee)",
		description: "Sent to the devotee when a Pujari accepts, declines, or updates remarks on a booking.",
		recipientType: "Devotee",
		language: "English",
		shellVariant: "card_gray",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Namaste {{customerName}}",
		headerSubtitle: "Booking Reference: {{bookingRef}}",
		headerBadge: "{{actionLabel}}",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerPadding: "24px",
		badgeStyle: "display:inline-block;background:#ffffff;color:#991b1b;font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;text-transform:uppercase;margin-bottom:8px;",
		subject: "[{{bookingRef}}] {{actionLabel}}",
		bodyHtml: `<p>There is an update from <strong>{{pujariName}}</strong> regarding your booking for <strong>{{serviceTitle}}</strong> on <strong>{{date}} ({{timeSlot}})</strong>.</p>
{{decision_notices_block}}
<p style="color:#4b5563;">{{followUpText}}</p>`,
		footerText: "",
		variables: [
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "actionLabel", label: "Decision Badge Label", sampleValue: "Booking Accepted by Pujari" },
			{ key: "customerName", label: "Devotee Name", sampleValue: "Prakash Bhattarai" },
			{ key: "pujariName", label: "Pujari Name", sampleValue: "Pt. Ramesh Sharma" },
			{ key: "serviceTitle", label: "Service Title", sampleValue: "Satyanarayan Puja" },
			{ key: "date", label: "Date", sampleValue: "2026-12-28" },
			{ key: "timeSlot", label: "Time Slot", sampleValue: "10:00 – 12:00" },
			{ key: "followUpText", label: "Follow-up Guidance", sampleValue: "If you have any questions, please reply to this email or contact Pashupatinath Norway Temple." },
			{ key: "decision_notices_block", label: "Reason & Remarks Block", sampleValue: "", isBlock: true, description: "Auto-renders decline reason and/or Pujari remarks when present" },
		],
		sampleBlocks: {
			decision_notices_block: `<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:6px;margin:14px 0;"><strong>Pujari Remarks:</strong> Please arrive 15 minutes early with fruits and flowers.</div>`,
		},
	},
	{
		key: "pujari_decision_admin",
		category: "bookings_pujari",
		name: "Pujari Decision Update (Admin)",
		description: "Sent to temple admin whenever a Pujari accepts, declines, or updates remarks.",
		recipientType: "Admin",
		language: "English",
		shellVariant: "compact_admin",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Booking {{bookingRef}} Updated by Pujari",
		headerSubtitle: "",
		headerBadge: "{{actionLabel}}",
		headerBackground: "#111827",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		badgeStyle: "display:inline-block;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:uppercase;margin-bottom:8px;",
		subject: "[ADMIN] {{actionLabel}}: {{bookingRef}} ({{pujariName}})",
		bodyHtml: `<p><strong>Pujari:</strong> {{pujariName}} ({{pujariEmail}})</p>
<p><strong>Devotee:</strong> {{customerName}} ({{customerEmail}})</p>
<p><strong>Service:</strong> {{serviceTitle}}</p>
<p><strong>Date &amp; Time:</strong> {{date}} ({{timeSlot}})</p>
{{decision_notices_block}}`,
		footerText: "",
		variables: [
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "actionLabel", label: "Decision Badge Label", sampleValue: "Booking Accepted by Pujari" },
			{ key: "pujariName", label: "Pujari Name", sampleValue: "Pt. Ramesh Sharma" },
			{ key: "pujariEmail", label: "Pujari Email", sampleValue: "pujari@example.com" },
			{ key: "customerName", label: "Devotee Name", sampleValue: "Prakash Bhattarai" },
			{ key: "customerEmail", label: "Devotee Email", sampleValue: "prakash@example.com" },
			{ key: "serviceTitle", label: "Service Title", sampleValue: "Satyanarayan Puja" },
			{ key: "date", label: "Date", sampleValue: "2026-12-28" },
			{ key: "timeSlot", label: "Time Slot", sampleValue: "10:00 – 12:00" },
			{ key: "decision_notices_block", label: "Reason & Remarks Block", sampleValue: "", isBlock: true, description: "Decline reason and/or Pujari remarks" },
		],
		sampleBlocks: {
			decision_notices_block: `<p><strong>Pujari Remarks:</strong> Please arrive 15 minutes early.</p>`,
		},
	},
	{
		key: "pujari_role_assigned",
		category: "bookings_pujari",
		name: "Pujari Role Assigned Invite",
		description: "Sent when an admin grants Pujari dashboard access to a member.",
		recipientType: "Pujari",
		language: "English",
		shellVariant: "card_gray",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Namaste {{name}}!",
		headerSubtitle: "You have been added as a Temple Pujari at Pashupatinath Norway",
		headerBackground: "#CC0000",
		headerTextColor: "#ffffff",
		headerPadding: "24px",
		subject: "Pujari Dashboard Access Enabled — Pashupatinath Norway Temple",
		bodyHtml: `<p>You can now log into your member dashboard where you will see two new Pujari tools in your sidebar:</p>
<ul>
	<li><strong>Pujari Availability:</strong> Set the dates and time slots when you are available for pujas.</li>
	<li><strong>Booking Requests:</strong> View incoming puja requests, accept or decline with a reason, and add remarks.</li>
</ul>
<div style="text-align:center;margin:24px 0;">
	<a href="{{actionUrl}}" class="button">{{ctaLabel}}</a>
</div>`,
		footerText: "",
		variables: [
			{ key: "name", label: "Pujari Name", sampleValue: "Pt. Ramesh Sharma" },
			{ key: "actionUrl", label: "Dashboard / Setup URL", sampleValue: "https://nepalihindu.no/en/login" },
			{ key: "ctaLabel", label: "Button Label", sampleValue: "Log In to Member Dashboard" },
		],
	},
	{
		key: "booking_cancelled_user",
		category: "bookings_pujari",
		name: "Booking Cancelled & Refund (Devotee)",
		description: "Sent to the devotee confirming cancellation and itemized Stripe refund summary.",
		recipientType: "Devotee",
		language: "English",
		shellVariant: "card_gray",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Booking Cancelled ({{bookingRef}})",
		headerSubtitle: "Pashupatinath Norway Temple",
		headerBackground: "#991b1b",
		headerTextColor: "#ffffff",
		headerPadding: "24px",
		subject: "Booking Cancelled & Refund Summary ({{bookingRef}})",
		bodyHtml: `<p>Namaste <strong>{{customerName}}</strong>,</p>
<p>Your booking for <strong>{{serviceSummary}}</strong> on <strong>{{date}} ({{timeSlot}})</strong> has been cancelled.</p>
{{refund_summary_block}}
{{refund_note_block}}
{{reason_block}}
<p style="font-size:12px;color:#6b7280;margin-top:18px;">Note: Any previously issued gate keybox PIN for this booking has been deactivated.</p>`,
		footerText: "",
		variables: [
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "customerName", label: "Customer Name", sampleValue: "Prakash Bhattarai" },
			{ key: "serviceSummary", label: "Service & Optional Hall", sampleValue: "Satyanarayan Puja + Main Temple Hall" },
			{ key: "date", label: "Date", sampleValue: "2026-12-28" },
			{ key: "timeSlot", label: "Time Slot", sampleValue: "10:00 – 12:00" },
			{ key: "refund_summary_block", label: "Refund Breakdown Table", sampleValue: "", isBlock: true, description: "Original paid, cancellation fee %, and refund total" },
			{ key: "refund_note_block", label: "Stripe Refund / Policy Note", sampleValue: "", isBlock: true, description: "Shows Stripe Refund ID or no-refund policy message" },
			{ key: "reason_block", label: "Cancellation Reason", sampleValue: "", isBlock: true, description: "Shown when the customer provided a reason" },
		],
		sampleBlocks: {
			refund_summary_block: `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
	<tr><td style="padding:6px 0;color:#6b7280;">Original Amount Paid</td><td style="padding:6px 0;font-weight:600;text-align:right;">1500 NOK</td></tr>
	<tr><td style="padding:6px 0;color:#6b7280;">Cancellation / Admin Fee (10%)</td><td style="padding:6px 0;font-weight:600;text-align:right;color:#b91c1c;">-150 NOK</td></tr>
	<tr style="border-top:1px solid #e5e7eb;"><td style="padding:8px 0;font-weight:700;">Refund Amount</td><td style="padding:8px 0;font-weight:700;text-align:right;color:#059669;">1350 NOK</td></tr>
</table>`,
			refund_note_block: `<p style="font-size:12px;color:#4b5563;">Stripe Refund ID: <code>re_sample_12345</code>. Refunds typically appear on your card within 5–10 business days.</p>`,
			reason_block: `<p style="font-size:13px;color:#4b5563;"><strong>Reason provided:</strong> Family schedule change</p>`,
		},
	},
	{
		key: "booking_cancelled_admin",
		category: "bookings_pujari",
		name: "Booking Cancelled Alert (Admin)",
		description: "Sent to temple admin whenever a user cancels a booking.",
		recipientType: "Admin",
		language: "English",
		shellVariant: "compact_admin",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Booking {{bookingRef}} Cancelled by User",
		headerSubtitle: "Refund: {{refundAmountNOK}} NOK",
		headerBackground: "#991b1b",
		headerTextColor: "#ffffff",
		headerAlign: "left",
		headerPadding: "20px 24px",
		subject: "[ADMIN] Booking Cancelled by User: {{bookingRef}} (Refund {{refundAmountNOK}} NOK)",
		bodyHtml: `<p><strong>Customer:</strong> {{customerName}} ({{customerEmail}}, {{customerPhone}})</p>
<p><strong>Service:</strong> {{serviceTitle}}</p>
<p><strong>Date &amp; Time:</strong> {{date}} ({{timeSlot}})</p>
<p><strong>Emergency:</strong> {{isEmergencyLabel}}</p>
<p><strong>Reason:</strong> {{reason}}</p>
<p><strong>Fee ({{feePercent}}%):</strong> {{feeAmountNOK}} NOK &nbsp;|&nbsp; <strong>Refunded:</strong> {{refundAmountNOK}} NOK</p>
<p><strong>Stripe Refund ID:</strong> {{stripeRefundId}}</p>`,
		footerText: "",
		variables: [
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "customerName", label: "Customer Name", sampleValue: "Prakash Bhattarai" },
			{ key: "customerEmail", label: "Customer Email", sampleValue: "prakash@example.com" },
			{ key: "customerPhone", label: "Customer Phone", sampleValue: "+47 987 65 432" },
			{ key: "serviceTitle", label: "Service Title", sampleValue: "Satyanarayan Puja" },
			{ key: "date", label: "Date", sampleValue: "2026-12-28" },
			{ key: "timeSlot", label: "Time Slot", sampleValue: "10:00 – 12:00" },
			{ key: "isEmergencyLabel", label: "Emergency Flag", sampleValue: "No" },
			{ key: "reason", label: "Reason", sampleValue: "Family schedule change" },
			{ key: "feePercent", label: "Fee %", sampleValue: "10" },
			{ key: "feeAmountNOK", label: "Fee Amount (NOK)", sampleValue: "150" },
			{ key: "refundAmountNOK", label: "Refund Amount (NOK)", sampleValue: "1350" },
			{ key: "stripeRefundId", label: "Stripe Refund ID", sampleValue: "re_sample_12345" },
		],
	},
	{
		key: "booking_cancelled_pujari",
		category: "bookings_pujari",
		name: "Booking Cancelled Notice (Pujari)",
		description: "Sent to assigned Pujari(s) when a devotee cancels a scheduled booking.",
		recipientType: "Pujari",
		language: "English",
		shellVariant: "card_gray",
		hasHeader: true,
		hasFooter: false,
		headerTitle: "Booking Cancelled ({{bookingRef}})",
		headerSubtitle: "Time slot is now open again",
		headerBackground: "#111827",
		headerTextColor: "#ffffff",
		headerPadding: "22px 24px",
		subject: "Booking Cancelled by Devotee: {{bookingRef}} ({{date}})",
		bodyHtml: `<p>Namaste <strong>{{pujariName}}</strong>,</p>
<p>The booking <strong>{{bookingRef}}</strong> for <strong>{{serviceTitle}}</strong> on <strong>{{date}} ({{timeSlot}})</strong> was cancelled by <strong>{{customerName}}</strong>.</p>
{{reason_block}}
<p>That time slot is now free and available again.</p>`,
		footerText: "",
		variables: [
			{ key: "pujariName", label: "Pujari Name", sampleValue: "Pt. Ramesh Sharma" },
			{ key: "bookingRef", label: "Booking Reference", sampleValue: "BK-2026-4812" },
			{ key: "serviceTitle", label: "Service Title", sampleValue: "Satyanarayan Puja" },
			{ key: "date", label: "Date", sampleValue: "2026-12-28" },
			{ key: "timeSlot", label: "Time Slot", sampleValue: "10:00 – 12:00" },
			{ key: "customerName", label: "Devotee Name", sampleValue: "Prakash Bhattarai" },
			{ key: "reason_block", label: "Reason Block", sampleValue: "", isBlock: true, description: "Shown if the devotee entered a cancellation reason" },
		],
		sampleBlocks: {
			reason_block: `<p><strong>Reason:</strong> Family schedule change</p>`,
		},
	},
];
