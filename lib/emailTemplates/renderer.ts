import type {
	EmailTemplateDefinition,
	EmailTemplateEditorDraft,
	EmailTemplateLanguage,
	EmailTemplateLocalizedContent,
	EmailTemplateOverride,
	RenderedEmailOutput,
	ResolvedEmailTemplate,
} from "./types";

export function escapeHtml(value: string): string {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * Strips dangerous tags/attributes from admin-edited email HTML while preserving
 * safe email formatting, inline styles, tables, links, images, and {{placeholders}}.
 * Works identically in Node.js and the browser without DOM dependencies.
 */
export function sanitizeEmailBodyHtml(html: string): string {
	if (!html) return "";
	let clean = html;
	// Remove executable/dangerous tags and their contents
	clean = clean.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
	clean = clean.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "");
	clean = clean.replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "");
	clean = clean.replace(/<embed[\s\S]*?>[\s\S]*?<\/embed>/gi, "");
	clean = clean.replace(/<form[\s\S]*?>[\s\S]*?<\/form>/gi, "");
	// Remove inline event handlers (onclick, onload, onerror, etc.)
	clean = clean.replace(/\s+on[a-z]+\s*=\s*"[^"]*"/gi, "");
	clean = clean.replace(/\s+on[a-z]+\s*=\s*'[^']*'/gi, "");
	clean = clean.replace(/\s+on[a-z]+\s*=\s*[^\s>]+/gi, "");
	// Neutralize javascript: and vbscript: URLs in href/src
	clean = clean.replace(/(href|src)\s*=\s*"\s*(?:javascript|vbscript):[^"]*"/gi, '$1="#"');
	clean = clean.replace(/(href|src)\s*=\s*'\s*(?:javascript|vbscript):[^']*'/gi, "$1='#'");
	return clean.trim();
}

/**
 * Sanitizes header background CSS so only safe color/gradient values are applied.
 */
export function sanitizeCssBackground(value: string, fallback: string): string {
	const trimmed = (value || "").trim();
	if (!trimmed) return fallback;
	if (/[;{}<>]/.test(trimmed) || /url\s*\(/i.test(trimmed) || /expression\s*\(/i.test(trimmed)) {
		return fallback;
	}
	return trimmed;
}

/**
 * Determines readable text color for a given header background.
 */
export function resolveHeaderTextColor(background: string, defaultColor: string): string {
	const lower = (background || "").toLowerCase();
	if (lower.includes("#ffc445") || lower.includes("#ffeb") || lower.includes("#fff")) {
		return "#1c1917";
	}
	if (
		lower.includes("#991b1b") ||
		lower.includes("#cc0000") ||
		lower.includes("#990000") ||
		lower.includes("#111827") ||
		lower.includes("#059669") ||
		lower.includes("#10b981") ||
		lower.includes("#d97706") ||
		lower.includes("#f59e0b") ||
		lower.includes("#dc2626") ||
		lower.includes("#667eea") ||
		lower.includes("#764ba2") ||
		lower.includes("#ec4899") ||
		lower.includes("#d4418e") ||
		lower.includes("#ff6b6b")
	) {
		return "#ffffff";
	}
	return defaultColor || "#ffffff";
}

/**
 * Replaces {{variable}} placeholders in a string.
 * - `blocks` are trusted pre-rendered HTML fragments inserted unescaped in HTML mode.
 * - `variables` are escaped in HTML mode to prevent injection.
 */
export function interpolatePlaceholders(
	input: string,
	variables: Record<string, string | number | undefined | null>,
	blocks: Record<string, string> = {},
	options: { escapeValues?: boolean } = {},
): string {
	if (!input) return "";
	const { escapeValues = false } = options;

	return input.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, rawKey: string) => {
		const key = rawKey.trim();
		if (Object.prototype.hasOwnProperty.call(blocks, key)) {
			return blocks[key] ?? "";
		}
		if (Object.prototype.hasOwnProperty.call(variables, key)) {
			const rawVal = variables[key];
			const str = rawVal === undefined || rawVal === null ? "" : String(rawVal);
			return escapeValues ? escapeHtml(str) : str;
		}
		// Leave unknown tokens empty during real rendering? Keep literal only if completely unknown
		return "";
	});
}

/**
 * Converts HTML email content into clean readable plain text.
 */
export function htmlToPlainText(html: string): string {
	if (!html) return "";
	return html
		.replace(/<style[\s\S]*?<\/style>/gi, "")
		.replace(/<script[\s\S]*?<\/script>/gi, "")
		.replace(/<!--[\s\S]*?-->/g, "")
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|tr)>/gi, "\n\n")
		.replace(/<\/li>/gi, "\n")
		.replace(/<li[^>]*>/gi, "• ")
		.replace(/<\/(td|th)>/gi, "  ")
		.replace(/<hr\s*\/?>/gi, "\n---\n")
		.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, label: string) => {
			const cleanLabel = label.replace(/<[^>]+>/g, "").trim();
			if (!href || href === "#" || cleanLabel === href || href.startsWith("mailto:")) {
				return cleanLabel || href;
			}
			return `${cleanLabel} (${href})`;
		})
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/g, " ")
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/[ \t]+\n/g, "\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

/**
 * Returns the single-language default content for a template ("en" or "ne").
 * Falls back cleanly to the base definition when a dedicated translation isn't defined yet.
 */
export function getLocalizedDefaults(
	definition: EmailTemplateDefinition,
	language: EmailTemplateLanguage = "en",
): EmailTemplateLocalizedContent {
	const localized = definition.translations?.[language];
	if (localized) {
		return {
			subject: localized.subject,
			headerTitle: localized.headerTitle,
			headerSubtitle: localized.headerSubtitle,
			headerBadge: localized.headerBadge ?? definition.headerBadge,
			bodyHtml: localized.bodyHtml,
			footerText: localized.footerText,
			sampleBlocks: localized.sampleBlocks ?? definition.sampleBlocks,
		};
	}

	return {
		subject: definition.subject,
		headerTitle: definition.headerTitle,
		headerSubtitle: definition.headerSubtitle,
		headerBadge: definition.headerBadge,
		bodyHtml: definition.bodyHtml,
		footerText: definition.footerText,
		sampleBlocks: definition.sampleBlocks,
	};
}

/**
 * Merges a database override with its built-in template definition for the given language.
 * Empty/missing fields gracefully fall back to the built-in default for that language.
 */
export function resolveTemplateWithOverride(
	definition: EmailTemplateDefinition,
	override?: EmailTemplateOverride | null,
	language: EmailTemplateLanguage = "en",
): ResolvedEmailTemplate {
	const defaults = getLocalizedDefaults(definition, language);

	const hasContent =
		override &&
		override.isActive !== false &&
		Boolean(
			(override.subject && override.subject.trim()) ||
				(override.headerTitle && override.headerTitle.trim()) ||
				(override.headerSubtitle && override.headerSubtitle.trim()) ||
				(override.headerBadge && override.headerBadge.trim()) ||
				(override.headerBackground && override.headerBackground.trim()) ||
				(override.bodyHtml && override.bodyHtml.trim()) ||
				(override.footerText && override.footerText.trim()),
		);

	if (!override || !hasContent) {
		return {
			key: definition.key,
			language,
			subject: defaults.subject,
			headerTitle: defaults.headerTitle,
			headerSubtitle: defaults.headerSubtitle,
			headerBadge: defaults.headerBadge || "",
			headerBackground: definition.headerBackground,
			bodyHtml: defaults.bodyHtml,
			footerText: defaults.footerText,
			isCustomized: false,
		};
	}

	return {
		key: definition.key,
		language,
		subject: override.subject?.trim() ? override.subject : defaults.subject,
		headerTitle:
			override.headerTitle !== undefined && override.headerTitle.trim()
				? override.headerTitle
				: defaults.headerTitle,
		headerSubtitle:
			override.headerSubtitle !== undefined ? override.headerSubtitle : defaults.headerSubtitle,
		headerBadge:
			override.headerBadge !== undefined ? override.headerBadge : defaults.headerBadge || "",
		headerBackground: override.headerBackground?.trim()
			? sanitizeCssBackground(override.headerBackground, definition.headerBackground)
			: definition.headerBackground,
		bodyHtml: override.bodyHtml?.trim() ? sanitizeEmailBodyHtml(override.bodyHtml) : defaults.bodyHtml,
		footerText:
			override.footerText !== undefined && override.footerText.trim()
				? override.footerText
				: defaults.footerText,
		isCustomized: true,
		updatedAt: override.updatedAt,
		updatedBy: override.updatedBy,
	};
}

/**
 * Renders a full HTML email document using the template's original shell layout
 * and exact styling chrome, injecting interpolated header, body, and footer.
 */
export function renderEmailFromResolved(
	definition: EmailTemplateDefinition,
	resolved: ResolvedEmailTemplate,
	variables: Record<string, string | number | undefined | null>,
	blocks: Record<string, string> = {},
	textBlocks: Record<string, string> = {},
): RenderedEmailOutput {
	const subject = interpolatePlaceholders(resolved.subject, variables, {}, { escapeValues: false }).trim();
	const headerTitle = interpolatePlaceholders(resolved.headerTitle, variables, {}, { escapeValues: true });
	const headerSubtitle = interpolatePlaceholders(resolved.headerSubtitle, variables, {}, { escapeValues: true });
	const headerBadge = interpolatePlaceholders(resolved.headerBadge, variables, {}, { escapeValues: true });
	const footerText = interpolatePlaceholders(resolved.footerText, variables, {}, { escapeValues: true });

	const safeBodyTemplate = sanitizeEmailBodyHtml(resolved.bodyHtml);
	const bodyHtml = interpolatePlaceholders(safeBodyTemplate, variables, blocks, { escapeValues: true });

	const safeBg = sanitizeCssBackground(resolved.headerBackground, definition.headerBackground);
	const headerTextColor =
		safeBg === definition.headerBackground
			? definition.headerTextColor
			: resolveHeaderTextColor(safeBg, definition.headerTextColor);
	const headerBorderBottom =
		definition.headerBorderBottom && safeBg === definition.headerBackground
			? `border-bottom: ${definition.headerBorderBottom};`
			: "";
	const headerAlign = definition.headerAlign || "center";
	const headerPadding = definition.headerPadding || "30px";
	const maxWidth = definition.maxWidth || 600;
	const bodyAlign = definition.bodyTextAlign ? `text-align: ${definition.bodyTextAlign};` : "";

	const badgeHtml = headerBadge
		? `<div style="${definition.badgeStyle || "display:inline-block;background:#ffc445;color:#1f2937;font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:10px;"}">${headerBadge}</div>`
		: "";

	const headerHtml = definition.hasHeader
		? `<div class="header" style="background: ${safeBg}; color: ${headerTextColor}; padding: ${headerPadding}; text-align: ${headerAlign}; ${headerBorderBottom}">
				${badgeHtml}
				${headerTitle ? `<h1 style="margin: 0; font-size: 22px; line-height: 1.3; color: ${headerTextColor};">${headerTitle}</h1>` : ""}
				${headerSubtitle ? `<p style="margin: 8px 0 0 0; font-size: 15px; opacity: 0.94; color: ${headerTextColor};">${headerSubtitle}</p>` : ""}
			</div>`
		: "";

	const footerHtml =
		definition.hasFooter && footerText
			? `<div class="footer">${footerText}</div>`
			: "";

	const html = buildShellHtml({
		definition,
		maxWidth,
		headerHtml,
		bodyHtml,
		bodyAlign,
		footerHtml,
	});

	// Build plain text version
	const plainBodyParts: string[] = [];
	if (definition.hasHeader) {
		const rawTitle = interpolatePlaceholders(resolved.headerTitle, variables, {}, { escapeValues: false });
		const rawSub = interpolatePlaceholders(resolved.headerSubtitle, variables, {}, { escapeValues: false });
		if (rawTitle) plainBodyParts.push(rawTitle);
		if (rawSub) plainBodyParts.push(rawSub);
	}
	// Escape variable values before htmlToPlainText so literal angle brackets (e.g. "Aarav <Test>")
	// are decoded back cleanly instead of being stripped as HTML tags.
	const escapedTextBlocks: Record<string, string> = {};
	for (const [key, val] of Object.entries(textBlocks)) {
		escapedTextBlocks[key] = escapeHtml(val).replace(/\n/g, "<br />");
	}
	const plainBodyHtml = interpolatePlaceholders(safeBodyTemplate, variables, { ...blocks, ...escapedTextBlocks }, { escapeValues: true });
	const convertedBody = htmlToPlainText(plainBodyHtml);
	if (convertedBody) plainBodyParts.push(convertedBody);
	if (definition.hasFooter && resolved.footerText) {
		plainBodyParts.push(
			htmlToPlainText(interpolatePlaceholders(resolved.footerText, variables, {}, { escapeValues: false })),
		);
	}
	const text = plainBodyParts.filter(Boolean).join("\n\n");

	return { subject, html, text };
}

function buildShellHtml({
	definition,
	maxWidth,
	headerHtml,
	bodyHtml,
	bodyAlign,
	footerHtml,
}: {
	definition: EmailTemplateDefinition;
	maxWidth: number;
	headerHtml: string;
	bodyHtml: string;
	bodyAlign: string;
	footerHtml: string;
}): string {
	const sharedBlockCss = `
		.content p { margin: 0 0 12px 0; }
		.content ul, .content ol { margin: 10px 0 14px 0; padding-left: 22px; }
		.content li { margin: 6px 0; }
		.content a { color: #991b1b; }
		.content img { max-width: 100%; height: auto; }
		.content hr { border: 0; border-top: 2px solid #e7e5e4; margin: 24px 0; }
		.id-box { background: #f5f5f4; border-left: 4px solid #CC0000; padding: 16px 18px; margin: 18px 0; border-radius: 6px; }
		.notice-box { background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #d97706; padding: 18px; margin: 20px 0; border-radius: 6px; }
		.steps-box { background: #fafaf9; border: 1px solid #e7e5e4; padding: 18px; margin: 18px 0; border-radius: 6px; }
		.box { background: #f0fdf4; border-left: 4px solid #10b981; padding: 16px; margin: 20px 0; border-radius: 5px; }
		.success-box { background: #d1fae5; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
		.warning-box { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 20px; margin: 20px 0; border-radius: 5px; }
		.warning { background: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 5px; margin: 20px 0; }
		.welcome-box { background: #ffffff; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
		.donation-details { background: #f9fafb; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0; border-radius: 5px; }
		.features, .feature-list, .benefits-list { background: #f9fafb; padding: 20px; border-radius: 6px; margin: 20px 0; }
		.code-box { background: #f8f9fa; border: 2px solid #ffc445; padding: 20px; margin: 20px 0; border-radius: 8px; text-align: center; }
		.code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #FF7722; font-family: monospace; }
		.pin-card { background: #fffbeb; border: 2px dashed #f59e0b; border-radius: 12px; padding: 20px; text-align: center; margin: 20px 0; }
		.pin-code { font-size: 36px; font-weight: 800; letter-spacing: 0.18em; color: #991b1b; font-family: monospace; margin: 8px 0; }
		.mantra-box { background: #fff5f5; border: 2px dashed #ff6b6b; padding: 20px; margin: 20px 0; border-radius: 10px; text-align: center; }
		.mantra-sanskrit { font-size: 22px; color: #b71c1c; font-weight: bold; margin-bottom: 10px; display: block; }
		.age-badge { background: #ff6b6b; color: white; padding: 8px 20px; border-radius: 25px; display: inline-block; font-weight: bold; margin: 10px 0; }
		.button { display: inline-block; background: #CC0000; color: #ffffff !important; padding: 12px 26px; text-decoration: none; border-radius: 6px; margin: 14px 0; font-weight: bold; font-size: 14px; }
		${definition.extraCss || ""}
	`;

	switch (definition.shellVariant) {
		case "card_stone":
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #1c1917; background-color: #fafaf9; margin: 0; padding: 20px; }
		.container { max-width: ${maxWidth}px; margin: 0 auto; }
		.card { background: #ffffff; border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden; }
		.content { padding: 26px 24px; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { text-align: center; margin-top: 16px; color: #78716c; font-size: 12px; padding: 0 12px; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="container">
		<div class="card">
			${headerHtml}
			<div class="content">${bodyHtml}</div>
		</div>
		${footerHtml}
	</div>
</body>
</html>`;

		case "card_gray":
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; background-color: #f9fafb; margin: 0; padding: 20px; }
		.wrapper { max-width: ${maxWidth}px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; }
		.content { padding: 24px; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { background: #f3f4f6; padding: 14px 24px; font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="wrapper">
		${headerHtml}
		<div class="content">${bodyHtml}</div>
		${footerHtml}
	</div>
</body>
</html>`;

		case "card_wrapper":
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; background-color: #f9fafb; margin: 0; padding: 20px; }
		.wrapper { max-width: ${maxWidth}px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; }
		.content { padding: 28px 24px; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { background: #f3f4f6; padding: 16px 24px; font-size: 12px; color: #6b7280; text-align: center; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="wrapper">
		${headerHtml}
		<div class="content">${bodyHtml}</div>
		${footerHtml}
	</div>
</body>
</html>`;

		case "compact_admin":
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #111827; background-color: #f9fafb; margin: 0; padding: 20px; }
		.wrapper { max-width: ${maxWidth}px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; }
		.content { padding: 24px; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { padding: 12px 24px; font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #f3f4f6; background: #f9fafb; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="wrapper">
		${headerHtml}
		<div class="content">${bodyHtml}</div>
		${footerHtml}
	</div>
</body>
</html>`;

		case "simple_contact":
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #1c1917; background-color: #fafaf9; margin: 0; padding: 20px; }
		.container { max-width: ${maxWidth}px; margin: 0 auto; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 10px; overflow: hidden; }
		.content { padding: 24px; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { padding: 12px 24px; text-align: center; color: #78716c; font-size: 12px; background: #fafaf9; border-top: 1px solid #e7e5e4; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="container">
		${headerHtml}
		<div class="content">${bodyHtml}</div>
		${footerHtml}
	</div>
</body>
</html>`;

		case "classic":
		default:
			return `<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<style>
		body { font-family: Arial, sans-serif; line-height: 1.6; color: #333333; background-color: #f5f5f4; margin: 0; padding: 20px; }
		.container { max-width: ${maxWidth}px; margin: 0 auto; }
		.header { border-radius: 10px 10px 0 0; }
		.content { background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; border: 1px solid #e7e5e4; border-top: 0; font-size: 14px; line-height: 1.6; ${bodyAlign} }
		.footer { text-align: center; margin-top: 18px; color: #666666; font-size: 12px; }
		${sharedBlockCss}
	</style>
</head>
<body>
	<div class="container">
		${headerHtml}
		<div class="content">${bodyHtml}</div>
		${footerHtml}
	</div>
</body>
</html>`;
	}
}

/**
 * Builds sample variables map from a template definition for live previews and test sends.
 */
export function getSampleVariables(definition: EmailTemplateDefinition): Record<string, string> {
	const map: Record<string, string> = {};
	for (const v of definition.variables) {
		if (!v.isBlock) {
			map[v.key] = v.sampleValue;
		}
	}
	return map;
}

/**
 * Renders a live preview / test email using sample values and sample HTML blocks.
 */
export function renderSamplePreview(
	definition: EmailTemplateDefinition,
	overrideOrDraft?: EmailTemplateOverride | EmailTemplateEditorDraft | null,
	language: EmailTemplateLanguage = "en",
): RenderedEmailOutput {
	const defaults = getLocalizedDefaults(definition, language);
	const resolved: ResolvedEmailTemplate =
		overrideOrDraft && "key" in overrideOrDraft
			? resolveTemplateWithOverride(definition, overrideOrDraft, language)
			: overrideOrDraft
				? {
						key: definition.key,
						language,
						subject: overrideOrDraft.subject || defaults.subject,
						headerTitle: overrideOrDraft.headerTitle ?? defaults.headerTitle,
						headerSubtitle: overrideOrDraft.headerSubtitle ?? defaults.headerSubtitle,
						headerBadge: overrideOrDraft.headerBadge ?? defaults.headerBadge ?? "",
						headerBackground: overrideOrDraft.headerBackground || definition.headerBackground,
						bodyHtml: overrideOrDraft.bodyHtml || defaults.bodyHtml,
						footerText: overrideOrDraft.footerText ?? defaults.footerText,
						isCustomized: true,
					}
				: resolveTemplateWithOverride(definition, null, language);

	return renderEmailFromResolved(
		definition,
		resolved,
		getSampleVariables(definition),
		defaults.sampleBlocks || definition.sampleBlocks || {},
	);
}
