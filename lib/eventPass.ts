import crypto from "crypto";

export interface EventPassQrPayload {
	type: "event_pass";
	registrationId: string;
	eventId: string;
	token: string;
}

export type ParsedQrResult =
	| {
			kind: "event_pass";
			registrationId: string;
			eventId?: string;
			token: string;
	  }
	| {
			kind: "event_pass_legacy";
			registrationId: string;
			eventId?: string;
	  }
	| {
			kind: "member_card";
			membershipId: string;
	  }
	| {
			kind: "member_card_legacy";
			personalNumber: string;
	  }
	| {
			kind: "invalid";
			reason: string;
	  };

export function generateRegistrationCode(): string {
	const randomPart = crypto.randomBytes(5).toString("hex").toUpperCase();
	return `REG_${Date.now()}_${randomPart}`;
}

export function generateCheckInToken(): string {
	return crypto.randomBytes(16).toString("hex");
}

/**
 * Builds a PII-free QR payload for event check-in.
 * Only opaque IDs and a verification token are encoded.
 */
export function buildEventPassQrPayload(input: {
	registrationId: string;
	eventId: string;
	checkInToken: string;
}): string {
	const payload: EventPassQrPayload = {
		type: "event_pass",
		registrationId: input.registrationId,
		eventId: input.eventId,
		token: input.checkInToken,
	};
	return JSON.stringify(payload);
}

/**
 * Constant-time token verification for event pass QRs.
 */
export function verifyCheckInToken(storedToken?: string | null, providedToken?: string | null): boolean {
	if (!storedToken || !providedToken) return false;
	const a = Buffer.from(storedToken, "utf8");
	const b = Buffer.from(providedToken, "utf8");
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}

/**
 * Parses any supported QR payload from either Event Pass QRs or Member ID Card QRs.
 */
export function parseScannedQrPayload(rawQr: string): ParsedQrResult {
	const clean = (rawQr || "").trim();
	if (!clean) {
		return { kind: "invalid", reason: "Empty QR code." };
	}

	if (/^https?:\/\//i.test(clean)) {
		return { kind: "invalid", reason: "URL QR codes are not valid check-in passes." };
	}

	if (clean.startsWith("{")) {
		try {
			const parsed = JSON.parse(clean) as Record<string, unknown>;
			if (!parsed || typeof parsed !== "object") {
				return { kind: "invalid", reason: "Invalid QR JSON structure." };
			}

			if (parsed.type === "event_pass") {
				const registrationId = typeof parsed.registrationId === "string" ? parsed.registrationId.trim() : "";
				const eventId = typeof parsed.eventId === "string" ? parsed.eventId.trim() : undefined;
				const token = typeof parsed.token === "string" ? parsed.token.trim() : "";
				if (!registrationId || !token) {
					return { kind: "invalid", reason: "Event pass QR is missing registration ID or token." };
				}
				return { kind: "event_pass", registrationId, eventId, token };
			}

			if (parsed.type === "member_card") {
				const membershipId = typeof parsed.membershipId === "string" ? parsed.membershipId.trim() : "";
				const personalNumber = typeof parsed.personalNumber === "string" ? parsed.personalNumber.trim() : "";
				if (membershipId) {
					return { kind: "member_card", membershipId };
				}
				if (personalNumber) {
					return { kind: "member_card_legacy", personalNumber };
				}
				return { kind: "invalid", reason: "Member card QR is missing member identifier." };
			}

			// Legacy event confirmation QR JSON without `type`
			if (typeof parsed.registrationId === "string" && parsed.registrationId.trim()) {
				return {
					kind: "event_pass_legacy",
					registrationId: parsed.registrationId.trim(),
					eventId: typeof parsed.eventId === "string" ? parsed.eventId.trim() : undefined,
				};
			}

			return { kind: "invalid", reason: "Unrecognized QR pass format." };
		} catch {
			return { kind: "invalid", reason: "Invalid QR JSON payload." };
		}
	}

	// Plain registration ID string (legacy My Events QR)
	if (/^REG_[A-Z0-9_]+$/i.test(clean)) {
		return { kind: "event_pass_legacy", registrationId: clean };
	}

	// Legacy 11-digit personal number string
	if (/^\d{11}$/.test(clean)) {
		return { kind: "member_card_legacy", personalNumber: clean };
	}

	// Plain membershipId string (e.g. "PNT-2026-0001" or 6-char hex fallback from MemberIDCard)
	if (/^[A-Za-z0-9_-]{4,64}$/.test(clean)) {
		return { kind: "member_card", membershipId: clean };
	}

	return { kind: "invalid", reason: "Unrecognized QR code." };
}
