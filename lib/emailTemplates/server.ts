import connectDB from "@/lib/mongodb";
import EmailTemplate from "@/models/EmailTemplate.Model";
import { getEmailTemplateDefinition } from "./registry";
import { renderEmailFromResolved, resolveTemplateWithOverride } from "./renderer";
import type { EmailTemplateOverride, RenderedEmailOutput } from "./types";

const CACHE_TTL_MS = 30_000;

interface CacheEntry {
	override: EmailTemplateOverride | null;
	expiresAt: number;
}

const overrideCache = new Map<string, CacheEntry>();

function toPlainOverride(doc: Record<string, unknown> | null): EmailTemplateOverride | null {
	if (!doc || typeof doc.key !== "string") return null;
	const updatedByRaw = doc.updatedBy as Record<string, unknown> | undefined;
	return {
		key: doc.key,
		subject: typeof doc.subject === "string" ? doc.subject : "",
		headerTitle: typeof doc.headerTitle === "string" ? doc.headerTitle : "",
		headerSubtitle: typeof doc.headerSubtitle === "string" ? doc.headerSubtitle : "",
		headerBadge: typeof doc.headerBadge === "string" ? doc.headerBadge : "",
		headerBackground: typeof doc.headerBackground === "string" ? doc.headerBackground : "",
		bodyHtml: typeof doc.bodyHtml === "string" ? doc.bodyHtml : "",
		footerText: typeof doc.footerText === "string" ? doc.footerText : "",
		isActive: doc.isActive !== false,
		updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : undefined,
		updatedBy: updatedByRaw
			? {
					id: typeof updatedByRaw.id === "string" ? updatedByRaw.id : "",
					name: typeof updatedByRaw.name === "string" ? updatedByRaw.name : "",
					email: typeof updatedByRaw.email === "string" ? updatedByRaw.email : "",
				}
			: undefined,
	};
}

export function invalidateEmailTemplateCache(key?: string): void {
	if (key) {
		overrideCache.delete(key);
	} else {
		overrideCache.clear();
	}
}

export async function getAllEmailTemplateOverrides(): Promise<Map<string, EmailTemplateOverride>> {
	const map = new Map<string, EmailTemplateOverride>();
	await connectDB();
	const docs = await EmailTemplate.find({}).lean<Array<Record<string, unknown>>>();
	for (const doc of docs) {
		const plain = toPlainOverride(doc);
		if (plain) {
			map.set(plain.key, plain);
			overrideCache.set(plain.key, {
				override: plain,
				expiresAt: Date.now() + CACHE_TTL_MS,
			});
		}
	}
	return map;
}

export async function getEmailTemplateOverride(key: string): Promise<EmailTemplateOverride | null> {
	const cached = overrideCache.get(key);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.override;
	}

	try {
		await connectDB();
		const doc = await EmailTemplate.findOne({ key }).lean<Record<string, unknown> | null>();
		const plain = toPlainOverride(doc);
		overrideCache.set(key, {
			override: plain,
			expiresAt: Date.now() + CACHE_TTL_MS,
		});
		return plain;
	} catch (error) {
		console.error(`[EmailTemplates] Failed to load override for "${key}", using default:`, error);
		return null;
	}
}

/**
 * Loads any admin customization from MongoDB (with graceful fallback to default)
 * and renders the complete subject, HTML document, and plain-text email.
 */
export async function renderServerEmail(
	key: string,
	variables: Record<string, string | number | undefined | null>,
	blocks: Record<string, string> = {},
	textBlocks: Record<string, string> = {},
): Promise<RenderedEmailOutput & { isCustomized: boolean }> {
	const definition = getEmailTemplateDefinition(key);
	if (!definition) {
		throw new Error(`Unknown email template key: ${key}`);
	}

	const override = await getEmailTemplateOverride(key);
	const resolved = resolveTemplateWithOverride(definition, override);
	const rendered = renderEmailFromResolved(definition, resolved, variables, blocks, textBlocks);
	return {
		...rendered,
		isCustomized: resolved.isCustomized,
	};
}
