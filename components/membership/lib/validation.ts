// lib/validation.ts
import {
	ADULT_MINIMUM_AGE,
	calculateAgeFromPersonalNumber,
	isAdultAge,
	validateNorwegianPersonalNumber,
	validatePartialPersonalNumber,
} from "@/lib/membership";

export {
	calculateAgeFromPersonalNumber,
	validateNorwegianPersonalNumber,
	validatePartialPersonalNumber,
};

export const validatePhoneNumber = (phone: string): boolean => {
	return /^\d{8}$/.test(phone);
};

export const normalizeNorwegianPhoneInput = (raw: string): string => {
	let digits = raw.replace(/\D/g, "");
	if (digits.startsWith("0047") && digits.length >= 12) {
		digits = digits.slice(4);
	} else if (digits.startsWith("47") && digits.length >= 10) {
		digits = digits.slice(2);
	}
	return digits.slice(0, 8);
};

export const validateFamilyMemberPersonalNumber = (personalNumber: string): string => {
	if (!validateNorwegianPersonalNumber(personalNumber)) {
		return "Invalid Norwegian personal number. Please check date, month, and year.";
	}
	const age = calculateAgeFromPersonalNumber(personalNumber);
	if (isAdultAge(age)) {
		return `You cannot add someone ${ADULT_MINIMUM_AGE} or older as a child member. They must submit their own application.`;
	}
	return "";
};

export const validateEmail = (email: string): boolean => {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};
