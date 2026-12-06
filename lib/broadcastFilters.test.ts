import assert from "node:assert/strict";
import {
	buildGroupRecipientQuery,
	formatBroadcastGroupLabels,
	sanitizeGroupFilters,
} from "./broadcastFilters";

export function runBroadcastFilterUnitTests(): void {
	// 1. Sanitization ignores unknown values and deduplicates
	assert.deepEqual(
		sanitizeGroupFilters({
			recipientGroups: ["Active", "Active", "InvalidGroup"],
			recipientBrregStatuses: ["pending", "verified", "pending", "unknown"],
		}),
		{
			validGroups: ["Active"],
			validBrregStatuses: ["pending", "verified"],
		},
	);

	// 2. Empty filters return null query
	assert.equal(buildGroupRecipientQuery({ recipientGroups: [], recipientBrregStatuses: [] }), null);

	// 3. Approved-only membership types without General or BRREG filters
	assert.deepEqual(
		buildGroupRecipientQuery({
			recipientGroups: ["Active", "Executive"],
			recipientBrregStatuses: [],
		}),
		{
			membershipStatus: "approved",
			membershipType: { $in: ["Active", "Executive"] },
		},
	);

	// 4. BRREG Pending only (all non-blocked membership types, includes null/missing osloVerificationStatus)
	assert.deepEqual(
		buildGroupRecipientQuery({
			recipientGroups: [],
			recipientBrregStatuses: ["pending"],
		}),
		{
			membershipStatus: { $ne: "blocked" },
			$or: [
				{ osloVerificationStatus: "pending" },
				{ osloVerificationStatus: null },
				{ osloVerificationStatus: { $exists: false } },
			],
		},
	);

	// 5. BRREG Verified + Follow-up Needed (without pending)
	assert.deepEqual(
		buildGroupRecipientQuery({
			recipientGroups: [],
			recipientBrregStatuses: ["verified", "follow_up_needed"],
		}),
		{
			membershipStatus: { $ne: "blocked" },
			osloVerificationStatus: { $in: ["verified", "follow_up_needed"] },
		},
	);

	// 6. Combined Membership Type + BRREG Pending + Rejected
	assert.deepEqual(
		buildGroupRecipientQuery({
			recipientGroups: ["General", "Active"],
			recipientBrregStatuses: ["pending", "rejected"],
		}),
		{
			membershipStatus: { $ne: "blocked" },
			membershipType: { $in: ["General", "Active"] },
			$or: [
				{ osloVerificationStatus: { $in: ["rejected"] } },
				{ osloVerificationStatus: "pending" },
				{ osloVerificationStatus: null },
				{ osloVerificationStatus: { $exists: false } },
			],
		},
	);

	// 7. Label formatting for history & details views
	assert.deepEqual(
		formatBroadcastGroupLabels({
			recipientGroups: ["General", "Active"],
			recipientBrregStatuses: ["pending", "follow_up_needed"],
		}),
		{
			groupLabels: ["General", "Active"],
			brregLabels: ["BRREG Pending", "Follow-up Needed"],
			summary: "General, Active • BRREG Pending, Follow-up Needed",
		},
	);
}
