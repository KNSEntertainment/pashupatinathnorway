import { ADULT_MINIMUM_AGE, CHILD_AGE_CATEGORIES, CHILD_AGE_CATEGORY_CONFIG, ChildAgeCategory } from "./constants";

/**
 * Strip non-digit characters from a Norwegian personal number.
 */
export function normalizePersonalNumber(personalNumber: string): string {
	return (personalNumber || "").replace(/\D/g, "");
}

/**
 * Parse a Norwegian 11-digit fødselsnummer or D-number (day + 40) into a birth Date.
 * Returns null if the format or calendar date is invalid.
 */
export function parseBirthDateFromPersonalNumber(personalNumber: string, referenceDate: Date = new Date()): Date | null {
	if (!personalNumber || !/^\d{11}$/.test(personalNumber)) {
		return null;
	}

	const rawDay = parseInt(personalNumber.substring(0, 2), 10);
	const day = rawDay > 40 && rawDay <= 71 ? rawDay - 40 : rawDay;
	const month = parseInt(personalNumber.substring(2, 4), 10);
	const yearShort = parseInt(personalNumber.substring(4, 6), 10);
	const individualNumber = parseInt(personalNumber.substring(6, 9), 10);

	if (day < 1 || day > 31 || month < 1 || month > 12 || isNaN(yearShort) || yearShort < 0 || yearShort > 99) {
		return null;
	}

	const monthsWith30Days = [4, 6, 9, 11];
	if (month === 2 && day > 29) return null;
	if (monthsWith30Days.includes(month) && day > 30) return null;

	const currentYear = referenceDate.getFullYear();
	const currentYearShort = currentYear % 100;

	let fullYear: number;
	if (yearShort === 0) {
		fullYear = 2000;
	} else if (individualNumber >= 500 && individualNumber <= 999 && yearShort <= 39) {
		fullYear = 2000 + yearShort;
	} else if (yearShort <= currentYearShort && currentYear - (1900 + yearShort) > 100) {
		fullYear = 2000 + yearShort;
	} else {
		fullYear = 1900 + yearShort;
	}

	if (fullYear > currentYear) {
		fullYear -= 100;
	}

	const birthDate = new Date(fullYear, month - 1, day);
	if (
		isNaN(birthDate.getTime()) ||
		birthDate.getFullYear() !== fullYear ||
		birthDate.getMonth() !== month - 1 ||
		birthDate.getDate() !== day
	) {
		return null;
	}

	return birthDate;
}

/**
 * Validate a complete 11-digit Norwegian personal number or D-number.
 */
export function validateNorwegianPersonalNumber(personalNumber: string): boolean {
	return parseBirthDateFromPersonalNumber(personalNumber) !== null;
}

/**
 * Validate partial input while a user is typing a personal number.
 */
export function validatePartialPersonalNumber(personalNumber: string): string {
	if (personalNumber.length === 0) return "";
	if (!/^\d*$/.test(personalNumber)) return "Personal number must contain only digits.";

	if (personalNumber.length >= 2) {
		const rawDay = parseInt(personalNumber.substring(0, 2), 10);
		const day = rawDay > 40 && rawDay <= 71 ? rawDay - 40 : rawDay;
		if (day < 1 || day > 31) return "Invalid day. Must be between 01 and 31.";
	}

	if (personalNumber.length >= 4) {
		const month = parseInt(personalNumber.substring(2, 4), 10);
		if (month < 1 || month > 12) return "Invalid month. Must be between 01 and 12.";

		const rawDay = parseInt(personalNumber.substring(0, 2), 10);
		const day = rawDay > 40 && rawDay <= 71 ? rawDay - 40 : rawDay;
		const monthsWith30Days = [4, 6, 9, 11];

		if (month === 2 && day > 29) return "Invalid date. February has maximum 29 days.";
		if (monthsWith30Days.includes(month) && day > 30) return "Invalid date. This month has only 30 days.";
	}

	if (personalNumber.length >= 6) {
		const yearShort = parseInt(personalNumber.substring(4, 6), 10);
		if (isNaN(yearShort) || yearShort < 0 || yearShort > 99) return "Invalid year. Must be between 00 and 99.";
	}

	if (personalNumber.length === 11 && !validateNorwegianPersonalNumber(personalNumber)) {
		return "Invalid Norwegian personal number format.";
	}

	return "";
}

/**
 * Calculate exact age in years from a Norwegian 11-digit personal number (including D-numbers).
 */
export function calculateAgeFromPersonalNumber(personalNumber: string, referenceDate: Date = new Date()): number | null {
	const birthDate = parseBirthDateFromPersonalNumber(personalNumber, referenceDate);
	if (!birthDate) return null;

	let age = referenceDate.getFullYear() - birthDate.getFullYear();
	const monthDiff = referenceDate.getMonth() - birthDate.getMonth();
	if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < birthDate.getDate())) {
		age--;
	}

	if (age < 0 || age > 125) {
		return null;
	}

	return age;
}

export function isChildAge(age: number | null): boolean {
	return age !== null && age < ADULT_MINIMUM_AGE;
}

export function isAdultAge(age: number | null): boolean {
	return age !== null && age >= ADULT_MINIMUM_AGE;
}

export function isChildPersonalNumber(personalNumber: string, referenceDate: Date = new Date()): boolean {
	return isChildAge(calculateAgeFromPersonalNumber(personalNumber, referenceDate));
}

export function isAdultPersonalNumber(personalNumber: string, referenceDate: Date = new Date()): boolean {
	return isAdultAge(calculateAgeFromPersonalNumber(personalNumber, referenceDate));
}

/**
 * Map a numeric age to a child broadcast category (dynamically computed, no DB mutation):
 * B: 0–5, G: 6–9, M: 10–12, U: 13–15 (includes 15-year-olds even if already promoted).
 */
export function getChildCategoryFromAge(age: number | null): ChildAgeCategory | null {
	if (age === null || age < 0) return null;
	for (const code of CHILD_AGE_CATEGORIES) {
		const cfg = CHILD_AGE_CATEGORY_CONFIG[code];
		if (age >= cfg.minAge && age <= cfg.maxAge) {
			return code;
		}
	}
	return null;
}

/**
 * Compute child category (B/G/M/U) directly from a Norwegian 11-digit personal number.
 */
export function getChildCategoryFromPersonalNumber(
	personalNumber?: string | null,
	referenceDate: Date = new Date(),
): ChildAgeCategory | null {
	if (!personalNumber) return null;
	return getChildCategoryFromAge(calculateAgeFromPersonalNumber(personalNumber, referenceDate));
}
