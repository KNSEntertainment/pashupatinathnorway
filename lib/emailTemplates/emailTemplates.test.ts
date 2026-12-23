import assert from "node:assert/strict";
import { EMAIL_TEMPLATES, getEmailTemplateDefinition, isValidEmailTemplateKey } from "./registry";
import {
	escapeHtml,
	htmlToPlainText,
	interpolatePlaceholders,
	renderEmailFromResolved,
	renderSamplePreview,
	resolveTemplateWithOverride,
	sanitizeCssBackground,
	sanitizeEmailBodyHtml,
} from "./renderer";
import { EMAIL_TEMPLATE_CATEGORIES } from "./types";

export function runEmailTemplateUnitTests(): void {
	// 1. All 30 templates registered with unique keys and valid categories
	assert.equal(EMAIL_TEMPLATES.length, 30, "Expected 30 registered email templates");
	const seenKeys = new Set<string>();
	const validCategories = new Set(EMAIL_TEMPLATE_CATEGORIES.map((c) => c.id));

	for (const tpl of EMAIL_TEMPLATES) {
		assert.ok(!seenKeys.has(tpl.key), `Duplicate template key: ${tpl.key}`);
		seenKeys.add(tpl.key);
		assert.ok(validCategories.has(tpl.category), `Invalid category "${tpl.category}" for ${tpl.key}`);
		assert.ok(tpl.name.trim().length > 0, `Missing name for ${tpl.key}`);
		assert.ok(tpl.subject.trim().length > 0, `Missing subject for ${tpl.key}`);
		assert.ok(tpl.bodyHtml.trim().length > 0, `Missing bodyHtml for ${tpl.key}`);
		assert.equal(isValidEmailTemplateKey(tpl.key), true);
		assert.equal(getEmailTemplateDefinition(tpl.key)?.key, tpl.key);

		// Every category has non-empty preview output and NO unreplaced {{...}} tokens
		const preview = renderSamplePreview(tpl);
		assert.ok(preview.subject.trim().length > 0, `Empty preview subject for ${tpl.key}`);
		assert.ok(preview.html.includes("<!DOCTYPE html>"), `Missing doctype in ${tpl.key}`);
		assert.ok(preview.text.trim().length > 0, `Empty preview text for ${tpl.key}`);
		assert.equal(/\{\{[^}]+\}\}/.test(preview.subject), false, `Unreplaced token in subject of ${tpl.key}: ${preview.subject}`);
		assert.equal(/\{\{[^}]+\}\}/.test(preview.html), false, `Unreplaced token in HTML of ${tpl.key}`);
	}

	// 2. Every category tab has at least 1 template
	for (const cat of EMAIL_TEMPLATE_CATEGORIES) {
		const count = EMAIL_TEMPLATES.filter((t) => t.category === cat.id).length;
		assert.ok(count > 0, `Category ${cat.id} should have at least one template`);
	}

	// 3. XSS sanitization & HTML escaping
	assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
	const dirty = `<p onclick="evil()">Hello</p><script>steal()</script><a href="javascript:alert(1)">Click</a><a href="https://nepalihindu.no">Safe</a>`;
	const cleaned = sanitizeEmailBodyHtml(dirty);
	assert.equal(cleaned.includes("<script"), false);
	assert.equal(cleaned.includes("onclick"), false);
	assert.equal(cleaned.includes("javascript:"), false);
	assert.equal(cleaned.includes('href="https://nepalihindu.no"'), true);

	assert.equal(sanitizeCssBackground("url(javascript:alert(1))", "#991b1b"), "#991b1b");
	assert.equal(sanitizeCssBackground("#CC0000;background:red", "#991b1b"), "#991b1b");
	assert.equal(sanitizeCssBackground("linear-gradient(135deg, #CC0000 0%, #990000 100%)", "#991b1b"), "linear-gradient(135deg, #CC0000 0%, #990000 100%)");

	// 4. Placeholder interpolation escapes variables but preserves trusted blocks
	const interpolated = interpolatePlaceholders(
		"<p>{{name}}</p>{{box}}",
		{ name: "Sita <Sharma>" },
		{ box: '<div class="ok">Trusted</div>' },
		{ escapeValues: true },
	);
	assert.equal(interpolated, '<p>Sita &lt;Sharma&gt;</p><div class="ok">Trusted</div>');

	// 5. Override merging falls back cleanly per field
	const def = getEmailTemplateDefinition("children_member_welcome")!;
	const merged = resolveTemplateWithOverride(def, {
		key: "children_member_welcome",
		subject: "Custom Welcome {{name}}",
		bodyHtml: "<p>Custom body for <strong>{{name}}</strong> ({{membershipId}})</p>",
	});
	assert.equal(merged.isCustomized, true);
	assert.equal(merged.subject, "Custom Welcome {{name}}");
	assert.equal(merged.headerTitle, def.headerTitle);
	assert.equal(merged.footerText, def.footerText);

	const rendered = renderEmailFromResolved(def, merged, {
		name: "Aarav <Test>",
		membershipId: "PNT-2026-9999",
	});
	assert.equal(rendered.subject, "Custom Welcome Aarav <Test>");
	assert.ok(rendered.html.includes("Aarav &lt;Test&gt;"));
	assert.ok(rendered.html.includes("PNT-2026-9999"));
	assert.ok(rendered.text.includes("Custom body for Aarav <Test> (PNT-2026-9999)"));

	// 6. Plain-text conversion
	assert.equal(htmlToPlainText("<p>Hello <strong>World</strong></p><ul><li>One</li><li>Two</li></ul>"), "Hello World\n\n• One\n• Two");

	// 7. General member welcome: pure English vs pure Nepali (no bilingual bleed!)
	const welcomeEn = renderSamplePreview(getEmailTemplateDefinition("general_member_welcome")!, null, "en");
	assert.ok(welcomeEn.html.includes("Welcome to Pashupatinath Norway Temple"));
	assert.ok(welcomeEn.html.includes("https://person.brreg.no/en/minside/tros-og-livssyn"));
	assert.ok(welcomeEn.html.includes("utmeldingsblankett-juli2006.pdf"));
	assert.equal(welcomeEn.html.includes("पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ"), false, "EN email should not include Nepali copy");

	const welcomeNe = renderSamplePreview(getEmailTemplateDefinition("general_member_welcome")!, null, "ne");
	assert.ok(welcomeNe.html.includes("पशुपतिनाथ नर्वे मन्दिरमा स्वागत छ"));
	assert.ok(welcomeNe.html.includes("https://person.brreg.no/en/minside/tros-og-livssyn"));
	assert.equal(welcomeNe.html.includes("Welcome to Pashupatinath Norway Temple!"), false, "NE email should not include English heading");

	// 8. BRREG follow-up: pure English vs pure Nepali
	const brregEn = renderSamplePreview(getEmailTemplateDefinition("brreg_verification_followup")!, null, "en");
	assert.ok(brregEn.subject.includes("BRREG Membership Verification Follow-up"));
	assert.equal(brregEn.subject.includes("प्रमाणीकरण"), false);
	const brregNe = renderSamplePreview(getEmailTemplateDefinition("brreg_verification_followup")!, null, "ne");
	assert.ok(brregNe.subject.includes("प्रमाणीकरण"));

	// 9. Every template renders cleanly in BOTH English and Nepali without unreplaced tokens
	for (const tpl of EMAIL_TEMPLATES) {
		for (const lang of ["en", "ne"] as const) {
			const preview = renderSamplePreview(tpl, null, lang);
			assert.ok(preview.subject.trim().length > 0, `Empty ${lang} subject for ${tpl.key}`);
			assert.equal(/\{\{[^}]+\}\}/.test(preview.subject), false, `Unreplaced token in ${lang} subject of ${tpl.key}`);
			assert.equal(/\{\{[^}]+\}\}/.test(preview.html), false, `Unreplaced token in ${lang} HTML of ${tpl.key}`);
		}
	}

	// 10. Birthday wish supports English for EN preference and Nepali for NE preference
	const bdayEn = renderSamplePreview(getEmailTemplateDefinition("birthday_wish")!, null, "en");
	assert.ok(bdayEn.subject.includes("Happy Birthday"));
	const bdayNe = renderSamplePreview(getEmailTemplateDefinition("birthday_wish")!, null, "ne");
	assert.ok(bdayNe.subject.includes("जन्मदिनको शुभकामना"));
}
