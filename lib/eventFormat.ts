export const EVENT_MODES = ["physical", "online", "hybrid"] as const;
export type EventMode = (typeof EVENT_MODES)[number];

export const ONLINE_PLATFORMS = [
	"Zoom",
	"Google Meet",
	"Microsoft Teams",
	"YouTube Live",
	"Facebook Live",
	"Other",
] as const;

export interface EventFormatFields {
	eventMode?: EventMode | string | null;
	eventvenue?: string | null;
	onlineMeetingLink?: string | null;
	onlinePlatform?: string | null;
	memberPrice?: number | string | null;
	guestPrice?: number | string | null;
	meetingLinkRestricted?: boolean;
}

export function normalizeEventMode(value: unknown): EventMode {
	if (typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		if (normalized === "online" || normalized === "hybrid" || normalized === "physical") {
			return normalized;
		}
	}
	return "physical";
}

export function isOnlineOnlyEvent(event?: EventFormatFields | null): boolean {
	return normalizeEventMode(event?.eventMode) === "online";
}

export function isHybridEvent(event?: EventFormatFields | null): boolean {
	return normalizeEventMode(event?.eventMode) === "hybrid";
}

export function hasOnlineAccess(event?: EventFormatFields | null): boolean {
	const mode = normalizeEventMode(event?.eventMode);
	return mode === "online" || mode === "hybrid";
}

export function requiresInPersonPass(event?: EventFormatFields | null): boolean {
	return normalizeEventMode(event?.eventMode) !== "online";
}

export function isPaidEvent(event?: EventFormatFields | null): boolean {
	if (!event) return false;
	const memberPrice = Number(event.memberPrice);
	const guestPrice = Number(event.guestPrice);
	return (Number.isFinite(memberPrice) && memberPrice > 0) || (Number.isFinite(guestPrice) && guestPrice > 0);
}

export function isValidHttpUrl(value: unknown): value is string {
	if (typeof value !== "string") return false;
	const trimmed = value.trim();
	if (!trimmed) return false;
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

export function normalizeMeetingLink(value: unknown): string {
	if (typeof value !== "string") return "";
	const trimmed = value.trim();
	return isValidHttpUrl(trimmed) ? trimmed : "";
}

export function detectOnlinePlatform(url?: string | null): string {
	if (!url || !isValidHttpUrl(url)) return "";
	try {
		const host = new URL(url.trim()).hostname.toLowerCase();
		if (host.includes("zoom.us") || host.includes("zoom.com")) return "Zoom";
		if (host.includes("meet.google.com")) return "Google Meet";
		if (host.includes("teams.microsoft.com") || host.includes("teams.live.com")) return "Microsoft Teams";
		if (host.includes("youtube.com") || host.includes("youtu.be")) return "YouTube Live";
		if (host.includes("facebook.com") || host.includes("fb.watch") || host.includes("fb.me")) return "Facebook Live";
		return "";
	} catch {
		return "";
	}
}

export function getResolvedPlatform(event?: EventFormatFields | null): string {
	const explicit = typeof event?.onlinePlatform === "string" ? event.onlinePlatform.trim() : "";
	if (explicit && explicit !== "Other") return explicit;
	const detected = detectOnlinePlatform(event?.onlineMeetingLink);
	if (detected) return detected;
	return explicit === "Other" ? "" : explicit;
}

export function getEventFormatLabel(event?: EventFormatFields | null): string {
	const mode = normalizeEventMode(event?.eventMode);
	const platform = getResolvedPlatform(event);
	if (mode === "online") {
		return platform ? `Online · ${platform}` : "Online";
	}
	if (mode === "hybrid") {
		return platform ? `Hybrid · ${platform}` : "Hybrid";
	}
	return "In-Person";
}

export function getEventLocationSummary(event?: EventFormatFields | null): string {
	const mode = normalizeEventMode(event?.eventMode);
	const venue = typeof event?.eventvenue === "string" ? event.eventvenue.trim() : "";
	const platform = getResolvedPlatform(event);

	if (mode === "online") {
		return platform ? `Online · ${platform}` : "Online event";
	}
	if (mode === "hybrid") {
		if (venue) {
			return `${venue} · Also online${platform ? ` (${platform})` : ""}`;
		}
		return platform ? `Hybrid · ${platform}` : "Hybrid (In-person & Online)";
	}
	return venue;
}

export function getSafeMeetingLink(event?: EventFormatFields | null): string {
	if (!hasOnlineAccess(event)) return "";
	return normalizeMeetingLink(event?.onlineMeetingLink);
}

/**
 * Strips onlineMeetingLink for paid events when the viewer is not authorized
 * (not staff/admin and not registered for that event).
 */
export function sanitizeEventForViewer<T extends Record<string, unknown>>(
	event: T,
	options: { canViewPaidLink: boolean },
): T & { eventMode: EventMode; meetingLinkRestricted: boolean } {
	const mode = normalizeEventMode(event.eventMode);
	const paid = isPaidEvent(event as EventFormatFields);
	const hasLink = Boolean(normalizeMeetingLink(event.onlineMeetingLink));
	const shouldHideLink = (mode === "online" || mode === "hybrid") && paid && hasLink && !options.canViewPaidLink;

	const base = {
		...event,
		eventMode: mode,
		meetingLinkRestricted: shouldHideLink,
	};

	if (shouldHideLink) {
		return {
			...base,
			onlineMeetingLink: "",
		};
	}

	return base;
}
