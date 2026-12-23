import { NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { sendEmail } from "@/lib/email";
import { getEmailTemplateDefinition } from "@/lib/emailTemplates/registry";
import {
	getLocalizedDefaults,
	renderSamplePreview,
	sanitizeCssBackground,
	sanitizeEmailBodyHtml,
} from "@/lib/emailTemplates/renderer";
import { getEmailTemplateOverride } from "@/lib/emailTemplates/server";
import type { EmailTemplateEditorDraft, EmailTemplateLanguage } from "@/lib/emailTemplates/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(
	req: Request,
	context: { params: Promise<{ key: string }> },
) {
	const { session, response } = await requireMembershipAdmin();
	if (response) return response;

	const { key } = await context.params;
	const definition = getEmailTemplateDefinition(key);
	if (!definition) {
		return NextResponse.json({ error: "Email template not found" }, { status: 404 });
	}

	try {
		const body = (await req.json()) as {
			to?: string;
			language?: string;
			draft?: Partial<EmailTemplateEditorDraft>;
		};
		const recipient = (body.to || session?.user?.email || "").trim();
		const language: EmailTemplateLanguage = body.language === "ne" ? "ne" : "en";

		if (!recipient || !EMAIL_RE.test(recipient)) {
			return NextResponse.json({ error: "Please enter a valid recipient email address." }, { status: 400 });
		}

		const defaults = getLocalizedDefaults(definition, language);
		let rendered;
		if (body.draft && typeof body.draft === "object") {
			const safeDraft: EmailTemplateEditorDraft = {
				subject:
					typeof body.draft.subject === "string" && body.draft.subject.trim()
						? body.draft.subject.trim()
						: defaults.subject,
				headerTitle:
					typeof body.draft.headerTitle === "string"
						? body.draft.headerTitle
						: defaults.headerTitle,
				headerSubtitle:
					typeof body.draft.headerSubtitle === "string"
						? body.draft.headerSubtitle
						: defaults.headerSubtitle,
				headerBadge:
					typeof body.draft.headerBadge === "string"
						? body.draft.headerBadge
						: defaults.headerBadge || "",
				headerBackground:
					typeof body.draft.headerBackground === "string"
						? sanitizeCssBackground(body.draft.headerBackground, definition.headerBackground)
						: definition.headerBackground,
				bodyHtml:
					typeof body.draft.bodyHtml === "string" && body.draft.bodyHtml.trim()
						? sanitizeEmailBodyHtml(body.draft.bodyHtml)
						: defaults.bodyHtml,
				footerText:
					typeof body.draft.footerText === "string"
						? body.draft.footerText
						: defaults.footerText,
			};
			rendered = renderSamplePreview(definition, safeDraft, language);
		} else {
			const override = await getEmailTemplateOverride(key, language);
			rendered = renderSamplePreview(definition, override, language);
		}

		await sendEmail({
			to: recipient,
			subject: `[TEST ${language.toUpperCase()}] ${rendered.subject}`,
			text: rendered.text,
			html: rendered.html,
		});

		return NextResponse.json({
			success: true,
			sentTo: recipient,
			language,
		});
	} catch (error) {
		console.error("[AdminEmailTemplates TEST] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to send test email" },
			{ status: 500 },
		);
	}
}
