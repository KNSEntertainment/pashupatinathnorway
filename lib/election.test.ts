import assert from "node:assert/strict";
import {
	computeElectionResults,
	createReceiptCode,
	getEffectiveElectionStatus,
	hashOtpCode,
	isElectionBallotStructureLocked,
	isMemberEligibleToVote,
	parseOptionalElectionDate,
	selectSharedEmailVoter,
	signElectionVerificationToken,
	slugifyPositionId,
	STANDARD_BOARD_POSITIONS,
	validateBallotSelections,
	validateElectionSchedule,
	validateElectionStatusTransition,
	validateTieBreakWinnersInput,
	verifyElectionVerificationToken,
	type ElectionCandidateDoc,
	type ElectionPositionInput,
} from "./election";
import { filterAndSortVoters, summarizeVoterRoll, type VoterRollItem } from "./votersList";

export function runElectionUnitTests(): void {
	// 1. Standard template & slugify
	assert.ok(STANDARD_BOARD_POSITIONS.length >= 5);
	assert.equal(slugifyPositionId("Vice Chairperson"), "vice-chairperson");

	// 2. Schedule phase resolution
	const now = new Date("2027-03-10T12:00:00Z");
	assert.equal(
		getEffectiveElectionStatus(
			{
				status: "draft",
				nominationStart: "2027-03-01T00:00:00Z",
				nominationEnd: "2027-03-15T23:59:59Z",
				votingStart: "2027-03-20T00:00:00Z",
				votingEnd: "2027-03-25T23:59:59Z",
			},
			now
		),
		"nomination"
	);
	assert.equal(
		getEffectiveElectionStatus(
			{
				status: "nomination",
				votingStart: "2027-03-09T00:00:00Z",
				votingEnd: "2027-03-15T23:59:59Z",
			},
			now
		),
		"voting"
	);
	assert.equal(
		getEffectiveElectionStatus(
			{
				status: "voting",
				votingStart: "2027-03-01T00:00:00Z",
				votingEnd: "2027-03-09T23:59:59Z",
			},
			now
		),
		"closed"
	);
	// Explicit terminal state overrides schedule
	assert.equal(
		getEffectiveElectionStatus(
			{
				status: "results_published",
				votingStart: "2027-03-01T00:00:00Z",
				votingEnd: "2027-03-25T23:59:59Z",
			},
			now
		),
		"results_published"
	);

	// 3. Eligibility checks
	assert.equal(
		isMemberEligibleToVote(
			{ membershipStatus: "approved", membershipType: "General" },
			{ eligibleVoterTypes: ["General", "Active", "Executive", "Advisor"] }
		).eligible,
		true
	);
	assert.equal(
		isMemberEligibleToVote(
			{ membershipStatus: "approved", membershipType: "Children" },
			{ eligibleVoterTypes: ["General", "Active", "Executive", "Advisor"] }
		).eligible,
		false
	);
	assert.equal(
		isMemberEligibleToVote(
			{ membershipStatus: "pending", membershipType: "Active" },
			{ eligibleVoterTypes: ["Active"] }
		).eligible,
		false
	);
	assert.equal(
		isMemberEligibleToVote(
			{ membershipStatus: "approved", membershipType: "Active", osloVerificationStatus: "pending" },
			{ eligibleVoterTypes: ["Active"], requireBrregVerified: true }
		).eligible,
		false
	);

	// 4. Ballot validation
	const positions: ElectionPositionInput[] = [
		{ positionId: "chair", title: "Chairperson", targetMembershipType: "Executive", seats: 1, displayOrder: 1 },
		{ positionId: "exec", title: "Executive Member", targetMembershipType: "Executive", seats: 2, displayOrder: 2 },
	];
	const candidates: ElectionCandidateDoc[] = [
		{
			_id: "c1",
			membershipRef: "m1",
			memberName: "Asha",
			membershipId: "PNT-1",
			membershipType: "Active",
			positionId: "chair",
			source: "admin_added",
			status: "approved",
		},
		{
			_id: "c2",
			membershipRef: "m2",
			memberName: "Bikash",
			membershipId: "PNT-2",
			membershipType: "Active",
			positionId: "chair",
			source: "self_nomination",
			status: "pending",
		},
		{
			_id: "c3",
			membershipRef: "m3",
			memberName: "Chitra",
			membershipId: "PNT-3",
			membershipType: "Active",
			positionId: "exec",
			source: "admin_added",
			status: "approved",
		},
		{
			_id: "c4",
			membershipRef: "m4",
			memberName: "Dipak",
			membershipId: "PNT-4",
			membershipType: "General",
			positionId: "exec",
			source: "admin_added",
			status: "approved",
		},
		{
			_id: "c5",
			membershipRef: "m5",
			memberName: "Esha",
			membershipId: "PNT-5",
			membershipType: "Active",
			positionId: "exec",
			source: "admin_added",
			status: "approved",
		},
	];

	assert.equal(validateBallotSelections([{ positionId: "chair", candidateId: "c1" }], positions, candidates).valid, true);
	// Pending candidate rejected
	assert.equal(validateBallotSelections([{ positionId: "chair", candidateId: "c2" }], positions, candidates).valid, false);
	// Exceeding seats rejected
	assert.equal(
		validateBallotSelections(
			[
				{ positionId: "exec", candidateId: "c3" },
				{ positionId: "exec", candidateId: "c4" },
				{ positionId: "exec", candidateId: "c5" },
			],
			positions,
			candidates
		).valid,
		false
	);

	// 5. Tallying & tie detection
	const votes = [
		{ selections: [{ positionId: "chair", candidateId: "c1" }, { positionId: "exec", candidateId: "c3" }, { positionId: "exec", candidateId: "c4" }] },
		{ selections: [{ positionId: "chair", candidateId: "c1" }, { positionId: "exec", candidateId: "c3" }, { positionId: "exec", candidateId: "c5" }] },
	];
	const results = computeElectionResults(positions, candidates, votes);
	assert.equal(results[0].winners[0].candidateId, "c1");
	// c3 has 2 votes, c4 and c5 tie for 2nd seat with 1 vote each
	assert.equal(results[1].hasTieAtCutoff, true);
	assert.deepEqual(
		results[1].winners.map((w) => w.candidateId),
		["c3"]
	);
	// With tie-break override
	const resolved = computeElectionResults(positions, candidates, votes, { exec: ["c5"] });
	assert.equal(resolved[1].hasTieAtCutoff, false);
	assert.deepEqual(
		resolved[1].winners.map((w) => w.candidateId),
		["c3", "c5"]
	);

	// 6. Fail-closed secret, keyed OTP hashing & signed OTP token verification
	const prevElectionSecret = process.env.ELECTION_TOKEN_SECRET;
	const prevNextAuthSecret = process.env.NEXTAUTH_SECRET;
	try {
		delete process.env.ELECTION_TOKEN_SECRET;
		delete process.env.NEXTAUTH_SECRET;
		assert.throws(() =>
			signElectionVerificationToken({ electionId: "e1", memberId: "m1", purpose: "vote" })
		);

		process.env.ELECTION_TOKEN_SECRET = "unit-test-election-secret";
		const token1 = signElectionVerificationToken({ electionId: "e1", memberId: "m1", purpose: "vote" });
		const token2 = signElectionVerificationToken({ electionId: "e1", memberId: "m1", purpose: "vote" });
		const verified = verifyElectionVerificationToken(token1);
		const verified2 = verifyElectionVerificationToken(token2);
		assert.equal(verified?.electionId, "e1");
		assert.equal(verified?.memberId, "m1");
		assert.ok(verified?.jti && verified2?.jti && verified.jti !== verified2.jti);
		assert.equal(verifyElectionVerificationToken(`${token1}tampered`), null);

		const otpHashA = hashOtpCode("123456", { electionId: "e1", memberId: "m1", purpose: "vote" });
		const otpHashB = hashOtpCode("123456", { electionId: "e1", memberId: "m2", purpose: "vote" });
		assert.notEqual(otpHashA, otpHashB);
		assert.ok(createReceiptCode().startsWith("VOTE-"));
		assert.equal(createReceiptCode().length, 21);
	} finally {
		if (prevElectionSecret === undefined) delete process.env.ELECTION_TOKEN_SECRET;
		else process.env.ELECTION_TOKEN_SECRET = prevElectionSecret;
		if (prevNextAuthSecret === undefined) delete process.env.NEXTAUTH_SECRET;
		else process.env.NEXTAUTH_SECRET = prevNextAuthSecret;
	}

	// 6b. Phase immutability, schedule validation & tie-break validation
	assert.equal(
		validateElectionStatusTransition({
			currentEffectiveStatus: "closed",
			nextStatus: "voting",
			totalBallotsCast: 10,
		}).ok,
		false
	);
	assert.equal(
		validateElectionStatusTransition({
			currentEffectiveStatus: "closed",
			nextStatus: "results_published",
			totalBallotsCast: 10,
		}).ok,
		true
	);
	assert.equal(
		validateElectionStatusTransition({
			currentEffectiveStatus: "results_published",
			nextStatus: "voting",
			totalBallotsCast: 10,
		}).ok,
		false
	);
	assert.equal(isElectionBallotStructureLocked("nomination", 0), false);
	assert.equal(isElectionBallotStructureLocked("voting", 0), true);
	assert.equal(isElectionBallotStructureLocked("nomination", 1), true);

	assert.equal(parseOptionalElectionDate("not-a-date", "voting start").ok, false);
	assert.equal(
		validateElectionSchedule({
			nominationStart: new Date("2027-03-10T00:00:00Z"),
			nominationEnd: new Date("2027-03-05T00:00:00Z"),
		}).ok,
		false
	);
	assert.equal(
		validateTieBreakWinnersInput({
			effectiveStatus: "voting",
			positions,
			candidates,
			votes,
			rawTieBreaks: { exec: ["c5"] },
		}).ok,
		false
	);
	assert.equal(
		validateTieBreakWinnersInput({
			effectiveStatus: "closed",
			positions,
			candidates,
			votes,
			rawTieBreaks: { chair: ["c1"] },
		}).ok,
		false
	);
	assert.equal(
		validateTieBreakWinnersInput({
			effectiveStatus: "closed",
			positions,
			candidates,
			votes,
			rawTieBreaks: { exec: ["c5"] },
		}).ok,
		true
	);

	// 7. Shared-email voter disambiguation requires private 11-digit personal number
	const household = [
		{ _id: "m1", personalNumber: "15058512345" },
		{ _id: "m2", personalNumber: "22088754321" },
	];
	assert.equal(selectSharedEmailVoter([household[0]]).status, "selected");
	assert.equal(selectSharedEmailVoter(household).status, "requires_personal_number");
	assert.equal(selectSharedEmailVoter(household, "PNT-2026-0001").status, "requires_personal_number");
	const matched = selectSharedEmailVoter(household, "220887 54321");
	assert.equal(matched.status, "selected");
	if (matched.status === "selected") {
		assert.equal(matched.member._id, "m2");
	}
	assert.equal(selectSharedEmailVoter(household, "11111111111").status, "not_matched");

	// 8. Voters list filtering, sorting, and summary
	const sampleVoters: VoterRollItem[] = [
		{
			_id: "v1",
			membershipId: "PNT-2",
			fullName: "Zara Gurung",
			email: "zara@example.com",
			phone: "91111111",
			membershipType: "General",
			osloVerificationStatus: "pending",
			hasVoted: false,
		},
		{
			_id: "v2",
			membershipId: "PNT-1",
			fullName: "Aarav Thapa",
			email: "aarav@example.com",
			phone: "92222222",
			membershipType: "Executive",
			osloVerificationStatus: "verified",
			hasVoted: true,
		},
		{
			_id: "v3",
			membershipId: "PNT-3",
			fullName: "Bina Rai",
			email: "bina@example.com",
			phone: "93333333",
			membershipType: "Active",
			osloVerificationStatus: "verified",
			hasVoted: false,
		},
	];

	assert.deepEqual(
		filterAndSortVoters(sampleVoters, {
			voterTypes: [],
			participation: "all",
			brregVerifiedOnly: false,
			sortBy: "name",
		}),
		[]
	);
	const verifiedNotVoted = filterAndSortVoters(sampleVoters, {
		voterTypes: ["Active", "Executive", "General"],
		participation: "not_voted",
		brregVerifiedOnly: true,
		sortBy: "name",
	});
	assert.deepEqual(
		verifiedNotVoted.map((v) => v.membershipId),
		["PNT-3"]
	);
	const sortedByType = filterAndSortVoters(sampleVoters, {
		voterTypes: ["General", "Active", "Executive"],
		participation: "all",
		brregVerifiedOnly: false,
		sortBy: "type",
	});
	assert.deepEqual(
		sortedByType.map((v) => v.membershipType),
		["Executive", "Active", "General"]
	);
	const voterSummary = summarizeVoterRoll(sampleVoters);
	assert.equal(voterSummary.total, 3);
	assert.equal(voterSummary.votedCount, 1);
	assert.equal(voterSummary.notVotedCount, 2);
	assert.equal(voterSummary.byType.Executive, 1);
}
