import { SignJWT, jwtVerify } from "jose";
import { extractNorwegianPhoneDigits, formatNorwegianPhoneNumber } from "@/lib/phone";
import { calculateAgeFromPersonalNumber, isAdultAge, normalizePersonalNumber } from "./age";

export const PARENT_ADD_CHILD_TOKEN_PURPOSE = "parent_add_child";
export const PARENT_NOT_FOUND_PUBLIC_ERROR =
	"No matching adult membership found for this personal number and phone number.";

export interface ParentEligibilityRecord {
	_id?: unknown;
	membershipType?: string;
	membershipStatus?: string;
	personalNumber?: string;
	phone?: string;
	address?: string;
	city?: string;
	postalCode?: string;
}

export type ParentEligibilityResult =
	| {
			ok: true;
			parentPersonalNumber: string;
			parentPhoneDigits: string;
	  }
	| {
			ok: false;
			reason: "not_found" | "blocked" | "not_adult" | "phone_mismatch" | "incomplete_address";
			error: string;
	  };

function getJwtSecret(): Uint8Array {
	const secret = process.env.NEXTAUTH_SECRET || process.env.ENCRYPTION_KEY || "fallback-parent-add-child-secret";
	return new TextEncoder().encode(secret);
}

/**
 * Validate that a Membership record belongs to a non-blocked adult whose registered
 * phone matches the caller-supplied phone number and whose household address is complete.
 */
export function validateParentEligibilityForAddChild(
	parent: ParentEligibilityRecord | null | undefined,
	inputPhone: string,
	referenceDate: Date = new Date(),
): ParentEligibilityResult {
	if (!parent) {
		return { ok: false, reason: "not_found", error: PARENT_NOT_FOUND_PUBLIC_ERROR };
	}

	if (parent.membershipType === "Children") {
		return { ok: false, reason: "not_adult", error: PARENT_NOT_FOUND_PUBLIC_ERROR };
	}

	if (parent.membershipStatus === "blocked") {
		return { ok: false, reason: "blocked", error: PARENT_NOT_FOUND_PUBLIC_ERROR };
	}

	const normalizedPN = normalizePersonalNumber(String(parent.personalNumber || ""));
	const age = calculateAgeFromPersonalNumber(normalizedPN, referenceDate);
	if (!isAdultAge(age)) {
		return { ok: false, reason: "not_adult", error: PARENT_NOT_FOUND_PUBLIC_ERROR };
	}

	const storedPhoneDigits = extractNorwegianPhoneDigits(String(parent.phone || ""));
	const inputPhoneDigits = extractNorwegianPhoneDigits(String(inputPhone || ""));
	if (!storedPhoneDigits || !inputPhoneDigits || storedPhoneDigits !== inputPhoneDigits) {
		return { ok: false, reason: "phone_mismatch", error: PARENT_NOT_FOUND_PUBLIC_ERROR };
	}

	if (
		!String(parent.address || "").trim() ||
		!String(parent.city || "").trim() ||
		!String(parent.postalCode || "").trim()
	) {
		return {
			ok: false,
			reason: "incomplete_address",
			error: "Your membership record is missing address details. Please update your profile or contact the temple before adding a child.",
		};
	}

	return {
		ok: true,
		parentPersonalNumber: normalizedPN,
		parentPhoneDigits: storedPhoneDigits,
	};
}

export interface ExistingChildSummary {
	membershipId: string;
	firstName: string;
	middleName: string;
	lastName: string;
	membershipType: string;
	membershipStatus: string;
}

/**
 * Deduplicate and project existing child records into safe, non-PII summaries
 * (omits personalNumber, email, phone, and address).
 */
export function buildExistingChildrenSummaries(
	docs: Array<{
		membershipId?: string;
		firstName?: string;
		middleName?: string;
		lastName?: string;
		personalNumber?: string;
		membershipType?: string;
		membershipStatus?: string;
	}>,
	parentPersonalNumber?: string,
): ExistingChildSummary[] {
	const normalizedParentPN = normalizePersonalNumber(String(parentPersonalNumber || ""));
	const seen = new Set<string>();
	const summaries: ExistingChildSummary[] = [];

	for (const doc of docs) {
		const pn = normalizePersonalNumber(String(doc.personalNumber || ""));
		if (pn && normalizedParentPN && pn === normalizedParentPN) continue;
		const dedupeKey = pn || String(doc.membershipId || "");
		if (!dedupeKey || seen.has(dedupeKey)) continue;
		seen.add(dedupeKey);

		summaries.push({
			membershipId: String(doc.membershipId || ""),
			firstName: String(doc.firstName || ""),
			middleName: String(doc.middleName || ""),
			lastName: String(doc.lastName || ""),
			membershipType: String(doc.membershipType || "Children"),
			membershipStatus: String(doc.membershipStatus || "approved"),
		});
	}

	return summaries;
}

export async function signParentAddChildToken(payload: {
	parentId: string;
	parentPersonalNumber: string;
	parentPhone: string;
}): Promise<string> {
	const formattedPhone = formatNorwegianPhoneNumber(payload.parentPhone);
	return await new SignJWT({
		purpose: PARENT_ADD_CHILD_TOKEN_PURPOSE,
		parentId: payload.parentId,
		parentPersonalNumber: normalizePersonalNumber(payload.parentPersonalNumber),
		parentPhone: formattedPhone,
	})
		.setProtectedHeader({ alg: "HS256" })
		.setIssuedAt()
		.setExpirationTime("15m")
		.sign(getJwtSecret());
}

export async function verifyParentAddChildToken(token: string): Promise<{
	parentId: string;
	parentPersonalNumber: string;
	parentPhone: string;
} | null> {
	if (!token || typeof token !== "string") return null;
	try {
		const { payload } = await jwtVerify(token, getJwtSecret());
		if (payload.purpose !== PARENT_ADD_CHILD_TOKEN_PURPOSE) return null;
		if (
			typeof payload.parentId !== "string" ||
			typeof payload.parentPersonalNumber !== "string" ||
			typeof payload.parentPhone !== "string"
		) {
			return null;
		}
		const phoneDigits = extractNorwegianPhoneDigits(payload.parentPhone);
		const normalizedPN = normalizePersonalNumber(payload.parentPersonalNumber);
		if (!payload.parentId || !phoneDigits || !/^\d{11}$/.test(normalizedPN)) {
			return null;
		}
		return {
			parentId: payload.parentId,
			parentPersonalNumber: normalizedPN,
			parentPhone: phoneDigits,
		};
	} catch {
		return null;
	}
}
