import { NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { EMAIL_TEMPLATES } from "@/lib/emailTemplates/registry";
import { resolveTemplateWithOverride } from "@/lib/emailTemplates/renderer";
import { getAllEmailTemplateOverrides } from "@/lib/emailTemplates/server";
import type { EmailTemplateLanguage } from "@/lib/emailTemplates/types";

export async function GET() {
	const { response } = await requireMembershipAdmin();
	if (response) return response;

	try {
		const overrides = await getAllEmailTemplateOverrides();
		const languages: EmailTemplateLanguage[] = ["en", "ne"];

		const templates = EMAIL_TEMPLATES.map((definition) => {
			const enOverride = overrides.get(`${definition.key}:en`) || null;
			const neOverride = overrides.get(`${definition.key}:ne`) || null;
			const resolvedByLanguage = {
				en: resolveTemplateWithOverride(definition, enOverride, "en"),
				ne: resolveTemplateWithOverride(definition, neOverride, "ne"),
			};
			return {
				definition,
				resolved: resolvedByLanguage.en,
				resolvedByLanguage,
			};
		});

		const customizedCount = templates.reduce((acc, t) => {
			const anyCustom = languages.some((lang) => t.resolvedByLanguage[lang].isCustomized);
			return acc + (anyCustom ? 1 : 0);
		}, 0);

		return NextResponse.json({
			templates,
			stats: {
				total: templates.length,
				customized: customizedCount,
			},
		});
	} catch (error) {
		console.error("[AdminEmailTemplates GET] Error:", error);
		return NextResponse.json({ error: "Failed to load email templates" }, { status: 500 });
	}
}
