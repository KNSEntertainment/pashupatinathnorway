import { NextResponse } from "next/server";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { EMAIL_TEMPLATES } from "@/lib/emailTemplates/registry";
import { resolveTemplateWithOverride } from "@/lib/emailTemplates/renderer";
import { getAllEmailTemplateOverrides } from "@/lib/emailTemplates/server";

export async function GET() {
	const { response } = await requireMembershipAdmin();
	if (response) return response;

	try {
		const overrides = await getAllEmailTemplateOverrides();
		const templates = EMAIL_TEMPLATES.map((definition) => {
			const override = overrides.get(definition.key) || null;
			const resolved = resolveTemplateWithOverride(definition, override);
			return {
				definition,
				resolved,
			};
		});

		const customizedCount = templates.filter((t) => t.resolved.isCustomized).length;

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
