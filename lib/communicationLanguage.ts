import crypto from "crypto";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import User from "@/models/User.Model";
import Subscriber from "@/models/Subscriber.Model";

export const COMMUNICATION_LANGUAGES = ["en", "ne"] as const;
export type CommunicationLanguage = (typeof COMMUNICATION_LANGUAGES)[number];

export const DEFAULT_COMMUNICATION_LANGUAGE: CommunicationLanguage = "en";

export const COMMUNICATION_LANGUAGE_META: ReadonlyArray<{
	value: CommunicationLanguage;
	label: string;
	nativeLabel: string;
	description: string;
}> = [
	{
		value: "en",
		label: "English",
		nativeLabel: "English",
		description: "Receive temple emails and updates in English only.",
	},
	{
		value: "ne",
		label: "Nepali",
		nativeLabel: "नेपाली",
		description: "मन्दिरका सबै इमेल र सूचनाहरू नेपाली भाषामा मात्र प्राप्त गर्नुहोस्।",
	},
];

export function normalizeCommunicationLanguage(value: unknown): CommunicationLanguage | null {
	if (typeof value !== "string") return null;
	const lower = value.trim().toLowerCase();
	if (lower === "en" || lower === "english") return "en";
	if (lower === "ne" || lower === "np" || lower === "nepali") return "ne";
	return null;
}

export function localeToCommunicationLanguage(locale?: string | null): CommunicationLanguage {
	if (!locale) return DEFAULT_COMMUNICATION_LANGUAGE;
	const lower = locale.trim().toLowerCase();
	if (lower === "ne" || lower.startsWith("/ne/") || lower.includes("/ne/")) {
		return "ne";
	}
	return "en";
}

function getSigningSecret(): string {
	return (
		process.env.EMAIL_PREFERENCE_SECRET ||
		process.env.NEXTAUTH_SECRET ||
		process.env.RESEND_API_KEY ||
		"pashupatinath-norway-comm-pref-dev"
	);
}

/**
 * Generates an HMAC-SHA256 token bound to the recipient's lowercase email
 * so non-logged-in members/subscribers can safely update their email language.
 */
export function createLanguagePreferenceToken(email: string): string {
	const normalized = email.trim().toLowerCase();
	return crypto
		.createHmac("sha256", getSigningSecret())
		.update(`comm-lang:${normalized}`)
		.digest("base64url");
}

export function verifyLanguagePreferenceToken(email: string, token: string): boolean {
	if (!email || !token) return false;
	const expected = createLanguagePreferenceToken(email);
	const expectedBuf = Buffer.from(expected, "utf8");
	const actualBuf = Buffer.from(token.trim(), "utf8");
	if (expectedBuf.length !== actualBuf.length) return false;
	return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Central single source of truth for resolving which language ("en" | "ne")
 * should be used when sending an email to a recipient.
 */
export async function resolveRecipientLanguage({
	email,
	explicitLanguage,
	fallbackLocale,
}: {
	email?: string | null;
	explicitLanguage?: string | null;
	fallbackLocale?: string | null;
}): Promise<CommunicationLanguage> {
	const explicit = normalizeCommunicationLanguage(explicitLanguage);
	if (explicit) return explicit;

	const cleanEmail = email?.trim().toLowerCase();
	if (cleanEmail) {
		try {
			await connectDB();
			const escaped = cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const emailRegex = new RegExp(`^${escaped}$`, "i");

			// 1. Check Membership first (prefer non-Children adult account if shared email)
			const members = await Membership.find({ email: emailRegex })
				.select("membershipType preferredLanguage")
				.lean<Array<{ membershipType?: string; preferredLanguage?: string }>>();

			if (members.length > 0) {
				const preferredMember =
					members.find((m) => m.membershipType !== "Children" && normalizeCommunicationLanguage(m.preferredLanguage)) ||
					members.find((m) => normalizeCommunicationLanguage(m.preferredLanguage));
				const memberLang = normalizeCommunicationLanguage(preferredMember?.preferredLanguage);
				if (memberLang) return memberLang;
			}

			// 2. Check User account
			const user = await User.findOne({ email: emailRegex })
				.select("preferredLanguage")
				.lean<{ preferredLanguage?: string } | null>();
			const userLang = normalizeCommunicationLanguage(user?.preferredLanguage);
			if (userLang) return userLang;

			// 3. Check Subscriber record
			const subscriber = await Subscriber.findOne({ subscriber: cleanEmail })
				.select("preferredLanguage")
				.lean<{ preferredLanguage?: string } | null>();
			const subLang = normalizeCommunicationLanguage(subscriber?.preferredLanguage);
			if (subLang) return subLang;
		} catch (error) {
			console.error("[CommunicationLanguage] Lookup failed, using fallback:", error);
		}
	}

	if (fallbackLocale) {
		return localeToCommunicationLanguage(fallbackLocale);
	}

	return DEFAULT_COMMUNICATION_LANGUAGE;
}

/**
 * Updates preferredLanguage centrally across Membership, User, and Subscriber
 * records matching the given email address.
 */
export async function updateEmailLanguagePreference(
	email: string,
	language: CommunicationLanguage,
): Promise<{
	membershipsUpdated: number;
	usersUpdated: number;
	subscribersUpdated: number;
}> {
	const cleanEmail = email.trim().toLowerCase();
	await connectDB();
	const escaped = cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const emailRegex = new RegExp(`^${escaped}$`, "i");

	const [memberRes, userRes, subRes] = await Promise.all([
		Membership.updateMany({ email: emailRegex }, { $set: { preferredLanguage: language } }),
		User.updateMany({ email: emailRegex }, { $set: { preferredLanguage: language } }),
		Subscriber.updateMany({ subscriber: cleanEmail }, { $set: { preferredLanguage: language } }),
	]);

	return {
		membershipsUpdated: memberRes.modifiedCount || 0,
		usersUpdated: userRes.modifiedCount || 0,
		subscribersUpdated: subRes.modifiedCount || 0,
	};
}

/**
 * Reads the currently stored communication language for an email address.
 */
export async function getStoredLanguagePreference(email: string): Promise<CommunicationLanguage> {
	return resolveRecipientLanguage({ email });
}

/**
 * Builds a subtle one-click footer snippet letting recipients switch between
 * English and Nepali emails at any time without needing to log in.
 */
export function buildLanguagePreferenceFooterHtml(
	email: string,
	currentLanguage: CommunicationLanguage,
): string {
	const cleanEmail = email.trim().toLowerCase();
	if (!cleanEmail) return "";
	const baseUrl = (
		process.env.NEXTAUTH_URL ||
		process.env.NEXT_PUBLIC_BASE_URL ||
		"https://nepalihindu.no"
	).replace(/\/$/, "");
	const token = createLanguagePreferenceToken(cleanEmail);
	const targetLang: CommunicationLanguage = currentLanguage === "ne" ? "en" : "ne";
	const url = `${baseUrl}/${targetLang}/communication-preferences?email=${encodeURIComponent(cleanEmail)}&token=${encodeURIComponent(token)}`;
	const label =
		currentLanguage === "ne"
			? `Prefer emails in English? <a href="${url}" style="color:#991b1b;text-decoration:underline;">Switch to English</a>`
			: `इमेल नेपालीमा प्राप्त गर्न चाहनुहुन्छ? <a href="${url}" style="color:#991b1b;text-decoration:underline;">नेपाली छान्नुहोस्</a>`;

	return `<div style="margin-top:16px;padding-top:12px;border-top:1px solid #e7e5e4;text-align:center;font-size:12px;color:#78716c;">${label}</div>`;
}
