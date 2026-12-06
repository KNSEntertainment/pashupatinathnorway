import { normalizePersonalNumber, parseBirthDateFromPersonalNumber } from "./age";

export interface BirthdayMemberCandidate {
	_id?: unknown;
	firstName?: string;
	middleName?: string;
	lastName?: string;
	email?: string;
	phone?: string;
	personalNumber?: string;
	membershipType?: string;
	membershipStatus?: string;
}

export interface MatchedBirthdayMember {
	_id: unknown;
	fullName: string;
	email: string;
	phone?: string;
	membershipType?: string;
	membershipStatus?: string;
	birthDate: string;
	age: number;
}

export interface OsloDateParts {
	year: number;
	month: number;
	day: number;
	isoDate: string;
}

/**
 * Build the MongoDB query for members eligible to receive automatic birthday emails.
 * Includes all membership types (Children, General, Active, Executive, Advisor)
 * and both approved and pending memberships, while excluding blocked records.
 */
export function buildBirthdayEligibleMemberQuery(): Record<string, unknown> {
	return {
		membershipStatus: { $ne: "blocked" },
		personalNumber: { $exists: true, $ne: "" },
		email: { $exists: true, $ne: "" },
	};
}

/**
 * Resolve the current calendar date in Europe/Oslo so birthday checks
 * stay accurate regardless of the server's local timezone.
 */
export function getOsloDateParts(referenceDate: Date = new Date()): OsloDateParts {
	const isoDate = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Europe/Oslo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(referenceDate);

	const [year, month, day] = isoDate.split("-").map(Number);
	return { year, month, day, isoDate };
}

/**
 * Format a local calendar Date as YYYY-MM-DD without UTC timezone day-shift.
 */
function formatCalendarDateIso(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/**
 * Evaluate whether a 11-digit Norwegian personal number (fødselsnummer or D-number)
 * has a birthday on the reference date in Europe/Oslo.
 */
export function evaluateBirthdayForPersonalNumber(
	personalNumber: string,
	referenceDate: Date = new Date(),
): { isBirthday: boolean; birthDate: Date | null; birthDateIso: string | null; age: number | null } {
	const normalizedPN = normalizePersonalNumber(personalNumber);
	const osloToday = getOsloDateParts(referenceDate);
	const osloRefDate = new Date(osloToday.year, osloToday.month - 1, osloToday.day);

	const birthDate = parseBirthDateFromPersonalNumber(normalizedPN, osloRefDate);
	if (!birthDate) {
		return { isBirthday: false, birthDate: null, birthDateIso: null, age: null };
	}

	const isBirthday =
		birthDate.getMonth() + 1 === osloToday.month && birthDate.getDate() === osloToday.day;

	return {
		isBirthday,
		birthDate,
		birthDateIso: formatCalendarDateIso(birthDate),
		age: osloToday.year - birthDate.getFullYear(),
	};
}

/**
 * Filter registered members down to those whose birthday is today (Europe/Oslo).
 * Excludes blocked memberships, records without an email, and invalid personal numbers.
 */
export function findTodaysBirthdayMembers<T extends BirthdayMemberCandidate>(
	members: T[],
	referenceDate: Date = new Date(),
): {
	date: string;
	birthdayMembers: MatchedBirthdayMember[];
	skippedInvalidPersonalNumber: number;
	skippedMissingEmail: number;
} {
	const osloToday = getOsloDateParts(referenceDate);
	const birthdayMembers: MatchedBirthdayMember[] = [];
	let skippedInvalidPersonalNumber = 0;
	let skippedMissingEmail = 0;

	for (const member of members) {
		if (member.membershipStatus === "blocked") {
			continue;
		}

		const email = typeof member.email === "string" ? member.email.trim() : "";
		if (!email) {
			skippedMissingEmail++;
			continue;
		}

		const evaluation = evaluateBirthdayForPersonalNumber(member.personalNumber || "", referenceDate);
		if (!evaluation.birthDate || !evaluation.birthDateIso || evaluation.age === null) {
			skippedInvalidPersonalNumber++;
			continue;
		}

		if (evaluation.isBirthday) {
			const fullName = [member.firstName, member.middleName, member.lastName]
				.map((part) => (typeof part === "string" ? part.trim() : ""))
				.filter(Boolean)
				.join(" ");

			birthdayMembers.push({
				_id: member._id,
				fullName,
				email,
				phone: member.phone,
				membershipType: member.membershipType,
				membershipStatus: member.membershipStatus,
				birthDate: evaluation.birthDateIso,
				age: evaluation.age,
			});
		}
	}

	return {
		date: osloToday.isoDate,
		birthdayMembers,
		skippedInvalidPersonalNumber,
		skippedMissingEmail,
	};
}
