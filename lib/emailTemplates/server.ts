import connectDB from "@/lib/mongodb";
import EmailTemplate from "@/models/EmailTemplate.Model";
import { getEmailTemplateDefinition } from "./registry";
import { renderEmailFromResolved, resolveTemplateWithOverride } from "./renderer";
import type { EmailTemplateLanguage, EmailTemplateOverride, RenderedEmailOutput } from "./types";

const CACHE_TTL_MS = 30_000;

interface CacheEntry {
	override: EmailTemplateOverride | null;
	expiresAt: number;
}

const overrideCache = new Map<string, CacheEntry>();

function cacheKey(key: string, language: EmailTemplateLanguage): string {
	return `${key}:${language}`;
}

function toPlainOverride(doc: Record<string, unknown> | null): EmailTemplateOverride | null {
	if (!doc || typeof doc.key !== "string") return null;
	const updatedByRaw = doc.updatedBy as Record<string, unknown> | undefined;
	const lang: EmailTemplateLanguage = doc.language === "ne" ? "ne" : "en";
	return {
		key: doc.key,
		language: lang,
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

export function invalidateEmailTemplateCache(key?: string, language?: EmailTemplateLanguage): void {
	if (key && language) {
		overrideCache.delete(cacheKey(key, language));
	} else if (key) {
		overrideCache.delete(cacheKey(key, "en"));
		overrideCache.delete(cacheKey(key, "ne"));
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
			const lang: EmailTemplateLanguage = plain.language === "ne" ? "ne" : "en";
			const ck = cacheKey(plain.key, lang);
			map.set(ck, plain);
			overrideCache.set(ck, {
				override: plain,
				expiresAt: Date.now() + CACHE_TTL_MS,
			});
		}
	}
	return map;
}

export async function getEmailTemplateOverride(
	key: string,
	language: EmailTemplateLanguage = "en",
): Promise<EmailTemplateOverride | null> {
	const ck = cacheKey(key, language);
	const cached = overrideCache.get(ck);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.override;
	}

	try {
		await connectDB();
		// Backward compatible lookup: legacy docs saved before `language` was added count as "en"
		const query =
			language === "en"
				? { key, $or: [{ language: "en" }, { language: { $exists: false } }] }
				: { key, language: "ne" };

		const doc = await EmailTemplate.findOne(query).lean<Record<string, unknown> | null>();
		const plain = toPlainOverride(doc);
		overrideCache.set(ck, {
			override: plain,
			expiresAt: Date.now() + CACHE_TTL_MS,
		});
		return plain;
	} catch (error) {
		console.error(`[EmailTemplates] Failed to load override for "${ck}", using default:`, error);
		return null;
	}
}

/**
 * Loads any admin customization from MongoDB for the requested language ("en" | "ne")
 * with graceful fallback to the single-language built-in default.
 */
export async function renderServerEmail(
	key: string,
	variables: Record<string, string | number | undefined | null>,
	blocks: Record<string, string> = {},
	textBlocks: Record<string, string> = {},
	options: { language?: EmailTemplateLanguage } = {},
): Promise<RenderedEmailOutput & { isCustomized: boolean; language: EmailTemplateLanguage }> {
	const definition = getEmailTemplateDefinition(key);
	if (!definition) {
		throw new Error(`Unknown email template key: ${key}`);
	}

	const language: EmailTemplateLanguage = options.language === "ne" ? "ne" : "en";
	const override = await getEmailTemplateOverride(key, language);
	const resolved = resolveTemplateWithOverride(definition, override, language);
	const rendered = renderEmailFromResolved(definition, resolved, variables, blocks, textBlocks);
	return {
		...rendered,
		isCustomized: resolved.isCustomized,
		language,
	};
}
