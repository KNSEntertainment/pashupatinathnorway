import assert from "node:assert/strict";
import {
	buildGroupRecipientQuery,
	filterMembersByChildCategories,
	formatBroadcastGroupLabels,
	sanitizeGroupFilters,
} from "./broadcastFilters";

export function runBroadcastFilterUnitTests(): void {
	// 1. Sanitization ignores unknown values and deduplicates
	assert.deepEqual(
		sanitizeGroupFilters({
			recipientGroups: ["Active", "Active", "InvalidGroup"],
			recipientBrregStatuses: ["pending", "verified", "pending", "unknown"],
			recipientChildCategories: ["B", "U", "B", "Z"],
		}),
		{
			validGroups: ["Active"],
			validBrregStatuses: ["pending", "verified"],
			validChildCategories: ["B", "U"],
		},
	);

	// 2. Empty filters return null query
	assert.equal(
		buildGroupRecipientQuery({ recipientGroups: [], recipientBrregStatuses: [], recipientChildCategories: [] }),
		null,
	);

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

	// 7. Child categories only: excludes blocked, does NOT restrict membershipType (so promoted 15-year-olds match U)
	assert.deepEqual(
		buildGroupRecipientQuery({
			recipientGroups: [],
			recipientBrregStatuses: [],
			recipientChildCategories: ["B", "U"],
		}),
		{
			membershipStatus: { $ne: "blocked" },
			personalNumber: { $exists: true, $ne: "" },
		},
	);

	// 8. Child category filtering preserves 1 entry per child (no email deduplication for siblings)
	const refDate = new Date("2026-12-24T00:00:00Z");
	const sampleMembers = [
		{ _id: "sib1", email: "parent@example.com", membershipType: "Children", personalNumber: "01012260000" }, // age 4 -> B
		{ _id: "sib2", email: "parent@example.com", membershipType: "Children", personalNumber: "01012160000" }, // age 5 -> B
		{ _id: "g1", email: "p2@example.com", membershipType: "Children", personalNumber: "01011860000" }, // age 8 -> G
		{ _id: "m1", email: "p3@example.com", membershipType: "Children", personalNumber: "01011560000" }, // age 11 -> M
		{ _id: "u1", email: "p4@example.com", membershipType: "Children", personalNumber: "01011360000" }, // age 13 -> U
		{ _id: "u15_promoted", email: "p5@example.com", membershipType: "Active", personalNumber: "01011160000" }, // age 15 -> U (promoted)
		{ _id: "adult16", email: "p6@example.com", membershipType: "Active", personalNumber: "01011060000" }, // age 16 -> null
	];
	assert.deepEqual(
		filterMembersByChildCategories(sampleMembers, ["B", "U"], refDate).map((m) => m._id),
		["sib1", "sib2", "u1", "u15_promoted"],
	);
	assert.deepEqual(
		filterMembersByChildCategories(sampleMembers, ["G"], refDate).map((m) => m._id),
		["g1"],
	);
	assert.deepEqual(
		filterMembersByChildCategories(sampleMembers, ["M"], refDate).map((m) => m._id),
		["m1"],
	);

	// 9. Label formatting for history & details views
	assert.deepEqual(
		formatBroadcastGroupLabels({
			recipientGroups: ["General", "Active"],
			recipientChildCategories: ["B", "U"],
			recipientBrregStatuses: ["pending", "follow_up_needed"],
		}),
		{
			groupLabels: ["General", "Active"],
			childCategoryLabels: ["B · 0–5 yrs", "U · 13–15 yrs"],
			brregLabels: ["BRREG Pending", "Follow-up Needed"],
			summary: "General, Active • Age B · 0–5 yrs, U · 13–15 yrs • BRREG Pending, Follow-up Needed",
		},
	);
}
