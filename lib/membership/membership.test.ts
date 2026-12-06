import assert from "node:assert/strict";
import {
	ADULT_MINIMUM_AGE,
	MEMBERSHIP_TYPES,
	calculateAgeFromPersonalNumber,
	getMembershipTypeBadgeClass,
	isAdultAge,
	isChildAge,
	parseBrregExceptionCsv,
	parseCsvText,
	partitionBrregCrosscheckMembers,
	resolveInitialMembership,
	resolveMembershipUpdate,
} from "./index";

export function runMembershipUnitTests(): void {
	const refDate = new Date("2026-12-06T00:00:00Z");

	// 1. Constants & badge helper
	assert.equal(ADULT_MINIMUM_AGE, 16);
	assert.ok(MEMBERSHIP_TYPES.includes("Children"));
	assert.ok(getMembershipTypeBadgeClass("Children").includes("pink"));

	// 2. Age calculation including exact 16th birthday boundary & D-numbers
	// Born 2010-12-07 -> 15 on 2026-12-06 (child)
	const pn15 = "07121060000";
	assert.equal(calculateAgeFromPersonalNumber(pn15, refDate), 15);
	assert.equal(isChildAge(15), true);
	assert.equal(isAdultAge(15), false);

	// Born 2010-12-06 -> 16 on 2026-12-06 (adult)
	const pn16 = "06121060000";
	assert.equal(calculateAgeFromPersonalNumber(pn16, refDate), 16);
	assert.equal(isChildAge(16), false);
	assert.equal(isAdultAge(16), true);

	// D-number (day + 40): 46121060000 -> born 2010-12-06 -> age 16
	const dNumber16 = "46121060000";
	assert.equal(calculateAgeFromPersonalNumber(dNumber16, refDate), 16);

	// 3. Initial membership resolution (public vs admin)
	// Using a clearly <16 PN relative to today (2015-05-10) and clearly >=16 PN (1990-03-12)
	const childPn = "10051560000";
	const adultPn = "12039012345";

	const childPublic = resolveInitialMembership({
		personalNumber: childPn,
		requestedType: "General",
		requestedStatus: "pending",
		isAdmin: false,
	});
	assert.equal(childPublic.ok, true);
	if (childPublic.ok) {
		assert.equal(childPublic.membershipType, "Children");
		assert.equal(childPublic.membershipStatus, "approved");
		assert.equal(childPublic.needsPasswordSetup, false);
	}

	const adultPublic = resolveInitialMembership({
		personalNumber: adultPn,
		requestedType: "Active", // client spoof attempt
		requestedStatus: "approved",
		isAdmin: false,
	});
	assert.equal(adultPublic.ok, true);
	if (adultPublic.ok) {
		assert.equal(adultPublic.membershipType, "General");
		assert.equal(adultPublic.membershipStatus, "pending");
		assert.equal(adultPublic.needsPasswordSetup, false);
	}

	const childAdminInvalid = resolveInitialMembership({
		personalNumber: childPn,
		requestedType: "Active",
		isAdmin: true,
	});
	assert.equal(childAdminInvalid.ok, false);

	// 4. Transition resolution
	const childPromoteBlocked = resolveMembershipUpdate(
		{ personalNumber: childPn, membershipType: "Children", membershipStatus: "approved" },
		{ membershipType: "Active", membershipStatus: "approved" },
	);
	assert.equal(childPromoteBlocked.ok, false);

	const adultGeneralApprove = resolveMembershipUpdate(
		{ personalNumber: adultPn, membershipType: "General", membershipStatus: "pending" },
		{ membershipStatus: "approved" },
	);
	assert.equal(adultGeneralApprove.ok, true);
	if (adultGeneralApprove.ok) {
		assert.equal(adultGeneralApprove.membershipType, "Active");
		assert.equal(adultGeneralApprove.membershipStatus, "approved");
		assert.equal(adultGeneralApprove.shouldIssueSetupToken, true);
		assert.equal(adultGeneralApprove.shouldSendApprovalEmail, true);
	}

	// 5. CSV parsing with quoted commas & BOM
	const csv = '\uFEFF"firstName","personalNumber"\n"Doe, Jane","10 05 15 60000"\n';
	const parsed = parseCsvText(csv);
	assert.deepEqual(parsed.headers, ["firstName", "personalNumber"]);
	assert.deepEqual(parsed.rows, [["Doe, Jane", "10 05 15 60000"]]);

	// 6. BRREG exception CSV parsing (headered + semicolon + headerless) and inverted tally
	const brregHeaderedCsv =
		'personnummer;merknad\n' +
		`${childPn};Annet trossamfunn\n` +
		'99999999999;Ugyldig fødselsnummer\n' +
		'bad-pn;Ugyldig\n';
	const parsedBrreg = parseBrregExceptionCsv(brregHeaderedCsv);
	assert.equal(parsedBrreg.hasHeaderRow, true);
	assert.equal(parsedBrreg.hasReasonColumn, true);
	assert.equal(parsedBrreg.entries.length, 2);
	assert.equal(parsedBrreg.malformedEntries.length, 1);
	assert.ok(parsedBrreg.entries[0].reason.includes("another religious organization"));
	assert.ok(parsedBrreg.entries[1].reason.includes("Invalid personal/D-number"));

	// Headerless single-column BRREG CSV
	const brregHeaderlessCsv = `${adultPn}\n`;
	const parsedHeaderless = parseBrregExceptionCsv(brregHeaderlessCsv);
	assert.equal(parsedHeaderless.hasHeaderRow, false);
	assert.equal(parsedHeaderless.entries.length, 1);
	assert.equal(parsedHeaderless.entries[0].personalNumber, adultPn);

	// Partitioning: flagged (in CSV) vs clean (not in CSV) vs unmatched CSV
	const partition = partitionBrregCrosscheckMembers(
		[
			{
				_id: "1",
				firstName: "Child",
				lastName: "Flagged",
				personalNumber: childPn,
				email: "parent@example.com",
				membershipType: "Children",
				membershipStatus: "approved",
			},
			{
				_id: "2",
				firstName: "Adult",
				lastName: "Clean",
				personalNumber: adultPn,
				email: "adult@example.com",
				membershipType: "General",
				membershipStatus: "pending",
			},
		],
		parsedBrreg.entries,
		refDate,
	);
	assert.equal(partition.flaggedCount, 1);
	assert.equal(partition.cleanCount, 1);
	assert.equal(partition.flaggedList[0].firstName, "Child");
	assert.equal(partition.cleanList[0].actionPreview, "promote_to_active");
	assert.equal(partition.cleanSummary.toPromoteToActive, 1);
	assert.equal(partition.unmatchedCsvEntries.length, 1);
	assert.equal(partition.unmatchedCsvEntries[0].personalNumber, "99999999999");
}
