import {
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
	OSLO_VERIFICATION_CONFIG,
	getMembershipTypeLabel,
} from "@/lib/membership/constants";

/**
 * Normalize and validate selected membership types and BRREG verification statuses.
 */
export function sanitizeGroupFilters({ recipientGroups = [], recipientBrregStatuses = [] } = {}) {
	const validGroups = Array.isArray(recipientGroups)
		? [...new Set(recipientGroups.filter((g) => MEMBERSHIP_TYPES.includes(g)))]
		: [];

	const validBrregStatuses = Array.isArray(recipientBrregStatuses)
		? [...new Set(recipientBrregStatuses.filter((s) => OSLO_VERIFICATION_STATUSES.includes(s)))]
		: [];

	return { validGroups, validBrregStatuses };
}

/**
 * Build a MongoDB Membership query for Broadcast "Specific Groups" targeting.
 * - Combines Membership Types (OR within list) AND BRREG Statuses (OR within list).
 * - Excludes blocked members; includes pending memberships when filtering by BRREG status or General type.
 * - Treats missing/null osloVerificationStatus as "pending" to match Membership dashboard filtering.
 */
export function buildGroupRecipientQuery({ recipientGroups = [], recipientBrregStatuses = [] } = {}) {
	const { validGroups, validBrregStatuses } = sanitizeGroupFilters({
		recipientGroups,
		recipientBrregStatuses,
	});

	if (validGroups.length === 0 && validBrregStatuses.length === 0) {
		return null;
	}

	const includePendingMemberships = validBrregStatuses.length > 0 || validGroups.includes("General");
	const query = {
		membershipStatus: includePendingMemberships ? { $ne: "blocked" } : "approved",
	};

	if (validGroups.length > 0) {
		query.membershipType = { $in: validGroups };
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
 * Format membership type groups and BRREG verification statuses into readable labels.
 */
export function formatBroadcastGroupLabels(broadcast) {
	const groups = Array.isArray(broadcast?.recipientGroups) ? broadcast.recipientGroups : [];
	const brregStatuses = Array.isArray(broadcast?.recipientBrregStatuses) ? broadcast.recipientBrregStatuses : [];

	const groupLabels = groups.map((g) => getMembershipTypeLabel(g, true));
	const brregLabels = brregStatuses.map((s) => OSLO_VERIFICATION_CONFIG[s]?.label || s);

	const parts = [];
	if (groupLabels.length > 0) parts.push(groupLabels.join(", "));
	if (brregLabels.length > 0) parts.push(brregLabels.join(", "));

	return {
		groupLabels,
		brregLabels,
		summary: parts.join(" • "),
	};
}
