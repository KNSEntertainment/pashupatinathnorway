import {
	CHILD_AGE_CATEGORIES,
	CHILD_AGE_CATEGORY_CONFIG,
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
	OSLO_VERIFICATION_CONFIG,
	getMembershipTypeLabel,
} from "@/lib/membership/constants";
import { getChildCategoryFromPersonalNumber } from "@/lib/membership/age";

/**
 * @typedef {Object} BroadcastGroupFilterInput
 * @property {string[]} [recipientGroups]
 * @property {string[]} [recipientBrregStatuses]
 * @property {string[]} [recipientChildCategories]
 */

/**
 * Normalize and validate selected membership types, child age categories, and BRREG verification statuses.
 * @param {BroadcastGroupFilterInput} [filters]
 */
export function sanitizeGroupFilters({
	recipientGroups = [],
	recipientBrregStatuses = [],
	recipientChildCategories = [],
} = {}) {
	const validGroups = Array.isArray(recipientGroups)
		? [...new Set(recipientGroups.filter((g) => MEMBERSHIP_TYPES.includes(g)))]
		: [];

	const validBrregStatuses = Array.isArray(recipientBrregStatuses)
		? [...new Set(recipientBrregStatuses.filter((s) => OSLO_VERIFICATION_STATUSES.includes(s)))]
		: [];

	const validChildCategories = Array.isArray(recipientChildCategories)
		? [...new Set(recipientChildCategories.filter((c) => CHILD_AGE_CATEGORIES.includes(c)))]
		: [];

	return { validGroups, validBrregStatuses, validChildCategories };
}

/**
 * Build a MongoDB Membership query for Broadcast "Specific Groups" targeting.
 * - Combines Membership Types (OR within list) AND BRREG Statuses (OR within list).
 * - When child age categories (B/G/M/U) are selected:
 *   - Excludes blocked members; includes pending/approved so promoted 15-year-olds (Category U)
 *     are included unless the caller explicitly restricts Membership Types.
 *   - Requires a non-empty personalNumber so exact age filtering can run via filterMembersByChildCategories().
 * - Treats missing/null osloVerificationStatus as "pending" to match Membership dashboard filtering.
 * @param {BroadcastGroupFilterInput} [filters]
 * @returns {Record<string, any> | null}
 */
export function buildGroupRecipientQuery({
	recipientGroups = [],
	recipientBrregStatuses = [],
	recipientChildCategories = [],
} = {}) {
	const { validGroups, validBrregStatuses, validChildCategories } = sanitizeGroupFilters({
		recipientGroups,
		recipientBrregStatuses,
		recipientChildCategories,
	});

	if (validGroups.length === 0 && validBrregStatuses.length === 0 && validChildCategories.length === 0) {
		return null;
	}

	const includePendingMemberships =
		validBrregStatuses.length > 0 || validGroups.includes("General") || validChildCategories.length > 0;
	const query = {
		membershipStatus: includePendingMemberships ? { $ne: "blocked" } : "approved",
	};

	if (validGroups.length > 0) {
		query.membershipType = { $in: validGroups };
	}

	if (validChildCategories.length > 0) {
		query.personalNumber = { $exists: true, $ne: "" };
	}

	if (validBrregStatuses.length > 0) {
		if (validBrregStatuses.includes("pending")) {
			const nonPending = validBrregStatuses.filter((s) => s !== "pending");
			const orConditions = [
				{ osloVerificationStatus: "pending" },
				{ osloVerificationStatus: null },
				{ osloVerificationStatus: { $exists: false } },
			];
			if (nonPending.length > 0) {
				orConditions.unshift({ osloVerificationStatus: { $in: nonPending } });
			}
			query.$or = orConditions;
		} else {
			query.osloVerificationStatus = { $in: validBrregStatuses };
		}
	}

	return query;
}

/**
 * Filter candidate members by dynamically computed child age categories (B: 0–5, G: 6–9, M: 10–12, U: 13–15).
 * Preserves one entry per member (never deduplicates by email, so siblings sharing a parent email each receive one email).
 * @template {{ personalNumber?: string | null }} T
 * @param {T[]} [members]
 * @param {string[]} [recipientChildCategories]
 * @param {Date} [referenceDate]
 * @returns {T[]}
 */
export function filterMembersByChildCategories(members = [], recipientChildCategories = [], referenceDate = new Date()) {
	const { validChildCategories } = sanitizeGroupFilters({ recipientChildCategories });
	if (validChildCategories.length === 0) {
		return members;
	}

	const allowed = new Set(validChildCategories);
	return members.filter((member) => {
		const category = getChildCategoryFromPersonalNumber(member?.personalNumber, referenceDate);
		return category !== null && allowed.has(category);
	});
}

/**
 * Format membership type groups, child age categories, and BRREG verification statuses into readable labels.
 * @param {BroadcastGroupFilterInput | null | undefined} broadcast
 */
export function formatBroadcastGroupLabels(broadcast) {
	const groups = Array.isArray(broadcast?.recipientGroups) ? broadcast.recipientGroups : [];
	const childCategories = Array.isArray(broadcast?.recipientChildCategories) ? broadcast.recipientChildCategories : [];
	const brregStatuses = Array.isArray(broadcast?.recipientBrregStatuses) ? broadcast.recipientBrregStatuses : [];

	const groupLabels = groups.map((g) => getMembershipTypeLabel(g, true));
	const childCategoryLabels = childCategories.map((c) => CHILD_AGE_CATEGORY_CONFIG[c]?.shortLabel || c);
	const brregLabels = brregStatuses.map((s) => OSLO_VERIFICATION_CONFIG[s]?.label || s);

	const parts = [];
	if (groupLabels.length > 0) parts.push(groupLabels.join(", "));
	if (childCategoryLabels.length > 0) parts.push(`Age ${childCategoryLabels.join(", ")}`);
	if (brregLabels.length > 0) parts.push(brregLabels.join(", "));

	return {
		groupLabels,
		childCategoryLabels,
		brregLabels,
		summary: parts.join(" • "),
	};
}
