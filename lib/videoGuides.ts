export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@NepaliHinduSamfunn";

export const VIDEO_GUIDE_CATEGORIES = [
	"membership",
	"dashboard",
	"donations",
	"transparency",
	"events",
	"general",
] as const;

export type VideoGuideCategory = (typeof VIDEO_GUIDE_CATEGORIES)[number];

export interface LocalizedText {
	en: string;
	no: string;
	ne: string;
}

export interface VideoGuidePublicItem {
	id: string;
	title: string;
	description: string;
	youtubeUrl: string;
	youtubeVideoId: string;
	category: VideoGuideCategory;
	duration: string;
	order: number;
	isActive: boolean;
	isFeatured: boolean;
	thumbnailUrl: string;
	createdAt?: string;
	updatedAt?: string;
}

export interface VideoGuideAdminItem {
	id: string;
	title: LocalizedText;
	description: LocalizedText;
	youtubeUrl: string;
	youtubeVideoId: string;
	category: VideoGuideCategory;
	duration: string;
	order: number;
	isActive: boolean;
	isFeatured: boolean;
	thumbnailUrl: string;
	createdAt?: string;
	updatedAt?: string;
}

export const VIDEO_GUIDE_CATEGORY_LABELS: Record<VideoGuideCategory, string> = {
	membership: "Membership",
	dashboard: "Member Dashboard",
	donations: "Donations",
	transparency: "Transparency",
	events: "Events & Bookings",
	general: "General FAQ",
};

const YOUTUBE_VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_YOUTUBE_HOSTS = new Set([
	"youtube.com",
	"www.youtube.com",
	"m.youtube.com",
	"music.youtube.com",
	"youtube-nocookie.com",
	"www.youtube-nocookie.com",
	"youtu.be",
	"www.youtu.be",
]);

/**
 * Extracts a validated 11-character YouTube video ID from standard YouTube URLs
 * (watch, youtu.be, embed, shorts, live, v) or a raw 11-character video ID.
 */
export function extractYouTubeVideoId(input: string): string | null {
	if (!input || typeof input !== "string") return null;
	const trimmed = input.trim();
	if (!trimmed) return null;

	// Allow raw 11-char ID
	if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
		return trimmed;
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return null;
	}

	if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
		return null;
	}

	const host = parsed.hostname.toLowerCase();
	if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
		return null;
	}

	let candidate: string | null = null;

	if (host === "youtu.be" || host === "www.youtu.be") {
		const segments = parsed.pathname.split("/").filter(Boolean);
		candidate = segments[0] ?? null;
	} else {
		const vParam = parsed.searchParams.get("v");
		if (vParam) {
			candidate = vParam;
		} else {
			const segments = parsed.pathname.split("/").filter(Boolean);
			if (
				segments.length >= 2 &&
				["embed", "shorts", "live", "v"].includes(segments[0])
			) {
				candidate = segments[1];
			}
		}
	}

	if (!candidate || !YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) {
		return null;
	}

	return candidate;
}

export function getYouTubeThumbnailUrl(
	videoId: string,
	quality: "mqdefault" | "hqdefault" | "sddefault" | "maxresdefault" = "hqdefault",
): string {
	return `https://img.youtube.com/vi/${videoId}/${quality}.jpg`;
}

export function getYouTubeEmbedUrl(videoId: string, autoplay = false): string {
	const params = new URLSearchParams({
		rel: "0",
		modestbranding: "1",
	});
	if (autoplay) {
		params.set("autoplay", "1");
	}
	return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function getYouTubeWatchUrl(videoId: string): string {
	return `https://www.youtube.com/watch?v=${videoId}`;
}

export function isValidVideoGuideCategory(value: unknown): value is VideoGuideCategory {
	return (
		typeof value === "string" &&
		(VIDEO_GUIDE_CATEGORIES as readonly string[]).includes(value)
	);
}

export function isValidDuration(value: string): boolean {
	const trimmed = value.trim();
	if (!trimmed) return true;
	// Accepts M:SS, MM:SS, H:MM:SS, or HH:MM:SS
	return /^(\d{1,2}:)?[0-5]?\d:[0-5]\d$/.test(trimmed);
}

export function normalizeLocalizedText(input: unknown): LocalizedText {
	if (typeof input === "string") {
		return { en: input.trim(), no: "", ne: "" };
	}
	if (input && typeof input === "object") {
		const record = input as Record<string, unknown>;
		return {
			en: typeof record.en === "string" ? record.en.trim() : "",
			no: typeof record.no === "string" ? record.no.trim() : "",
			ne: typeof record.ne === "string" ? record.ne.trim() : "",
		};
	}
	return { en: "", no: "", ne: "" };
}

export function resolveLocalizedText(
	field: unknown,
	locale: string,
	fallback = "en",
): string {
	if (typeof field === "string") return field;
	if (!field || typeof field !== "object") return "";
	const record = field as Record<string, unknown>;
	const localized = record[locale];
	if (typeof localized === "string" && localized.trim()) return localized.trim();
	const fb = record[fallback];
	if (typeof fb === "string" && fb.trim()) return fb.trim();
	const anyVal = [record.en, record.no, record.ne].find(
		(v) => typeof v === "string" && v.trim(),
	);
	return typeof anyVal === "string" ? anyVal.trim() : "";
}

export function pickInitialFeaturedIndex<T extends { isFeatured?: boolean }>(
	items: T[],
): number {
	const featuredIdx = items.findIndex((item) => Boolean(item.isFeatured));
	return featuredIdx >= 0 ? featuredIdx : 0;
}

export function formatCategoryFallbackLabel(category: VideoGuideCategory): string {
	return VIDEO_GUIDE_CATEGORY_LABELS[category] ?? "General FAQ";
}

export interface RawVideoGuideDoc {
	_id?: unknown;
	id?: string;
	title?: unknown;
	description?: unknown;
	youtubeUrl?: string;
	youtubeVideoId?: string;
	category?: string;
	duration?: string;
	order?: number;
	isActive?: boolean;
	isFeatured?: boolean;
	createdAt?: Date | string;
	updatedAt?: Date | string;
}

function resolveDocId(doc: RawVideoGuideDoc): string {
	if (typeof doc.id === "string" && doc.id) return doc.id;
	if (typeof doc._id === "string") return doc._id;
	if (doc._id && typeof (doc._id as { toString?: () => string }).toString === "function") {
		return (doc._id as { toString: () => string }).toString();
	}
	return "";
}

function toIsoString(value?: Date | string): string | undefined {
	if (!value) return undefined;
	if (typeof value === "string") return value;
	return value.toISOString();
}

export function serializeVideoGuidePublic(
	doc: RawVideoGuideDoc,
	locale: string,
): VideoGuidePublicItem {
	const videoId = doc.youtubeVideoId || extractYouTubeVideoId(doc.youtubeUrl || "") || "";
	const category: VideoGuideCategory = isValidVideoGuideCategory(doc.category)
		? doc.category
		: "general";
	return {
		id: resolveDocId(doc),
		title: resolveLocalizedText(doc.title, locale),
		description: resolveLocalizedText(doc.description, locale),
		youtubeUrl: doc.youtubeUrl || (videoId ? getYouTubeWatchUrl(videoId) : ""),
		youtubeVideoId: videoId,
		category,
		duration: typeof doc.duration === "string" ? doc.duration.trim() : "",
		order: typeof doc.order === "number" ? doc.order : 0,
		isActive: doc.isActive !== false,
		isFeatured: Boolean(doc.isFeatured),
		thumbnailUrl: videoId ? getYouTubeThumbnailUrl(videoId, "hqdefault") : "",
		createdAt: toIsoString(doc.createdAt),
		updatedAt: toIsoString(doc.updatedAt),
	};
}

export function serializeVideoGuideAdmin(doc: RawVideoGuideDoc): VideoGuideAdminItem {
	const videoId = doc.youtubeVideoId || extractYouTubeVideoId(doc.youtubeUrl || "") || "";
	const category: VideoGuideCategory = isValidVideoGuideCategory(doc.category)
		? doc.category
		: "general";
	return {
		id: resolveDocId(doc),
		title: normalizeLocalizedText(doc.title),
		description: normalizeLocalizedText(doc.description),
		youtubeUrl: doc.youtubeUrl || (videoId ? getYouTubeWatchUrl(videoId) : ""),
		youtubeVideoId: videoId,
		category,
		duration: typeof doc.duration === "string" ? doc.duration.trim() : "",
		order: typeof doc.order === "number" ? doc.order : 0,
		isActive: doc.isActive !== false,
		isFeatured: Boolean(doc.isFeatured),
		thumbnailUrl: videoId ? getYouTubeThumbnailUrl(videoId, "hqdefault") : "",
		createdAt: toIsoString(doc.createdAt),
		updatedAt: toIsoString(doc.updatedAt),
	};
}
