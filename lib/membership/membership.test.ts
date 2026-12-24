import assert from "node:assert/strict";
import {
	ADULT_MINIMUM_AGE,
	MEMBERSHIP_TYPES,
	BRREG_MINSIDE_URL,
	buildGeneralMemberWelcomeEmailContent,
	buildBirthdayEligibleMemberQuery,
	buildMemberExportMongoQuery,
	calculateAgeFromPersonalNumber,
	evaluateBirthdayForPersonalNumber,
	findTodaysBirthdayMembers,
	findUpcomingBirthdayMembers,
	MISSING_FODSELSNUMMER_COLUMN_ERROR,
	getAvailableReportingYears,
	getChildCategoryFromAge,
	getChildCategoryFromPersonalNumber,
	getMembershipTypeBadgeClass,
	getReportingPeriodBounds,
	isAdultAge,
	isChildAge,
	parseBrregExceptionCsv,
	parseCsvText,
	parseMemberExportFilters,
	partitionBrregCrosscheckMembers,
	reconcileBrregCounts,
	resolveInitialMembership,
	resolveMembershipUpdate,
	selectMatchingMemberForReset,
	validateBrregCsvColumns,
	validatePersonalNumberUniqueness,
} from "./index";
import {
	buildExistingChildrenSummaries,
	signParentAddChildToken,
	validateParentEligibilityForAddChild,
	verifyParentAddChildToken,
} from "./parentVerification";

export function runMembershipUnitTests(): void {
	const refDate = new Date("2026-12-06T00:00:00Z");

	// 1. Constants & badge helper
	assert.equal(ADULT_MINIMUM_AGE, 15);
	assert.ok(MEMBERSHIP_TYPES.includes("Children"));
	assert.ok(getMembershipTypeBadgeClass("Children").includes("pink"));

	// 2. Age calculation including exact 15th birthday boundary & D-numbers
	// Born 2011-12-07 -> 14 on 2026-12-06 (child)
	const pn14 = "07121160000";
	assert.equal(calculateAgeFromPersonalNumber(pn14, refDate), 14);
	assert.equal(isChildAge(14), true);
	assert.equal(isAdultAge(14), false);

	// Born 2011-12-06 -> 15 on 2026-12-06 (adult)
	const pn15Adult = "06121160000";
	assert.equal(calculateAgeFromPersonalNumber(pn15Adult, refDate), 15);
	assert.equal(isChildAge(15), false);
	assert.equal(isAdultAge(15), true);

	// Born 2010-12-07 -> 15 on 2026-12-06 (also adult)
	const pn15 = "07121060000";
	assert.equal(calculateAgeFromPersonalNumber(pn15, refDate), 15);
	assert.equal(isChildAge(15), false);
	assert.equal(isAdultAge(15), true);

	// Born 2010-12-06 -> 16 on 2026-12-06 (adult)
	const pn16 = "06121060000";
	assert.equal(calculateAgeFromPersonalNumber(pn16, refDate), 16);
	assert.equal(isChildAge(16), false);
	assert.equal(isAdultAge(16), true);

	// D-number (day + 40): 46121060000 -> born 2010-12-06 -> age 16
	const dNumber16 = "46121060000";
	assert.equal(calculateAgeFromPersonalNumber(dNumber16, refDate), 16);

	// 2b. Child broadcast age categories (B: 0-5, G: 6-9, M: 10-12, U: 13-15 including promoted 15-year-olds)
	assert.equal(getChildCategoryFromAge(null), null);
	assert.equal(getChildCategoryFromAge(-1), null);
	assert.equal(getChildCategoryFromAge(0), "B");
	assert.equal(getChildCategoryFromAge(5), "B");
	assert.equal(getChildCategoryFromAge(6), "G");
	assert.equal(getChildCategoryFromAge(9), "G");
	assert.equal(getChildCategoryFromAge(10), "M");
	assert.equal(getChildCategoryFromAge(12), "M");
	assert.equal(getChildCategoryFromAge(13), "U");
	assert.equal(getChildCategoryFromAge(14), "U");
	assert.equal(getChildCategoryFromAge(15), "U");
	assert.equal(getChildCategoryFromAge(16), null);
	assert.equal(getChildCategoryFromPersonalNumber(pn14, refDate), "U");
	assert.equal(getChildCategoryFromPersonalNumber(pn15Adult, refDate), "U");
	assert.equal(getChildCategoryFromPersonalNumber(pn16, refDate), null);

	// 3. Initial membership resolution (public vs admin)
	// Using a clearly <15 PN relative to today (2015-05-10) and clearly >=15 PN (1990-03-12)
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

	const childToGeneralBlocked = resolveMembershipUpdate(
		{ personalNumber: childPn, membershipType: "Children", membershipStatus: "approved" },
		{ membershipType: "General" },
	);
	assert.equal(childToGeneralBlocked.ok, false);

	const childUnknownPnToGeneralBlocked = resolveMembershipUpdate(
		{ personalNumber: "00000000000", membershipType: "Children", membershipStatus: "approved" },
		{ membershipType: "General" },
	);
	assert.equal(childUnknownPnToGeneralBlocked.ok, false);

	const childStatusBlockAllowed = resolveMembershipUpdate(
		{ personalNumber: childPn, membershipType: "Children", membershipStatus: "approved" },
		{ membershipStatus: "blocked" },
	);
	assert.equal(childStatusBlockAllowed.ok, true);
	if (childStatusBlockAllowed.ok) {
		assert.equal(childStatusBlockAllowed.membershipType, "Children");
		assert.equal(childStatusBlockAllowed.membershipStatus, "blocked");
	}

	// BRREG verification for child keeps Children (never Active) and does not send setup/approval email
	const childBrregVerified = resolveMembershipUpdate(
		{ personalNumber: childPn, membershipType: "Children", membershipStatus: "approved" },
		{ membershipType: "Children", membershipStatus: "approved" },
	);
	assert.equal(childBrregVerified.ok, true);
	if (childBrregVerified.ok) {
		assert.equal(childBrregVerified.membershipType, "Children");
		assert.equal(childBrregVerified.membershipStatus, "approved");
		assert.equal(childBrregVerified.isActivatingMember, false);
		assert.equal(childBrregVerified.shouldIssueSetupToken, false);
		assert.equal(childBrregVerified.shouldSendApprovalEmail, false);
	}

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

	// 6. BRREG exception CSV parsing (requires Fødselsnummer column; supports semicolon & comma)
	const brregHeaderedCsv =
		'Fødselsnummer;merknad\n' +
		`${childPn};Annet trossamfunn\n` +
		'99999999999;Ugyldig fødselsnummer\n' +
		'bad-pn;Ugyldig\n';
	const parsedBrreg = parseBrregExceptionCsv(brregHeaderedCsv);
	assert.equal(parsedBrreg.hasHeaderRow, true);
	assert.equal(parsedBrreg.hasFodselsnummerColumn, true);
	assert.equal(parsedBrreg.hasReasonColumn, true);
	assert.equal(parsedBrreg.entries.length, 2);
	assert.equal(parsedBrreg.malformedEntries.length, 1);
	assert.ok(parsedBrreg.entries[0].reason.includes("another religious organization"));
	assert.ok(parsedBrreg.entries[1].reason.includes("Invalid personal/D-number"));

	// CSV without Fødselsnummer column (headerless, wrong column name, or empty) must fail validation
	const brregMissingColCsv = `personnummer;merknad\n${adultPn};UTGÅTT\n`;
	const missingColCheck = validateBrregCsvColumns(brregMissingColCsv);
	assert.equal(missingColCheck.valid, false);
	assert.equal(missingColCheck.error, MISSING_FODSELSNUMMER_COLUMN_ERROR);
	const parsedMissingCol = parseBrregExceptionCsv(brregMissingColCsv);
	assert.equal(parsedMissingCol.hasFodselsnummerColumn, false);
	assert.equal(parsedMissingCol.entries.length, 0);

	const brregHeaderlessCsv = `${adultPn}\n`;
	const headerlessCheck = validateBrregCsvColumns(brregHeaderlessCsv);
	assert.equal(headerlessCheck.valid, false);
	assert.equal(headerlessCheck.error, MISSING_FODSELSNUMMER_COLUMN_ERROR);
	const parsedHeaderless = parseBrregExceptionCsv(brregHeaderlessCsv);
	assert.equal(parsedHeaderless.hasFodselsnummerColumn, false);
	assert.equal(parsedHeaderless.entries.length, 0);

	// Headerless 2-column row where column 2 contains "fødselsnummer" text must NOT falsely match
	const headerlessFalsePositiveCsv = `${adultPn};Ugyldig fødselsnummer\n`;
	assert.equal(validateBrregCsvColumns(headerlessFalsePositiveCsv).valid, false);
	assert.equal(parseBrregExceptionCsv(headerlessFalsePositiveCsv).hasFodselsnummerColumn, false);

	// Multi-column CSV with Fødselsnummer as non-first column is accepted
	const multiColCsv = `First Name,Fødselsnummer,Status\nRam,${adultPn},UTGÅTT\n`;
	assert.equal(validateBrregCsvColumns(multiColCsv).valid, true);
	const parsedMultiCol = parseBrregExceptionCsv(multiColCsv);
	assert.equal(parsedMultiCol.hasFodselsnummerColumn, true);
	assert.equal(parsedMultiCol.entries.length, 1);
	assert.equal(parsedMultiCol.entries[0].personalNumber, adultPn);
	assert.equal(parsedMultiCol.entries[0].reasonCode, "UTGATT");

	// Partitioning: flagged (in CSV) vs clean (not in CSV) vs unmatched CSV + rejected children case
	const cleanChildPn = "12061660000"; // Born 2016-06-12 -> age 10 on refDate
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
			{
				_id: "3",
				firstName: "Child",
				lastName: "Clean",
				personalNumber: cleanChildPn,
				email: "parent2@example.com",
				membershipType: "Children",
				membershipStatus: "approved",
			},
		],
		parsedBrreg.entries,
		refDate,
	);
	assert.equal(partition.flaggedCount, 1);
	assert.equal(partition.cleanCount, 2);
	assert.equal(partition.flaggedList[0].firstName, "Child");
	assert.equal(partition.flaggedList[0].isChild, true);
	assert.equal(partition.flaggedChildrenList.length, 1);
	assert.equal(partition.flaggedChildrenList[0].personalNumber, childPn);
	assert.equal(partition.flaggedSummary.total, 1);
	assert.equal(partition.flaggedSummary.childrenCount, 1);
	assert.equal(partition.flaggedSummary.adultCount, 0);
	assert.equal(partition.cleanList[0].actionPreview, "promote_to_active");
	assert.equal(partition.cleanList[1].actionPreview, "verify_child");
	assert.equal(partition.cleanList[1].isChild, true);
	assert.equal(partition.cleanSummary.toPromoteToActive, 1);
	assert.equal(partition.cleanSummary.childrenToVerify, 1);
	assert.equal(partition.unmatchedCsvEntries.length, 1);
	assert.equal(partition.unmatchedCsvEntries[0].personalNumber, "99999999999");

	// 7. BRREG 3-column CSV (Fødselsnummber, Status, Tilleggsinfo) + D-nummer replacement + 2025/2026 date cutoff
	const oldDNumber = "52039012345"; // D-number for 1990-03-12
	const replacementPN = "12039098765"; // Permanent PN in Tilleggsinfo
	const member2026PN = "15058512345"; // Joined in 2026 (must NOT be verified by 2025 check)
	const member2025DoublePN = "20019212345";

	const threeColCsv =
		'Fødselsnummber;Status;Tilleggsinfo\n' +
		`${oldDNumber};UTGÅTT;Nytt fødselsnummer ${replacementPN}\n` +
		`${member2025DoublePN};DOBBELT MEDLEMSKAP;Registrert i annet trossamfunn\n` +
		'44018012345;D-NUMMER;\n';

	const parsedThreeCol = parseBrregExceptionCsv(threeColCsv);
	assert.equal(parsedThreeCol.hasHeaderRow, true);
	assert.equal(parsedThreeCol.hasReasonColumn, true);
	assert.equal(parsedThreeCol.hasAdditionalInfoColumn, true);
	assert.equal(parsedThreeCol.entries.length, 3);
	assert.equal(parsedThreeCol.entries[0].reasonCode, "UTGATT");
	assert.equal(parsedThreeCol.entries[0].replacementPersonalNumber, replacementPN);
	assert.equal(parsedThreeCol.entries[0].recommendedStatus, "follow_up_needed");
	assert.equal(parsedThreeCol.entries[1].reasonCode, "DOBBELT_MEDLEMSKAP");
	assert.equal(parsedThreeCol.entries[1].recommendedStatus, "follow_up_needed");
	assert.equal(parsedThreeCol.entries[2].reasonCode, "D_NUMMER");
	assert.equal(parsedThreeCol.reasonCounts.UTGATT, 1);
	assert.equal(parsedThreeCol.reasonCounts.DOBBELT_MEDLEMSKAP, 1);
	assert.equal(parsedThreeCol.reasonCounts.D_NUMMER, 1);

	const { periodStart, periodEnd } = getReportingPeriodBounds(2025, "joined_in_year");
	const year2025Partition = partitionBrregCrosscheckMembers(
		[
			{
				_id: "m1",
				firstName: "Old",
				lastName: "DNum",
				personalNumber: oldDNumber,
				email: "dnum@example.com",
				membershipType: "General",
				membershipStatus: "pending",
				createdAt: "2025-04-10T10:00:00Z",
			},
			{
				_id: "m2",
				firstName: "Clean",
				lastName: "Member2025",
				personalNumber: adultPn,
				email: "clean2025@example.com",
				membershipType: "General",
				membershipStatus: "pending",
				createdAt: "2025-11-20T10:00:00Z",
			},
			{
				_id: "m3",
				firstName: "Joined",
				lastName: "Early2026",
				personalNumber: member2026PN,
				email: "jan2026@example.com",
				membershipType: "General",
				membershipStatus: "pending",
				createdAt: "2026-02-15T10:00:00Z",
			},
		],
		parsedThreeCol.entries,
		{ referenceDate: refDate, periodStart, periodEnd },
	);

	assert.equal(year2025Partition.totalScopedMembers, 2);
	assert.equal(year2025Partition.excludedAfterCutoffCount, 1);
	assert.equal(year2025Partition.flaggedCount, 1);
	assert.equal(year2025Partition.cleanCount, 1);
	assert.equal(year2025Partition.cleanList[0]._id, "m2");
	assert.equal(year2025Partition.flaggedList[0].replacementPersonalNumber, replacementPN);

	// 8. Reconciliation helper
	const recon = reconcileBrregCounts({
		cleanCount: 1,
		flaggedInScopeCount: 1,
		totalCsvEntries: 3,
		brregGyldigCount: 1,
		brregUtgattCount: 3,
	});
	assert.equal(recon.isExactMatch, true);
	assert.equal(recon.gyldigDelta, 0);
	assert.equal(recon.utgattDeltaVsCsv, 0);

	// 9. Export filter query builder
	const exportFilters = parseMemberExportFilters(
		new URLSearchParams("osloStatus=needs_action&brregReason=DOBBELT_MEDLEMSKAP&year=2025&type=General,Active"),
	);
	const exportQuery = buildMemberExportMongoQuery(exportFilters);
	assert.ok(Array.isArray((exportQuery as { $and?: unknown[] }).$and));

	// 10. Dynamic reporting years from 2025 through current year
	assert.deepEqual(
		getAvailableReportingYears([], new Date("2026-12-06T00:00:00Z")),
		[2026, 2025],
	);
	assert.deepEqual(
		getAvailableReportingYears([], new Date("2028-05-01T00:00:00Z")),
		[2028, 2027, 2026, 2025],
	);

	// 11. Birthday matching across all membership types, statuses, D-numbers, and Oslo timezone
	assert.deepEqual(buildBirthdayEligibleMemberQuery(), {
		membershipStatus: { $ne: "blocked" },
		personalNumber: { $exists: true, $ne: "" },
		email: { $exists: true, $ne: "" },
	});

	const osloDec6 = new Date("2026-12-06T08:00:00Z"); // 09:00 CET on 2026-12-06
	const dec6DNumEval = evaluateBirthdayForPersonalNumber(dNumber16, osloDec6);
	assert.equal(dec6DNumEval.isBirthday, true);
	assert.equal(dec6DNumEval.birthDateIso, "2010-12-06");
	assert.equal(dec6DNumEval.age, 16);

	const birthdayMatchResult = findTodaysBirthdayMembers(
		[
			{
				_id: "b-general",
				firstName: "Ram",
				lastName: "General",
				email: "ram@example.com",
				personalNumber: "06129012345",
				membershipType: "General",
				membershipStatus: "pending",
			},
			{
				_id: "b-child",
				firstName: "Sita",
				lastName: "Child",
				email: "parent@example.com",
				personalNumber: "06121560000",
				membershipType: "Children",
				membershipStatus: "approved",
			},
			{
				_id: "b-active-dnum",
				firstName: "Hari",
				lastName: "ActiveDNum",
				email: "hari@example.com",
				personalNumber: dNumber16,
				membershipType: "Active",
				membershipStatus: "approved",
			},
			{
				_id: "b-exec",
				firstName: "Gita",
				lastName: "Exec",
				email: "gita@example.com",
				personalNumber: "06128012345",
				membershipType: "Executive",
				membershipStatus: "approved",
			},
			{
				_id: "b-advisor",
				firstName: "Shyam",
				lastName: "Advisor",
				email: "shyam@example.com",
				personalNumber: "06127012345",
				membershipType: "Advisor",
				membershipStatus: "approved",
			},
			{
				_id: "b-blocked",
				firstName: "Blocked",
				lastName: "User",
				email: "blocked@example.com",
				personalNumber: "06129099999",
				membershipType: "General",
				membershipStatus: "blocked",
			},
			{
				_id: "b-other-day",
				firstName: "Other",
				lastName: "Day",
				email: "other@example.com",
				personalNumber: pn15, // 07 Dec
				membershipType: "General",
				membershipStatus: "pending",
			},
			{
				_id: "b-no-email",
				firstName: "No",
				lastName: "Email",
				email: "   ",
				personalNumber: "06129011111",
				membershipType: "General",
				membershipStatus: "pending",
			},
			{
				_id: "b-bad-pn",
				firstName: "Bad",
				lastName: "PN",
				email: "bad@example.com",
				personalNumber: "31029012345",
				membershipType: "Active",
				membershipStatus: "approved",
			},
		],
		osloDec6,
	);

	assert.equal(birthdayMatchResult.date, "2026-12-06");
	assert.equal(birthdayMatchResult.birthdayMembers.length, 5);
	assert.deepEqual(
		birthdayMatchResult.birthdayMembers.map((m) => m.membershipType),
		["General", "Children", "Active", "Executive", "Advisor"],
	);
	assert.equal(birthdayMatchResult.birthdayMembers[0].age, 36);
	assert.equal(birthdayMatchResult.birthdayMembers[1].age, 11);
	assert.equal(birthdayMatchResult.birthdayMembers[2].age, 16);
	assert.equal(birthdayMatchResult.skippedMissingEmail, 1);
	assert.equal(birthdayMatchResult.skippedInvalidPersonalNumber, 1);

	// Late-night UTC (23:30Z on Dec 6) is already Dec 7 in Europe/Oslo (CET = UTC+1)
	const osloDec7FromUtcLateNight = findTodaysBirthdayMembers(
		[
			{
				_id: "b-dec7",
				firstName: "Dec",
				lastName: "Seven",
				email: "dec7@example.com",
				personalNumber: pn15, // 07.12.2010
				membershipType: "General",
				membershipStatus: "pending",
			},
		],
		new Date("2026-12-06T23:30:00Z"),
	);
	assert.equal(osloDec7FromUtcLateNight.date, "2026-12-07");
	assert.equal(osloDec7FromUtcLateNight.birthdayMembers.length, 1);
	assert.equal(osloDec7FromUtcLateNight.birthdayMembers[0].age, 16);

	// 12. Upcoming birthdays include today (daysUntilBirthday === 0) at any time of day,
	// calculate turning age accurately, and track birthdayWishSent per target birthday year
	const middayDec7Oslo = new Date("2026-12-07T12:02:03Z"); // 13:02 CET on 2026-12-07
	const upcomingResult = findUpcomingBirthdayMembers(
		[
			{
				_id: "u-today-sent",
				firstName: "Sita",
				middleName: "Shiwani",
				lastName: "Shrestha",
				email: "sitastha280@gmail.com",
				personalNumber: "07128122227",
				membershipType: "Executive",
				membershipStatus: "approved",
				lastBirthdayEmailYear: 2026,
				lastBirthdayEmailSentAt: "2026-12-07T11:45:00.000Z",
			},
			{
				_id: "u-today-unsent",
				firstName: "Hari",
				lastName: "Today",
				email: "hari@example.com",
				personalNumber: "07129012345",
				membershipType: "Active",
				membershipStatus: "approved",
				lastBirthdayEmailYear: 2025,
			},
			{
				_id: "u-next-year-jan",
				firstName: "Jan",
				lastName: "Member",
				email: "jan@example.com",
				personalNumber: "02019512345", // Jan 2, 1995 (26 days away on Dec 7)
				membershipType: "General",
				membershipStatus: "pending",
				lastBirthdayEmailYear: 2026, // Sent in Jan 2026; not yet sent for Jan 2027
			},
			{
				_id: "u-yesterday",
				firstName: "Past",
				lastName: "Birthday",
				email: "past@example.com",
				personalNumber: "06129012345",
				membershipType: "General",
				membershipStatus: "approved",
			},
			{
				_id: "u-blocked",
				firstName: "Blocked",
				lastName: "Member",
				email: "blocked@example.com",
				personalNumber: "07129099999",
				membershipType: "General",
				membershipStatus: "blocked",
			},
		],
		{ referenceDate: middayDec7Oslo, windowDays: 30 },
	);

	assert.equal(upcomingResult.date, "2026-12-07");
	assert.equal(upcomingResult.upcomingBirthdays.length, 3);
	assert.equal(upcomingResult.upcomingBirthdays[0].fullName, "Hari Today");
	assert.equal(upcomingResult.upcomingBirthdays[0].daysUntilBirthday, 0);
	assert.equal(upcomingResult.upcomingBirthdays[0].age, 36);
	assert.equal(upcomingResult.upcomingBirthdays[0].birthdayWishSent, false);

	assert.equal(upcomingResult.upcomingBirthdays[1].fullName, "Sita Shiwani Shrestha");
	assert.equal(upcomingResult.upcomingBirthdays[1].daysUntilBirthday, 0);
	assert.equal(upcomingResult.upcomingBirthdays[1].age, 45);
	assert.equal(upcomingResult.upcomingBirthdays[1].birthdayWishSent, true);
	assert.equal(upcomingResult.upcomingBirthdays[1].lastBirthdayEmailSentAt, "2026-12-07T11:45:00.000Z");

	assert.equal(upcomingResult.upcomingBirthdays[2].fullName, "Jan Member");
	assert.equal(upcomingResult.upcomingBirthdays[2].daysUntilBirthday, 26);
	assert.equal(upcomingResult.upcomingBirthdays[2].age, 32);
	assert.equal(upcomingResult.upcomingBirthdays[2].birthdayWishSent, false);

	// 13. Personal number uniqueness across main applicant, children in submission, and existing DB records
	const secondChildPn = "14081860000";

	const uniquePass = validatePersonalNumberUniqueness(
		adultPn,
		[
			{ firstName: "Biplav", lastName: "Aryal", personalNumber: childPn },
			{ firstName: "Aarav", lastName: "Aryal", personalNumber: secondChildPn },
		],
		["99999999999"],
	);
	assert.equal(uniquePass.ok, true);

	// Main applicant already exists in DB
	const mainExists = validatePersonalNumberUniqueness(
		adultPn,
		[{ firstName: "Biplav", lastName: "Aryal", personalNumber: childPn }],
		[adultPn],
	);
	assert.equal(mainExists.ok, false);
	if (!mainExists.ok) {
		assert.equal(mainExists.conflictScope, "main");
	}

	// Child already exists in DB (e.g. other parent already registered the child)
	const childAlreadyRegistered = validatePersonalNumberUniqueness(
		adultPn,
		[{ firstName: "Biplav", lastName: "Aryal", personalNumber: childPn }],
		[childPn],
	);
	assert.equal(childAlreadyRegistered.ok, false);
	if (!childAlreadyRegistered.ok) {
		assert.equal(childAlreadyRegistered.conflictScope, "family");
		assert.equal(childAlreadyRegistered.familyIndex, 0);
		assert.ok(childAlreadyRegistered.error.includes("Biplav Aryal"));
	}

	// Child shares personal number with another child in the same submission
	const duplicateChildInForm = validatePersonalNumberUniqueness(
		adultPn,
		[
			{ firstName: "Biplav", lastName: "Aryal", personalNumber: childPn },
			{ firstName: "Biplav", lastName: "Aryal", personalNumber: childPn },
		],
		[],
	);
	assert.equal(duplicateChildInForm.ok, false);
	if (!duplicateChildInForm.ok) {
		assert.equal(duplicateChildInForm.conflictScope, "family");
		assert.equal(duplicateChildInForm.familyIndex, 1);
	}

	// Child uses the same personal number as the main applicant
	const childMatchesMain = validatePersonalNumberUniqueness(
		adultPn,
		[{ firstName: "Child", lastName: "Same", personalNumber: adultPn }],
		[],
	);
	assert.equal(childMatchesMain.ok, false);
	if (!childMatchesMain.ok) {
		assert.equal(childMatchesMain.conflictScope, "family");
		assert.equal(childMatchesMain.familyIndex, 0);
	}

	// 12. Bilingual General Member welcome email content (Devanagari Nepali + English + BRREG notice)
	const welcomeEmail = buildGeneralMemberWelcomeEmailContent({
		name: "Sita <Sharma>",
		membershipId: "PNT-2026-0042",
		familyMembers: ["Aarav & Sharma"],
		baseUrl: "https://nepalihindu.no",
	});
	assert.ok(welcomeEmail.subject.includes("पशुपतिनाथ नर्वे मन्दिर"));
	assert.ok(welcomeEmail.subject.includes("Welcome to Pashupatinath Norway Temple"));
	assert.ok(welcomeEmail.text.includes("नमस्ते Sita <Sharma> जी"));
	assert.ok(welcomeEmail.text.includes("Hello Sita <Sharma>"));
	assert.ok(welcomeEmail.text.includes("PNT-2026-0042"));
	assert.ok(welcomeEmail.text.includes("Aarav & Sharma"));
	assert.ok(welcomeEmail.text.includes("अनुदान-योग्य"));
	assert.ok(welcomeEmail.text.includes("grant-eligible member next year"));
	assert.ok(welcomeEmail.text.includes("डिसेम्बर"));
	assert.ok(welcomeEmail.text.includes("within December"));
	assert.ok(welcomeEmail.text.includes(BRREG_MINSIDE_URL));
	assert.ok(welcomeEmail.text.includes("https://nepalihindu.no/utmeldingsblankett-juli2006.pdf"));
	assert.ok(welcomeEmail.html.includes(`href="${BRREG_MINSIDE_URL}"`));
	assert.equal(welcomeEmail.html.includes("Sita &lt;Sharma&gt;"), true);
	assert.equal(welcomeEmail.html.includes("Aarav &amp; Sharma"), true);
	assert.ok(!welcomeEmail.html.includes("Sita <Sharma>"));
}

export async function runParentVerificationUnitTests(): Promise<void> {
	const refDate = new Date("2026-12-06T00:00:00Z");
	const adultPn = "12039012345";
	const childPn = "10051560000";

	// 1. Valid General (pending) or Active (approved) adult parent with matching phone & address
	const eligiblePending = validateParentEligibilityForAddChild(
		{
			_id: "parent-1",
			membershipType: "General",
			membershipStatus: "pending",
			personalNumber: adultPn,
			phone: "+47 98765432",
			address: "Ammerudhellinga 39",
			city: "Oslo",
			postalCode: "0959",
		},
		"98765432",
		refDate,
	);
	assert.equal(eligiblePending.ok, true);
	if (eligiblePending.ok) {
		assert.equal(eligiblePending.parentPersonalNumber, adultPn);
		assert.equal(eligiblePending.parentPhoneDigits, "98765432");
	}

	// 2. Rejects Children membership record acting as parent
	const childAsParent = validateParentEligibilityForAddChild(
		{
			_id: "child-1",
			membershipType: "Children",
			membershipStatus: "approved",
			personalNumber: childPn,
			phone: "98765432",
			address: "Ammerudhellinga 39",
			city: "Oslo",
			postalCode: "0959",
		},
		"98765432",
		refDate,
	);
	assert.equal(childAsParent.ok, false);
	if (!childAsParent.ok) {
		assert.equal(childAsParent.reason, "not_adult");
	}

	// 3. Rejects blocked parent
	const blockedParent = validateParentEligibilityForAddChild(
		{
			_id: "parent-2",
			membershipType: "Active",
			membershipStatus: "blocked",
			personalNumber: adultPn,
			phone: "98765432",
			address: "Ammerudhellinga 39",
			city: "Oslo",
			postalCode: "0959",
		},
		"98765432",
		refDate,
	);
	assert.equal(blockedParent.ok, false);
	if (!blockedParent.ok) {
		assert.equal(blockedParent.reason, "blocked");
	}

	// 4. Rejects phone mismatch
	const phoneMismatch = validateParentEligibilityForAddChild(
		{
			_id: "parent-1",
			membershipType: "Active",
			membershipStatus: "approved",
			personalNumber: adultPn,
			phone: "98765432",
			address: "Ammerudhellinga 39",
			city: "Oslo",
			postalCode: "0959",
		},
		"91234567",
		refDate,
	);
	assert.equal(phoneMismatch.ok, false);
	if (!phoneMismatch.ok) {
		assert.equal(phoneMismatch.reason, "phone_mismatch");
	}

	// 5. Rejects incomplete household address
	const incompleteAddress = validateParentEligibilityForAddChild(
		{
			_id: "parent-1",
			membershipType: "Active",
			membershipStatus: "approved",
			personalNumber: adultPn,
			phone: "98765432",
			address: "",
			city: "Oslo",
			postalCode: "0959",
		},
		"98765432",
		refDate,
	);
	assert.equal(incompleteAddress.ok, false);
	if (!incompleteAddress.ok) {
		assert.equal(incompleteAddress.reason, "incomplete_address");
	}

	// 6. JWT sign & verify round-trip + tamper rejection
	const token = await signParentAddChildToken({
		parentId: "65f1a2b3c4d5e6f7a8b9c0d1",
		parentPersonalNumber: adultPn,
		parentPhone: "98765432",
	});
	const verified = await verifyParentAddChildToken(token);
	assert.ok(verified);
	assert.equal(verified?.parentId, "65f1a2b3c4d5e6f7a8b9c0d1");
	assert.equal(verified?.parentPersonalNumber, adultPn);
	assert.equal(verified?.parentPhone, "98765432");

	assert.equal(await verifyParentAddChildToken(`${token}tampered`), null);
	assert.equal(await verifyParentAddChildToken(""), null);

	// 7. Existing children summary deduplication, parent exclusion & PII stripping
	const summaries = buildExistingChildrenSummaries(
		[
			{
				membershipId: "PNT-2026-0001",
				firstName: "Ram",
				lastName: "Sharma",
				personalNumber: adultPn, // parent should be excluded
				membershipType: "Active",
				membershipStatus: "approved",
			},
			{
				membershipId: "PNT-2026-0002",
				firstName: "Aarav",
				lastName: "Sharma",
				personalNumber: childPn,
				membershipType: "Children",
				membershipStatus: "approved",
			},
			{
				membershipId: "PNT-2026-0002",
				firstName: "Aarav",
				lastName: "Sharma",
				personalNumber: childPn, // duplicate should be deduped
				membershipType: "Children",
				membershipStatus: "approved",
			},
		],
		adultPn,
	);
	assert.equal(summaries.length, 1);
	assert.equal(summaries[0].membershipId, "PNT-2026-0002");
	assert.equal(summaries[0].firstName, "Aarav");
	assert.equal("personalNumber" in summaries[0], false);

	// 8. Shared-email password reset candidate selection
	const sharedCandidates = [
		{ _id: "1", membershipId: "PNT-2026-0010", personalNumber: "12039012345", firstName: "Ram" },
		{ _id: "2", membershipId: "PNT-2026-0011", personalNumber: "06121060000", firstName: "Sita" },
		{ _id: "3", membershipId: "PNT-2026-0012", personalNumber: "15058512345", firstName: "Gita" },
	];

	// Single adult (even if Children exist in DB, they are excluded before this call)
	const singleMatch = selectMatchingMemberForReset([sharedCandidates[0]]);
	assert.equal(singleMatch.status, "selected");
	if (singleMatch.status === "selected") {
		assert.equal(singleMatch.member._id, "1");
	}

	// Multiple adults without identifier -> ambiguous
	assert.equal(selectMatchingMemberForReset(sharedCandidates).status, "ambiguous");

	// Disambiguate by Membership ID (case-insensitive)
	const byMemberId = selectMatchingMemberForReset(sharedCandidates, "pnt-2026-0011");
	assert.equal(byMemberId.status, "selected");
	if (byMemberId.status === "selected") {
		assert.equal(byMemberId.member._id, "2");
	}

	// Disambiguate by Personal Number (with spaces)
	const byPn = selectMatchingMemberForReset(sharedCandidates, "150585 12345");
	assert.equal(byPn.status, "selected");
	if (byPn.status === "selected") {
		assert.equal(byPn.member._id, "3");
	}

	// Unknown identifier -> not_matched
	assert.equal(selectMatchingMemberForReset(sharedCandidates, "PNT-9999-9999").status, "not_matched");
}
