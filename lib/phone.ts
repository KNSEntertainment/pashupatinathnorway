/**
 * Extracts the 8-digit Norwegian phone number if the input is a valid
 * Norwegian phone number (8 digits, or prefixed with 47 / +47 / 0047).
 */
export function extractNorwegianPhoneDigits(phone: string): string | null {
	if (!phone) return null;
	const cleaned = phone.replace(/\D/g, "");

	if (cleaned.length === 8) {
		return cleaned;
	}

	if (cleaned.length === 10 && cleaned.startsWith("47")) {
		return cleaned.slice(2);
	}

	if (cleaned.length === 12 && cleaned.startsWith("0047")) {
		return cleaned.slice(4);
	}

	return null;
}

/**
 * Formats a Norwegian phone number to E.164 (+47XXXXXXXX) when possible.
 */
export function formatNorwegianPhoneNumber(phone: string): string {
	const digits = extractNorwegianPhoneDigits(phone);
	if (digits) {
		return `+47${digits}`;
	}
	return phone;
}

/**
 * Formats a phone string for use in a `tel:` URI by converting Devanagari
 * digits to ASCII and keeping only digits and an optional leading `+`.
 */
export function toTelHref(phone: string): string {
	if (!phone) return "";
	const ascii = phone.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).trim();
	const hasPlus = ascii.startsWith("+");
	const digits = ascii.replace(/\D/g, "");
	return hasPlus ? `+${digits}` : digits;
}

/**
 * Masks a phone number for UI display, keeping only the last 4 digits visible.
 */
export function maskPhoneNumber(phone?: string | null): string {
	if (!phone) return "";
	const digits = extractNorwegianPhoneDigits(phone);
	if (digits) {
		return `+47 ****${digits.slice(-4)}`;
	}
	const cleaned = phone.replace(/\D/g, "");
	if (cleaned.length <= 4) {
		return "*".repeat(cleaned.length);
	}
	return `${"*".repeat(cleaned.length - 4)}${cleaned.slice(-4)}`;
}
