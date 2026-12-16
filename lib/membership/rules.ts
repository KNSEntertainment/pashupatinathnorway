import crypto from "crypto";
import {
	ADULT_MINIMUM_AGE,
	MembershipStatus,
	MembershipType,
	isBoardMembershipType,
	isLoginEligibleType,
	isValidMembershipStatus,
	normalizeMembershipType,
} from "./constants";
import { calculateAgeFromPersonalNumber, isAdultAge, isChildAge, normalizePersonalNumber } from "./age";

export interface InitialMembershipInput {
	personalNumber?: string;
	requestedType?: unknown;
	requestedStatus?: unknown;
	isAdmin?: boolean;
}

export type InitialMembershipResolution =
	| {
			ok: true;
			membershipType: MembershipType;
			membershipStatus: MembershipStatus;
			needsPasswordSetup: boolean;
			isChild: boolean;
			setGeneralMemberSince: boolean;
			setActiveMemberSince: boolean;
			setBoardTermStart: boolean;
	  }
	| {
			ok: false;
			error: string;
	  };

/**
 * Single Source of Truth for determining initial membershipType and membershipStatus
 * on public signup, admin creation, and CSV bulk upload.
 */
export function resolveInitialMembership({
	personalNumber,
	requestedType,
	requestedStatus,
	isAdmin = false,
}: InitialMembershipInput): InitialMembershipResolution {
	const age = personalNumber ? calculateAgeFromPersonalNumber(personalNumber) : null;
	const child = isChildAge(age);
	const adult = isAdultAge(age);

	const normalizedType = normalizeMembershipType(requestedType);
	const normalizedStatus: MembershipStatus | null =
		requestedStatus === "active"
			? "approved"
			: isValidMembershipStatus(requestedStatus)
				? requestedStatus
				: null;

	// Members under 15 are always Children members (approved, no login)
	if (child) {
		if (isAdmin && normalizedType && isLoginEligibleType(normalizedType)) {
			return {
				ok: false,
				error: `Members under ${ADULT_MINIMUM_AGE} years old must be registered as Children members and cannot be assigned ${normalizedType} membership.`,
			};
		}

		return {
			ok: true,
			membershipType: "Children",
			membershipStatus: normalizedStatus === "blocked" ? "blocked" : "approved",
			needsPasswordSetup: false,
			isChild: true,
			setGeneralMemberSince: false,
			setActiveMemberSince: false,
			setBoardTermStart: false,
		};
	}

	// Public signups for 15+ always start as General + pending regardless of client payload
	if (!isAdmin) {
		return {
			ok: true,
			membershipType: "General",
			membershipStatus: "pending",
			needsPasswordSetup: false,
			isChild: false,
			setGeneralMemberSince: true,
			setActiveMemberSince: false,
			setBoardTermStart: false,
		};
	}

	// Admin creation / bulk upload for 15+ (or unparsed PN in legacy CSV)
	if (normalizedType === "Children") {
		if (adult) {
			return {
				ok: false,
				error: `Members ${ADULT_MINIMUM_AGE} years or older cannot be assigned Children membership.`,
			};
		}
		return {
			ok: true,
			membershipType: "Children",
			membershipStatus: normalizedStatus === "blocked" ? "blocked" : "approved",
			needsPasswordSetup: false,
			isChild: true,
			setGeneralMemberSince: false,
			setActiveMemberSince: false,
			setBoardTermStart: false,
		};
	}

	const initialType: MembershipType = normalizedType ?? "General";

	if (isLoginEligibleType(initialType)) {
		const finalStatus: MembershipStatus = normalizedStatus === "blocked" ? "blocked" : "approved";
		return {
			ok: true,
			membershipType: initialType,
			membershipStatus: finalStatus,
			needsPasswordSetup: finalStatus === "approved",
			isChild: false,
			setGeneralMemberSince: true,
			setActiveMemberSince: finalStatus === "approved",
			setBoardTermStart: isBoardMembershipType(initialType),
		};
	}

	// General member created by admin
	if (normalizedStatus === "approved") {
		return {
			ok: true,
			membershipType: "Active",
			membershipStatus: "approved",
			needsPasswordSetup: true,
			isChild: false,
			setGeneralMemberSince: true,
			setActiveMemberSince: true,
			setBoardTermStart: false,
		};
	}

	return {
		ok: true,
		membershipType: "General",
		membershipStatus: normalizedStatus === "blocked" ? "blocked" : "pending",
		needsPasswordSetup: false,
		isChild: false,
		setGeneralMemberSince: true,
		setActiveMemberSince: false,
		setBoardTermStart: false,
	};
}

export interface ExistingMembershipSnapshot {
	personalNumber?: string;
	membershipType: string;
	membershipStatus: string;
	activeMemberSince?: Date | string | null;
	generalMemberSince?: Date | string | null;
	boardTermStart?: Date | string | null;
}

export interface MembershipUpdatePatch {
	membershipType?: unknown;
	membershipStatus?: unknown;
}

export type MembershipUpdateResolution =
	| {
			ok: true;
			membershipType: MembershipType;
			membershipStatus: MembershipStatus;
			isActivatingMember: boolean;
			shouldIssueSetupToken: boolean;
			shouldSendApprovalEmail: boolean;
			setActiveMemberSince: boolean;
			setGeneralMemberSince: boolean;
			setBoardTermStart: boolean;
	  }
	| {
			ok: false;
			error: string;
	  };

/**
 * Single Source of Truth for membership type & status transitions
 * (used by admin single edit, bulk edit, and BRREG verification approval).
 */
export function resolveMembershipUpdate(
	existing: ExistingMembershipSnapshot,
	patch: MembershipUpdatePatch,
): MembershipUpdateResolution {
	const age = existing.personalNumber ? calculateAgeFromPersonalNumber(existing.personalNumber) : null;
	const child = isChildAge(age);
	const adult = isAdultAge(age);

	const existingType = normalizeMembershipType(existing.membershipType) ?? "General";
	const existingStatus: MembershipStatus = isValidMembershipStatus(existing.membershipStatus)
		? existing.membershipStatus
		: "pending";

	const requestedType =
		patch.membershipType !== undefined ? normalizeMembershipType(patch.membershipType) : existingType;

	if (patch.membershipType !== undefined && !requestedType) {
		return { ok: false, error: `Invalid membership type: ${String(patch.membershipType)}` };
	}

	const rawRequestedStatus =
		patch.membershipStatus === "active" ? "approved" : patch.membershipStatus;
	const requestedStatus: MembershipStatus =
		rawRequestedStatus !== undefined
			? isValidMembershipStatus(rawRequestedStatus)
				? rawRequestedStatus
				: existingStatus
			: existingStatus;

	if (rawRequestedStatus !== undefined && !isValidMembershipStatus(rawRequestedStatus)) {
		return { ok: false, error: `Invalid membership status: ${String(patch.membershipStatus)}` };
	}

	const targetType: MembershipType = requestedType ?? existingType;

	// Guard under-15 members
	if (child) {
		if (isLoginEligibleType(targetType)) {
			return {
				ok: false,
				error: `Cannot approve or assign ${targetType} membership for members under ${ADULT_MINIMUM_AGE} years old. They remain Children members until they turn ${ADULT_MINIMUM_AGE}.`,
			};
		}

		if (existingType === "Children" && patch.membershipType !== undefined && targetType !== "Children") {
			return {
				ok: false,
				error: `Cannot change membership type for Children members under ${ADULT_MINIMUM_AGE} years old. They remain Children members until they turn ${ADULT_MINIMUM_AGE}.`,
			};
		}

		// If admin clicks "approved" on a legacy <15 General/pending record without changing type,
		// either require them to stay Children/approved or block General->Active promotion.
		if (existingType === "General" && patch.membershipStatus === "approved" && patch.membershipType === undefined) {
			return {
				ok: false,
				error: `Cannot approve membership for members under ${ADULT_MINIMUM_AGE} years old as Active. Use Children membership until they turn ${ADULT_MINIMUM_AGE}.`,
			};
		}

		return {
			ok: true,
			membershipType: "Children",
			membershipStatus: requestedStatus === "blocked" ? "blocked" : "approved",
			isActivatingMember: false,
			shouldIssueSetupToken: false,
			shouldSendApprovalEmail: false,
			setActiveMemberSince: false,
			setGeneralMemberSince: false,
			setBoardTermStart: false,
		};
	}

	// Guard Children members without confirmed adult age from having membership type changed manually
	if (existingType === "Children" && !adult && patch.membershipType !== undefined && targetType !== "Children") {
		return {
			ok: false,
			error: `Cannot change membership type for Children members. They remain Children members until they turn ${ADULT_MINIMUM_AGE}.`,
		};
	}

	// Guard 15+ members from being manually set to Children
	if (adult && targetType === "Children") {
		return {
			ok: false,
			error: `Members ${ADULT_MINIMUM_AGE} years or older cannot be assigned Children membership.`,
		};
	}

	if (targetType === "Children") {
		return {
			ok: true,
			membershipType: "Children",
			membershipStatus: requestedStatus === "blocked" ? "blocked" : "approved",
			isActivatingMember: false,
			shouldIssueSetupToken: false,
			shouldSendApprovalEmail: false,
			setActiveMemberSince: false,
			setGeneralMemberSince: false,
			setBoardTermStart: false,
		};
	}

	const isStatusBeingApproved = requestedStatus === "approved" && existingStatus !== "approved";
	const isTypeBeingUpgradedToActive =
		isLoginEligibleType(targetType) && !isLoginEligibleType(existingType);

	const isActivatingMember =
		(isStatusBeingApproved || isTypeBeingUpgradedToActive) && requestedStatus !== "blocked";

	if (isActivatingMember) {
		const finalType: MembershipType = isBoardMembershipType(targetType) ? targetType : "Active";
		return {
			ok: true,
			membershipType: finalType,
			membershipStatus: "approved",
			isActivatingMember: true,
			shouldIssueSetupToken: true,
			shouldSendApprovalEmail: true,
			setActiveMemberSince: !existing.activeMemberSince,
			setGeneralMemberSince: !existing.generalMemberSince,
			setBoardTermStart: isBoardMembershipType(finalType) && !existing.boardTermStart,
		};
	}

	return {
		ok: true,
		membershipType: targetType,
		membershipStatus: requestedStatus,
		isActivatingMember: false,
		shouldIssueSetupToken: false,
		shouldSendApprovalEmail: false,
		setActiveMemberSince: false,
		setGeneralMemberSince: targetType === "General" && !existing.generalMemberSince,
		setBoardTermStart: isBoardMembershipType(targetType) && !existing.boardTermStart,
	};
}

export function createPasswordSetupToken(hoursValid: number = 24): {
	token: string;
	expiry: Date;
} {
	return {
		token: crypto.randomBytes(32).toString("hex"),
		expiry: new Date(Date.now() + hoursValid * 60 * 60 * 1000),
	};
}

export interface FamilyMemberIdentityInput {
	firstName?: string;
	middleName?: string;
	lastName?: string;
	personalNumber?: string;
}

export type PersonalNumberConflictResult =
	| { ok: true }
	| {
			ok: false;
			error: string;
			conflictScope: "main" | "family";
			familyIndex?: number;
	  };

function formatApplicantDisplayName(member: FamilyMemberIdentityInput, fallback: string): string {
	const name = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ").trim();
	return name || fallback;
}

/**
 * Validate that neither the main applicant nor any family member shares a personal number
 * with another person in the same submission or with an existing membership in the database.
 */
export function validatePersonalNumberUniqueness(
	mainPersonalNumber: string,
	familyMembers: FamilyMemberIdentityInput[],
	existingPersonalNumbers: Iterable<string> = [],
): PersonalNumberConflictResult {
	const normalizedMain = normalizePersonalNumber(mainPersonalNumber);
	const existingSet = new Set(
		Array.from(existingPersonalNumbers, (pn) => normalizePersonalNumber(String(pn || ""))).filter(Boolean),
	);

	if (normalizedMain && existingSet.has(normalizedMain)) {
		return {
			ok: false,
			error: "A membership with this personal number already exists.",
			conflictScope: "main",
		};
	}

	const seenInSubmission = new Set<string>();
	if (normalizedMain) {
		seenInSubmission.add(normalizedMain);
	}

	for (let i = 0; i < familyMembers.length; i++) {
		const child = familyMembers[i];
		const normalizedChild = normalizePersonalNumber(String(child.personalNumber || ""));
		if (!normalizedChild) continue;

		const childName = formatApplicantDisplayName(child, `Family member ${i + 1}`);

		if (normalizedMain && normalizedChild === normalizedMain) {
			return {
				ok: false,
				error: `${childName} cannot use the same personal number as the main applicant.`,
				conflictScope: "family",
				familyIndex: i,
			};
		}

		if (seenInSubmission.has(normalizedChild)) {
			return {
				ok: false,
				error: `Duplicate personal number entered for ${childName}. Each family member must have a unique personal number.`,
				conflictScope: "family",
				familyIndex: i,
			};
		}

		if (existingSet.has(normalizedChild)) {
			return {
				ok: false,
				error: `${childName} is already registered as a member with this personal number.`,
				conflictScope: "family",
				familyIndex: i,
			};
		}

		seenInSubmission.add(normalizedChild);
	}

	return { ok: true };
}

export interface ResetCandidateMember {
	_id: unknown;
	membershipId?: string;
	personalNumber?: string;
	firstName?: string;
	middleName?: string;
	lastName?: string;
	email?: string;
}

export type ResetMemberSelectionResult<T extends ResetCandidateMember> =
	| { status: "none" }
	| { status: "ambiguous" }
	| { status: "not_matched" }
	| { status: "selected"; member: T };

/**
 * Resolve which login-eligible member is targeted by a password reset request
 * when one or more non-Children accounts share an email address.
 */
export function selectMatchingMemberForReset<T extends ResetCandidateMember>(
	members: T[],
	rawIdentifier?: string,
): ResetMemberSelectionResult<T> {
	if (members.length === 0) return { status: "none" };
	const identifier = String(rawIdentifier || "").trim();

	if (members.length === 1 && !identifier) {
		return { status: "selected", member: members[0] };
	}

	if (!identifier) {
		return { status: "ambiguous" };
	}

	const normalizedIdUpper = identifier.toUpperCase();
	const normalizedPN = normalizePersonalNumber(identifier);
	const isPnInput = /^\d{11}$/.test(normalizedPN);

	const matched = members.filter((m) => {
		const memberIdMatch = String(m.membershipId || "").trim().toUpperCase() === normalizedIdUpper;
		const pnMatch = isPnInput && normalizePersonalNumber(String(m.personalNumber || "")) === normalizedPN;
		return memberIdMatch || pnMatch;
	});

	if (matched.length === 1) {
		return { status: "selected", member: matched[0] };
	}

	return { status: "not_matched" };
}
