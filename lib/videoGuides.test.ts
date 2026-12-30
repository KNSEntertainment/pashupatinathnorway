import assert from "node:assert/strict";
import {
	extractYouTubeVideoId,
	getYouTubeEmbedUrl,
	getYouTubeThumbnailUrl,
	isValidDuration,
	isValidVideoGuideCategory,
	normalizeLocalizedText,
	pickInitialFeaturedIndex,
	resolveLocalizedText,
} from "./videoGuides";

export function runVideoGuideUnitTests(): void {
	// YouTube ID extraction across formats
	assert.equal(
		extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
		"dQw4w9WgXcQ",
	);
	assert.equal(
		extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=abc123&t=42"),
		"dQw4w9WgXcQ",
	);
	assert.equal(
		extractYouTubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"),
		"dQw4w9WgXcQ",
	);
	assert.equal(
		extractYouTubeVideoId("https://www.youtube.com/shorts/abcDEF123_-"),
		"abcDEF123_-",
	);
	assert.equal(
		extractYouTubeVideoId("https://www.youtube.com/live/xyz78901234"),
		"xyz78901234",
	);
	assert.equal(extractYouTubeVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");

	// Rejected invalid / untrusted URLs
	assert.equal(extractYouTubeVideoId(""), null);
	assert.equal(extractYouTubeVideoId("https://vimeo.com/123456789"), null);
	assert.equal(extractYouTubeVideoId("javascript:alert(1)"), null);
	assert.equal(extractYouTubeVideoId("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
	assert.equal(extractYouTubeVideoId("https://youtube.com/watch?v=short"), null);

	// URL helpers
	assert.equal(
		getYouTubeThumbnailUrl("dQw4w9WgXcQ"),
		"https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
	);
	assert.equal(
		getYouTubeEmbedUrl("dQw4w9WgXcQ", true),
		"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&autoplay=1",
	);

	// Duration validation
	assert.equal(isValidDuration(""), true);
	assert.equal(isValidDuration("3:45"), true);
	assert.equal(isValidDuration("12:05"), true);
	assert.equal(isValidDuration("1:02:30"), true);
	assert.equal(isValidDuration("3:99"), false);
	assert.equal(isValidDuration("invalid"), false);

	// Category validation
	assert.equal(isValidVideoGuideCategory("membership"), true);
	assert.equal(isValidVideoGuideCategory("transparency"), true);
	assert.equal(isValidVideoGuideCategory("unknown"), false);

	// Localization normalization & fallback
	assert.deepEqual(normalizeLocalizedText("  Hello  "), { en: "Hello", no: "", ne: "" });
	assert.equal(resolveLocalizedText({ en: "Guide", no: "", ne: "गाइड" }, "no"), "Guide");
	assert.equal(resolveLocalizedText({ en: "Guide", no: "Veiledning", ne: "" }, "no"), "Veiledning");
	assert.equal(resolveLocalizedText({ en: "Guide", no: "", ne: "गाइड" }, "ne"), "गाइड");

	// Featured selection
	assert.equal(
		pickInitialFeaturedIndex([{ isFeatured: false }, { isFeatured: true }, { isFeatured: false }]),
		1,
	);
	assert.equal(pickInitialFeaturedIndex([{ isFeatured: false }, { isFeatured: false }]), 0);
}
