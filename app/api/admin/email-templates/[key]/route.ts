import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import connectDB from "@/lib/mongodb";
import EmailTemplate from "@/models/EmailTemplate.Model";
import AuditLog from "@/models/AuditLog.Model";
import { getEmailTemplateDefinition } from "@/lib/emailTemplates/registry";
import {
	renderSamplePreview,
	resolveTemplateWithOverride,
	sanitizeCssBackground,
	sanitizeEmailBodyHtml,
} from "@/lib/emailTemplates/renderer";
import { getEmailTemplateOverride, invalidateEmailTemplateCache } from "@/lib/emailTemplates/server";
import type { EmailTemplateLanguage } from "@/lib/emailTemplates/types";

function parseLanguage(value: unknown): EmailTemplateLanguage {
	return value === "ne" ? "ne" : "en";
}

async function writeAuditLog({
	action,
	sessionUser,
	summary,
	status = "completed",
}: {
	action: string;
	sessionUser: { id?: string; name?: string | null; email?: string | null; role?: string | null };
	summary: string;
	status?: "completed" | "failed";
}) {
	try {
		if (!sessionUser.id || !mongoose.Types.ObjectId.isValid(sessionUser.id)) return;
		await AuditLog.create({
			action,
			user: {
				id: new mongoose.Types.ObjectId(sessionUser.id),
				name: sessionUser.name || sessionUser.email || "Admin",
				email: sessionUser.email || "unknown",
				role: sessionUser.role || "admin",
			},
			details: { summary },
			status,
		});
	} catch (err) {
		console.error("[EmailTemplates AuditLog] Failed to write audit log:", err);
	}
}

export async function GET(
	req: Request,
	context: { params: Promise<{ key: string }> },
) {
	const { response } = await requireMembershipAdmin();
	if (response) return response;

	const { key } = await context.params;
	const definition = getEmailTemplateDefinition(key);
	if (!definition) {
		return NextResponse.json({ error: "Email template not found" }, { status: 404 });
	}

	const url = new URL(req.url);
	const language = parseLanguage(url.searchParams.get("language"));

	try {
		const override = await getEmailTemplateOverride(key, language);
		const resolved = resolveTemplateWithOverride(definition, override, language);
		const preview = renderSamplePreview(definition, resolved, language);
		return NextResponse.json({ definition, resolved, preview, language });
	} catch (error) {
		console.error("[AdminEmailTemplates GET/:key] Error:", error);
		return NextResponse.json({ error: "Failed to load email template" }, { status: 500 });
	}
}

export async function PUT(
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
		const body = (await req.json()) as Record<string, unknown>;
		const language = parseLanguage(body.language);
		const subject = typeof body.subject === "string" ? body.subject.trim() : "";
		const headerTitle = typeof body.headerTitle === "string" ? body.headerTitle.trim() : "";
		const headerSubtitle = typeof body.headerSubtitle === "string" ? body.headerSubtitle.trim() : "";
		const headerBadge = typeof body.headerBadge === "string" ? body.headerBadge.trim() : "";
		const headerBackgroundRaw = typeof body.headerBackground === "string" ? body.headerBackground.trim() : "";
		const headerBackground = headerBackgroundRaw
			? sanitizeCssBackground(headerBackgroundRaw, definition.headerBackground)
			: definition.headerBackground;
		const bodyHtmlRaw = typeof body.bodyHtml === "string" ? body.bodyHtml : "";
		const bodyHtml = sanitizeEmailBodyHtml(bodyHtmlRaw);
		const footerText = typeof body.footerText === "string" ? body.footerText.trim() : "";

		if (!subject) {
			return NextResponse.json({ error: "Subject line cannot be empty." }, { status: 400 });
		}
		if (!bodyHtml) {
			return NextResponse.json({ error: "Email body cannot be empty." }, { status: 400 });
		}
		if (subject.length > 300) {
			return NextResponse.json({ error: "Subject line is too long (max 300 characters)." }, { status: 400 });
		}
		if (bodyHtml.length > 100_000) {
			return NextResponse.json({ error: "Email body exceeds maximum allowed size." }, { status: 400 });
		}

		await connectDB();
		const updated = await EmailTemplate.findOneAndUpdate(
			{ key, language },
			{
				$set: {
					key,
					language,
					subject,
					headerTitle,
					headerSubtitle,
					headerBadge,
					headerBackground,
					bodyHtml,
					footerText,
					isActive: true,
					updatedBy: {
						id: session?.user?.id || "",
						name: session?.user?.name || "",
						email: session?.user?.email || "",
					},
				},
			},
			{ upsert: true, new: true, lean: true },
		);

		invalidateEmailTemplateCache(key, language);

		if (session?.user) {
			await writeAuditLog({
				action: "update_email_template",
				sessionUser: session.user,
				summary: `Updated email template "${definition.name}" (${key}, ${language.toUpperCase()})`,
			});
		}

		const overrideObj = updated as Record<string, unknown>;
		const resolved = resolveTemplateWithOverride(
			definition,
			{
				key,
				language,
				subject,
				headerTitle,
				headerSubtitle,
				headerBadge,
				headerBackground,
				bodyHtml,
				footerText,
				isActive: true,
				updatedAt:
					overrideObj?.updatedAt instanceof Date
						? overrideObj.updatedAt.toISOString()
						: new Date().toISOString(),
				updatedBy: {
					id: session?.user?.id || "",
					name: session?.user?.name || "",
					email: session?.user?.email || "",
				},
			},
			language,
		);
		const preview = renderSamplePreview(definition, resolved, language);

		return NextResponse.json({
			success: true,
			definition,
			resolved,
			preview,
			language,
		});
	} catch (error) {
		console.error("[AdminEmailTemplates PUT/:key] Error:", error);
		return NextResponse.json({ error: "Failed to save email template" }, { status: 500 });
	}
}

export async function DELETE(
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

	const url = new URL(req.url);
	const language = parseLanguage(url.searchParams.get("language"));

	try {
		await connectDB();
		await EmailTemplate.deleteOne({ key, language });
		invalidateEmailTemplateCache(key, language);

		if (session?.user) {
			await writeAuditLog({
				action: "reset_email_template",
				sessionUser: session.user,
				summary: `Reset email template "${definition.name}" (${key}, ${language.toUpperCase()}) to default`,
			});
		}

		const resolved = resolveTemplateWithOverride(definition, null, language);
		const preview = renderSamplePreview(definition, resolved, language);

		return NextResponse.json({
			success: true,
			definition,
			resolved,
			preview,
			language,
		});
	} catch (error) {
		console.error("[AdminEmailTemplates DELETE/:key] Error:", error);
		return NextResponse.json({ error: "Failed to reset email template" }, { status: 500 });
	}
}
