import { normalizePersonalNumber, parseBirthDateFromPersonalNumber } from "./age";

export interface BirthdayMemberCandidate {
	_id?: unknown;
	firstName?: string;
	middleName?: string;
	lastName?: string;
	email?: string;
	phone?: string;
	personalNumber?: string;
	profilePhoto?: string;
	membershipType?: string;
	membershipStatus?: string;
	lastBirthdayEmailYear?: number | null;
	lastBirthdayEmailSentAt?: Date | string | null;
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
	birthdayWishSent: boolean;
	lastBirthdayEmailYear: number | null;
	lastBirthdayEmailSentAt: string | null;
}

export interface UpcomingBirthdayMember {
	_id: unknown;
	firstName: string;
	middleName?: string;
	lastName: string;
	fullName: string;
	email: string;
	phone?: string;
	profilePhoto?: string;
	membershipType?: string;
	membershipStatus?: string;
	birthDate: string;
	daysUntilBirthday: number;
	age: number;
	birthdayWishSent: boolean;
	lastBirthdayEmailYear: number | null;
	lastBirthdayEmailSentAt: string | null;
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

function formatSentAtIso(value: Date | string | null | undefined): string | null {
	if (!value) return null;
	const parsed = value instanceof Date ? value : new Date(value);
	return isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function formatFullName(member: BirthdayMemberCandidate): string {
	return [member.firstName, member.middleName, member.lastName]
		.map((part) => (typeof part === "string" ? part.trim() : ""))
		.filter(Boolean)
		.join(" ");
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
			const sentYear =
				typeof member.lastBirthdayEmailYear === "number" ? member.lastBirthdayEmailYear : null;

			birthdayMembers.push({
				_id: member._id,
				fullName: formatFullName(member),
				email,
				phone: member.phone,
				membershipType: member.membershipType,
				membershipStatus: member.membershipStatus,
				birthDate: evaluation.birthDateIso,
				age: evaluation.age,
				birthdayWishSent: sentYear === osloToday.year,
				lastBirthdayEmailYear: sentYear,
				lastBirthdayEmailSentAt: formatSentAtIso(member.lastBirthdayEmailSentAt),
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

/**
 * Find members whose birthday falls today or within the next `windowDays` days (Europe/Oslo),
 * including whether a birthday wish email has already been sent for that birthday year.
 */
export function findUpcomingBirthdayMembers<T extends BirthdayMemberCandidate>(
	members: T[],
	options: { referenceDate?: Date; windowDays?: number } = {},
): {
	date: string;
	upcomingBirthdays: UpcomingBirthdayMember[];
	skippedInvalidPersonalNumber: number;
	skippedOutsideWindow: number;
} {
	const referenceDate = options.referenceDate ?? new Date();
	const windowDays = options.windowDays ?? 30;
	const osloToday = getOsloDateParts(referenceDate);
	const osloRefDate = new Date(osloToday.year, osloToday.month - 1, osloToday.day);
	const todayUtcMs = Date.UTC(osloToday.year, osloToday.month - 1, osloToday.day);

	const upcomingBirthdays: UpcomingBirthdayMember[] = [];
	let skippedInvalidPersonalNumber = 0;
	let skippedOutsideWindow = 0;

	for (const member of members) {
		if (member.membershipStatus === "blocked") {
			continue;
		}

		const normalizedPN = normalizePersonalNumber(member.personalNumber || "");
		const birthDate = parseBirthDateFromPersonalNumber(normalizedPN, osloRefDate);
		if (!birthDate) {
			skippedInvalidPersonalNumber++;
			continue;
		}

		const birthMonth = birthDate.getMonth();
		const birthDay = birthDate.getDate();

		let targetYear = osloToday.year;
		let nextBirthdayUtcMs = Date.UTC(targetYear, birthMonth, birthDay);
		if (nextBirthdayUtcMs < todayUtcMs) {
			targetYear += 1;
			nextBirthdayUtcMs = Date.UTC(targetYear, birthMonth, birthDay);
		}

		const daysUntilBirthday = Math.round((nextBirthdayUtcMs - todayUtcMs) / (1000 * 60 * 60 * 24));
		if (daysUntilBirthday < 0 || daysUntilBirthday > windowDays) {
			skippedOutsideWindow++;
			continue;
		}

		const sentYear =
			typeof member.lastBirthdayEmailYear === "number" ? member.lastBirthdayEmailYear : null;

		upcomingBirthdays.push({
			_id: member._id,
			firstName: (member.firstName || "").trim(),
			middleName: typeof member.middleName === "string" ? member.middleName.trim() : undefined,
			lastName: (member.lastName || "").trim(),
			fullName: formatFullName(member),
			email: typeof member.email === "string" ? member.email.trim() : "",
			phone: member.phone,
			profilePhoto: member.profilePhoto,
			membershipType: member.membershipType,
			membershipStatus: member.membershipStatus,
			birthDate: formatCalendarDateIso(birthDate),
			daysUntilBirthday,
			age: targetYear - birthDate.getFullYear(),
			birthdayWishSent: sentYear === targetYear,
			lastBirthdayEmailYear: sentYear,
			lastBirthdayEmailSentAt: formatSentAtIso(member.lastBirthdayEmailSentAt),
		});
	}

	upcomingBirthdays.sort((a, b) => {
		if (a.daysUntilBirthday !== b.daysUntilBirthday) {
			return a.daysUntilBirthday - b.daysUntilBirthday;
		}
		return a.fullName.localeCompare(b.fullName);
	});

	return {
		date: osloToday.isoDate,
		upcomingBirthdays,
		skippedInvalidPersonalNumber,
		skippedOutsideWindow,
	};
}
