import { NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { sendEmail } from "@/lib/email";
import { getEmailTemplateDefinition } from "@/lib/emailTemplates/registry";
import {
	renderSamplePreview,
	sanitizeCssBackground,
	sanitizeEmailBodyHtml,
} from "@/lib/emailTemplates/renderer";
import { getEmailTemplateOverride } from "@/lib/emailTemplates/server";
import type { EmailTemplateEditorDraft } from "@/lib/emailTemplates/types";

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
			draft?: Partial<EmailTemplateEditorDraft>;
		};
		const recipient = (body.to || session?.user?.email || "").trim();

		if (!recipient || !EMAIL_RE.test(recipient)) {
			return NextResponse.json({ error: "Please enter a valid recipient email address." }, { status: 400 });
		}

		let rendered;
		if (body.draft && typeof body.draft === "object") {
			const safeDraft: EmailTemplateEditorDraft = {
				subject: typeof body.draft.subject === "string" && body.draft.subject.trim()
					? body.draft.subject.trim()
					: definition.subject,
				headerTitle: typeof body.draft.headerTitle === "string" ? body.draft.headerTitle : definition.headerTitle,
				headerSubtitle: typeof body.draft.headerSubtitle === "string" ? body.draft.headerSubtitle : definition.headerSubtitle,
				headerBadge: typeof body.draft.headerBadge === "string" ? body.draft.headerBadge : definition.headerBadge || "",
				headerBackground: typeof body.draft.headerBackground === "string"
					? sanitizeCssBackground(body.draft.headerBackground, definition.headerBackground)
					: definition.headerBackground,
				bodyHtml: typeof body.draft.bodyHtml === "string" && body.draft.bodyHtml.trim()
					? sanitizeEmailBodyHtml(body.draft.bodyHtml)
					: definition.bodyHtml,
				footerText: typeof body.draft.footerText === "string" ? body.draft.footerText : definition.footerText,
			};
			rendered = renderSamplePreview(definition, safeDraft);
		} else {
			const override = await getEmailTemplateOverride(key);
			rendered = renderSamplePreview(definition, override);
		}

		await sendEmail({
			to: recipient,
			subject: `[TEST] ${rendered.subject}`,
			text: rendered.text,
			html: rendered.html,
		});

		return NextResponse.json({
			success: true,
			sentTo: recipient,
		});
	} catch (error) {
		console.error("[AdminEmailTemplates TEST] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to send test email" },
			{ status: 500 },
		);
	}
}
