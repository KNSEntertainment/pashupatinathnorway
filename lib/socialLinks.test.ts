import assert from "node:assert/strict";
import {
	resolveSocialLinks,
	resolveYouTubeChannelUrl,
	sanitizeSocialUrl,
	validateSocialField,
} from "./socialLinks";
import { YOUTUBE_CHANNEL_URL } from "./videoGuides";

export function runSocialLinksUnitTests(): void {
	// Sanitization
	assert.equal(
		sanitizeSocialUrl("  https://www.facebook.com/pashupatinath  "),
		"https://www.facebook.com/pashupatinath",
	);
	assert.equal(
		sanitizeSocialUrl("http://instagram.com/temple"),
		"http://instagram.com/temple",
	);
	assert.equal(sanitizeSocialUrl(""), null);
	assert.equal(sanitizeSocialUrl("   "), null);
	assert.equal(sanitizeSocialUrl("javascript:alert(1)"), null);
	assert.equal(sanitizeSocialUrl("not-a-url"), null);
	assert.equal(sanitizeSocialUrl("https://localhost"), null);

	// Field validation (empty allowed for clearing)
	assert.deepEqual(validateSocialField("", "YouTube"), { valid: true, value: "" });
	assert.deepEqual(validateSocialField(undefined, "YouTube"), { valid: true, value: "" });
	assert.deepEqual(validateSocialField("https://www.youtube.com/@test", "YouTube"), {
		valid: true,
		value: "https://www.youtube.com/@test",
	});
	const invalid = validateSocialField("ftp://example.com", "LinkedIn");
	assert.equal(invalid.valid, false);

	// Resolving links with fallbacks and omissions
	const defaultsOnly = resolveSocialLinks({});
	assert.deepEqual(
		defaultsOnly.map((l) => l.key),
		["youtube"],
	);
	assert.equal(defaultsOnly[0].href, YOUTUBE_CHANNEL_URL);

	const full = resolveSocialLinks({
		facebook: "https://facebook.com/temple",
		youtube: "https://www.youtube.com/@CustomChannel",
		instagram: "https://instagram.com/temple",
		linkedin: "https://linkedin.com/company/temple",
	});
	assert.deepEqual(
		full.map((l) => l.key),
		["facebook", "youtube", "instagram", "linkedin"],
	);
	assert.equal(full[1].href, "https://www.youtube.com/@CustomChannel");

	// YouTube helper
	assert.equal(resolveYouTubeChannelUrl(null), YOUTUBE_CHANNEL_URL);
	assert.equal(
		resolveYouTubeChannelUrl({ youtube: "https://www.youtube.com/@Override" }),
		"https://www.youtube.com/@Override",
	);
	assert.equal(resolveYouTubeChannelUrl({ youtube: "javascript:alert(1)" }), YOUTUBE_CHANNEL_URL);
}
