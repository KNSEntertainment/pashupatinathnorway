import { YOUTUBE_CHANNEL_URL } from "@/lib/videoGuides";

export type SocialPlatformKey = "facebook" | "youtube" | "instagram" | "linkedin";

export interface SocialPlatformConfig {
	key: SocialPlatformKey;
	label: string;
	placeholder: string;
	footerHoverClass: string;
	compactHoverClass: string;
	fallbackUrl?: string;
}

export interface SocialSettingsInput {
	facebook?: string | null;
	youtube?: string | null;
	instagram?: string | null;
	linkedin?: string | null;
}

export interface ResolvedSocialLink {
	key: SocialPlatformKey;
	label: string;
	href: string;
	footerHoverClass: string;
	compactHoverClass: string;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformConfig[] = [
	{
		key: "facebook",
		label: "Facebook",
		placeholder: "https://www.facebook.com/...",
		footerHoverClass: "hover:bg-[#1877F2] hover:border-[#1877F2]",
		compactHoverClass: "hover:bg-[#1877F2] hover:text-white",
	},
	{
		key: "youtube",
		label: "YouTube",
		placeholder: "https://www.youtube.com/@NepaliHinduSamfunn",
		footerHoverClass: "hover:bg-brand_secondary hover:border-brand_secondary",
		compactHoverClass: "hover:bg-brand_secondary hover:text-white",
		fallbackUrl: YOUTUBE_CHANNEL_URL,
	},
	{
		key: "instagram",
		label: "Instagram",
		placeholder: "https://www.instagram.com/...",
		footerHoverClass: "hover:bg-pink-600 hover:border-pink-600",
		compactHoverClass: "hover:bg-pink-600 hover:text-white",
	},
	{
		key: "linkedin",
		label: "LinkedIn",
		placeholder: "https://www.linkedin.com/company/...",
		footerHoverClass: "hover:bg-[#0A66C2] hover:border-[#0A66C2]",
		compactHoverClass: "hover:bg-[#0A66C2] hover:text-white",
	},
] as const;

export const SOCIAL_KEYS: readonly SocialPlatformKey[] = SOCIAL_PLATFORMS.map((p) => p.key);

export const SETTING_ALLOWED_FIELDS = [
	"name",
	"about",
	"address",
	"email",
	"phone",
	"mobile",
	"facebook",
	"youtube",
	"instagram",
	"linkedin",
	"businessHoursMF",
	"companyLogo",
	"organizationNumber",
	"dateOfEstablishment",
	"website",
] as const;

/**
 * Safely validates and normalizes an external social media URL.
 * Allows only http/https schemes and returns null for empty or invalid values.
 */
export function sanitizeSocialUrl(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return null;
	}

	if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
		return null;
	}

	if (!parsed.hostname || !parsed.hostname.includes(".")) {
		return null;
	}

	return parsed.toString();
}

/**
 * Validates a social URL field coming from the admin form or API.
 * Empty values are allowed so admins can clear previously saved links.
 */
export function validateSocialField(
	raw: unknown,
	label = "URL",
): { valid: true; value: string } | { valid: false; error: string } {
	if (raw === undefined || raw === null) {
		return { valid: true, value: "" };
	}
	if (typeof raw !== "string") {
		return { valid: false, error: `${label} must be a valid URL.` };
	}
	const trimmed = raw.trim();
	if (!trimmed) {
		return { valid: true, value: "" };
	}
	const sanitized = sanitizeSocialUrl(trimmed);
	if (!sanitized) {
		return {
			valid: false,
			error: `${label} must be a valid http:// or https:// URL.`,
		};
	}
	return { valid: true, value: sanitized };
}

/**
 * Resolves the active, sanitized social links in display order.
 * Platforms with no valid URL (and no fallback) are omitted.
 */
export function resolveSocialLinks(
	setting?: SocialSettingsInput | null,
): ResolvedSocialLink[] {
	const links: ResolvedSocialLink[] = [];
	for (const platform of SOCIAL_PLATFORMS) {
		const configured = setting ? sanitizeSocialUrl(setting[platform.key]) : null;
		const href = configured ?? platform.fallbackUrl ?? null;
		if (!href) continue;

		links.push({
			key: platform.key,
			label: platform.label,
			href,
			footerHoverClass: platform.footerHoverClass,
			compactHoverClass: platform.compactHoverClass,
		});
	}
	return links;
}

/**
 * Returns the configured YouTube channel URL from settings, or the default fallback.
 */
export function resolveYouTubeChannelUrl(
	setting?: SocialSettingsInput | null,
): string {
	return sanitizeSocialUrl(setting?.youtube) ?? YOUTUBE_CHANNEL_URL;
}
