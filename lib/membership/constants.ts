/**
 * Single Source of Truth for membership types, statuses, age thresholds, and display metadata.
 */

export const ADULT_MINIMUM_AGE = 15;

export const CHILD_AGE_CATEGORIES = ["B", "G", "M", "U"] as const;
export type ChildAgeCategory = (typeof CHILD_AGE_CATEGORIES)[number];

export interface ChildAgeCategoryMetadata {
	code: ChildAgeCategory;
	label: string;
	shortLabel: string;
	ageRangeLabel: string;
	minAge: number;
	maxAge: number;
	badgeClass: string;
}

export const CHILD_AGE_CATEGORY_CONFIG: Record<ChildAgeCategory, ChildAgeCategoryMetadata> = {
	B: {
		code: "B",
		label: "Category B (0–5 yrs)",
		shortLabel: "B · 0–5 yrs",
		ageRangeLabel: "0–5 yrs",
		minAge: 0,
		maxAge: 5,
		badgeClass: "bg-amber-50 text-amber-900 border-amber-200/80",
	},
	G: {
		code: "G",
		label: "Category G (6–9 yrs)",
		shortLabel: "G · 6–9 yrs",
		ageRangeLabel: "6–9 yrs",
		minAge: 6,
		maxAge: 9,
		badgeClass: "bg-stone-100 text-stone-800 border-stone-300",
	},
	M: {
		code: "M",
		label: "Category M (10–12 yrs)",
		shortLabel: "M · 10–12 yrs",
		ageRangeLabel: "10–12 yrs",
		minAge: 10,
		maxAge: 12,
		badgeClass: "bg-amber-50/70 text-stone-800 border-amber-300/70",
	},
	U: {
		code: "U",
		label: "Category U (13–15 yrs)",
		shortLabel: "U · 13–15 yrs",
		ageRangeLabel: "13–15 yrs",
		minAge: 13,
		maxAge: 15,
		badgeClass: "bg-stone-100 text-stone-900 border-stone-300",
	},
};

export function isValidChildAgeCategory(value: unknown): value is ChildAgeCategory {
	return typeof value === "string" && (CHILD_AGE_CATEGORIES as readonly string[]).includes(value);
}

export function getChildAgeCategoryConfig(category?: string | null): ChildAgeCategoryMetadata | null {
	if (category && isValidChildAgeCategory(category)) {
		return CHILD_AGE_CATEGORY_CONFIG[category];
	}
	return null;
}

export function getChildAgeCategoryLabel(category?: string | null, includeAgeRange: boolean = true): string {
	const config = getChildAgeCategoryConfig(category);
	if (!config) return category || "";
	return includeAgeRange ? config.label : config.code;
}

export const MEMBERSHIP_TYPES = ["Children", "General", "Active", "Executive", "Advisor"] as const;
export type MembershipType = (typeof MEMBERSHIP_TYPES)[number];

export const MEMBERSHIP_STATUSES = ["blocked", "pending", "approved"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const OSLO_VERIFICATION_STATUSES = ["pending", "verified", "rejected", "follow_up_needed"] as const;
export type OsloVerificationStatus = (typeof OSLO_VERIFICATION_STATUSES)[number];

export const BRREG_REASON_CODES = [
	"UTGATT",
	"D_NUMMER",
	"DOBBELT_MEDLEMSKAP",
	"UGYLDIG",
	"OTHER",
] as const;
export type BrregReasonCode = (typeof BRREG_REASON_CODES)[number];

export interface BrregReasonMetadata {
	code: BrregReasonCode;
	label: string;
	shortLabel: string;
	recommendedStatus: "rejected" | "follow_up_needed";
	badgeClass: string;
}

export const BRREG_REASON_CONFIG: Record<BrregReasonCode, BrregReasonMetadata> = {
	UTGATT: {
		code: "UTGATT",
		label: "UTGÅTT (Expired / Emigrated)",
		shortLabel: "UTGÅTT",
		recommendedStatus: "rejected",
		badgeClass: "bg-red-50 text-red-700 border-red-200",
	},
	D_NUMMER: {
		code: "D_NUMMER",
		label: "D-NUMMER (Temporary ID)",
		shortLabel: "D-NUMMER",
		recommendedStatus: "follow_up_needed",
		badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
	},
	DOBBELT_MEDLEMSKAP: {
		code: "DOBBELT_MEDLEMSKAP",
		label: "DOBBELT MEDLEMSKAP (Double Membership)",
		shortLabel: "DOBBELT MEDLEMSKAP",
		recommendedStatus: "follow_up_needed",
		badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
	},
	UGYLDIG: {
		code: "UGYLDIG",
		label: "UGYLDIG (Invalid Personal Number)",
		shortLabel: "UGYLDIG",
		recommendedStatus: "rejected",
		badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
	},
	OTHER: {
		code: "OTHER",
		label: "Other / Unspecified",
		shortLabel: "OTHER",
		recommendedStatus: "follow_up_needed",
		badgeClass: "bg-slate-50 text-slate-700 border-slate-200",
	},
};

export function isValidBrregReasonCode(value: unknown): value is BrregReasonCode {
	return typeof value === "string" && (BRREG_REASON_CODES as readonly string[]).includes(value);
}

export function getBrregReasonConfig(code?: string | null): BrregReasonMetadata | null {
	if (code && isValidBrregReasonCode(code)) {
		return BRREG_REASON_CONFIG[code];
	}
	return null;
}

export interface OsloVerificationMetadata {
	value: OsloVerificationStatus;
	label: string;
	badgeClass: string;
}

export const OSLO_VERIFICATION_CONFIG: Record<OsloVerificationStatus, OsloVerificationMetadata> = {
	pending: {
		value: "pending",
		label: "BRREG Pending",
		badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
	},
	verified: {
		value: "verified",
		label: "BRREG Verified",
		badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
	},
	rejected: {
		value: "rejected",
		label: "BRREG Rejected",
		badgeClass: "bg-red-50 text-red-700 border-red-200",
	},
	follow_up_needed: {
		value: "follow_up_needed",
		label: "Follow-up Needed",
		badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
	},
};

export function isValidOsloVerificationStatus(value: unknown): value is OsloVerificationStatus {
	return typeof value === "string" && (OSLO_VERIFICATION_STATUSES as readonly string[]).includes(value);
}

export function getOsloVerificationConfig(status?: string | null): OsloVerificationMetadata {
	if (status && isValidOsloVerificationStatus(status)) {
		return OSLO_VERIFICATION_CONFIG[status];
	}
	return OSLO_VERIFICATION_CONFIG.pending;
}

export const LOGIN_ELIGIBLE_TYPES: readonly MembershipType[] = ["Active", "Executive", "Advisor"];
export const BOARD_MEMBERSHIP_TYPES: readonly MembershipType[] = ["Executive", "Advisor"];
export const ADULT_MEMBERSHIP_TYPES: readonly MembershipType[] = ["General", "Active", "Executive", "Advisor"];

export interface MembershipTypeMetadata {
	value: MembershipType;
	label: string;
	shortLabel: string;
	badgeClass: string;
	isLoginEligible: boolean;
	requiresAdultAge: boolean;
	isBoardRole: boolean;
	publicationAccessLevel: "all" | "executives" | "advisors" | "active_members" | "general_members";
}

export const MEMBERSHIP_TYPE_CONFIG: Record<MembershipType, MembershipTypeMetadata> = {
	Children: {
		value: "Children",
		label: "Children Member",
		shortLabel: "Children",
		badgeClass: "bg-pink-50 text-pink-700 border-pink-200",
		isLoginEligible: false,
		requiresAdultAge: false,
		isBoardRole: false,
		publicationAccessLevel: "general_members",
	},
	General: {
		value: "General",
		label: "General Member",
		shortLabel: "General",
		badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
		isLoginEligible: false,
		requiresAdultAge: true,
		isBoardRole: false,
		publicationAccessLevel: "general_members",
	},
	Active: {
		value: "Active",
		label: "Active Member",
		shortLabel: "Active",
		badgeClass: "bg-green-50 text-green-700 border-green-200",
		isLoginEligible: true,
		requiresAdultAge: true,
		isBoardRole: false,
		publicationAccessLevel: "active_members",
	},
	Executive: {
		value: "Executive",
		label: "Executive Member",
		shortLabel: "Executive",
		badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
		isLoginEligible: true,
		requiresAdultAge: true,
		isBoardRole: true,
		publicationAccessLevel: "executives",
	},
	Advisor: {
		value: "Advisor",
		label: "Advisor",
		shortLabel: "Advisor",
		badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
		isLoginEligible: true,
		requiresAdultAge: true,
		isBoardRole: true,
		publicationAccessLevel: "advisors",
	},
};

export const DEFAULT_BADGE_CLASS = "bg-gray-50 text-gray-700 border-gray-200";

export function normalizeMembershipType(value: unknown): MembershipType | null {
	if (typeof value !== "string") return null;
	const trimmed = value.trim().toLowerCase();
	const matched = MEMBERSHIP_TYPES.find((t) => t.toLowerCase() === trimmed);
	return matched ?? null;
}

export function isValidMembershipType(value: unknown): value is MembershipType {
	return typeof value === "string" && (MEMBERSHIP_TYPES as readonly string[]).includes(value);
}

export function isValidMembershipStatus(value: unknown): value is MembershipStatus {
	return typeof value === "string" && (MEMBERSHIP_STATUSES as readonly string[]).includes(value);
}

export function isLoginEligibleType(value: unknown): boolean {
	return typeof value === "string" && (LOGIN_ELIGIBLE_TYPES as readonly string[]).includes(value);
}

export function isBoardMembershipType(value: unknown): boolean {
	return typeof value === "string" && (BOARD_MEMBERSHIP_TYPES as readonly string[]).includes(value);
}

export function getMembershipTypeConfig(type?: string | null): MembershipTypeMetadata | null {
	const normalized = normalizeMembershipType(type);
	return normalized ? MEMBERSHIP_TYPE_CONFIG[normalized] : null;
}

export function getMembershipTypeBadgeClass(type?: string | null): string {
	return getMembershipTypeConfig(type)?.badgeClass ?? DEFAULT_BADGE_CLASS;
}

export function getMembershipTypeLabel(type?: string | null, short: boolean = false): string {
	const config = getMembershipTypeConfig(type);
	if (!config) return type || "Standard";
	return short ? config.shortLabel : config.label;
}
