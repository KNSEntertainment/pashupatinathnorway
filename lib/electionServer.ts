import Membership from "@/models/Membership.Model";
import Vote from "@/models/Vote.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import {
	ADULT_VOTER_TYPES,
	computeElectionResults,
	getEffectiveElectionStatus,
	isMemberEligibleToVote,
	type ElectionCandidateDoc,
	type ElectionPositionInput,
	type ElectionStatus,
} from "@/lib/election";

export interface PlainMemberDoc {
	_id: unknown;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	membershipId: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus?: string;
}

export interface PlainVoteDoc {
	selections?: Array<{ positionId: string; candidateId: unknown }>;
}

export interface PlainElectionDoc {
	_id: unknown;
	title: string;
	tenureLabel: string;
	description?: string;
	status: ElectionStatus;
	nominationStart?: Date | null;
	nominationEnd?: Date | null;
	votingStart?: Date | null;
	votingEnd?: Date | null;
	eligibleVoterTypes?: string[];
	requireBrregVerified?: boolean;
	allowSelfNomination?: boolean;
	allowMultiplePositionsPerCandidate?: boolean;
	positions: ElectionPositionInput[];
	candidates: ElectionCandidateDoc[];
	tieBreakWinners?: Map<string, string[]> | Record<string, string[]>;
	resultsPublishedAt?: Date | null;
	boardTransitionedAt?: Date | null;
	boardTransitionedBy?: string | null;
	lastNotificationSentAt?: Date | null;
	lastNotificationPhase?: string | null;
	createdBy: string;
	createdAt?: Date;
	updatedAt?: Date;
}

export async function resolveSessionMember(session: {
	user?: { id?: string; email?: string | null; isMember?: boolean } | null;
} | null): Promise<PlainMemberDoc | null> {
	if (!session?.user?.email || !session.user.isMember) return null;

	if (session.user.id) {
		const byId = await Membership.findById(session.user.id).lean<PlainMemberDoc | null>();
		if (byId && byId.membershipStatus === "approved" && byId.membershipType !== "Children") {
			return byId;
		}
		return null;
	}

	const matches = await Membership.find({
		email: { $regex: new RegExp(`^${String(session.user.email).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
		membershipType: { $ne: "Children" },
		membershipStatus: "approved",
	}).lean<PlainMemberDoc[]>();

	return matches.length === 1 ? matches[0] : null;
}

export function buildEligibleVoterFilter(election: {
	eligibleVoterTypes?: string[];
	requireBrregVerified?: boolean;
}) {
	const types =
		Array.isArray(election.eligibleVoterTypes) && election.eligibleVoterTypes.length > 0
			? election.eligibleVoterTypes
			: [...ADULT_VOTER_TYPES];

	const filter: Record<string, unknown> = {
		membershipStatus: "approved",
		membershipType: { $in: types },
	};

	if (election.requireBrregVerified) {
		filter.osloVerificationStatus = "verified";
	}

	return filter;
}

export function normalizeTieBreakMap(
	raw?: Map<string, string[]> | Record<string, string[]>
): Record<string, string[]> {
	if (!raw) return {};
	if (raw instanceof Map) {
		return Object.fromEntries(raw.entries());
	}
	return raw;
}

export async function buildAdminElectionSummary(election: PlainElectionDoc) {
	const effectiveStatus = getEffectiveElectionStatus(election);
	const canViewTally =
		effectiveStatus === "closed" ||
		effectiveStatus === "results_published" ||
		effectiveStatus === "archived";

	const [totalBallotsCast, eligibleVoterCount, votes] = await Promise.all([
		VoterParticipation.countDocuments({ electionId: election._id }),
		Membership.countDocuments(buildEligibleVoterFilter(election)),
		canViewTally
			? Vote.find({ electionId: election._id }).select("selections").lean<PlainVoteDoc[]>()
			: Promise.resolve([] as PlainVoteDoc[]),
	]);

	const results = canViewTally
		? computeElectionResults(
				election.positions || [],
				election.candidates || [],
				votes,
				normalizeTieBreakMap(election.tieBreakWinners)
			)
		: [];

	return {
		...election,
		_id: String(election._id),
		effectiveStatus,
		tallySealed: !canViewTally,
		totalBallotsCast,
		eligibleVoterCount,
		turnoutPercent:
			eligibleVoterCount > 0 ? Math.round((totalBallotsCast / eligibleVoterCount) * 1000) / 10 : 0,
		results,
	};
}

export async function buildPublicElectionView(
	election: PlainElectionDoc,
	member: { _id: unknown; membershipStatus?: string; membershipType?: string; osloVerificationStatus?: string } | null
) {
	const effectiveStatus = getEffectiveElectionStatus(election);
	const [totalBallotsCast, eligibleVoterCount, participation, votes] = await Promise.all([
		VoterParticipation.countDocuments({ electionId: election._id }),
		Membership.countDocuments(buildEligibleVoterFilter(election)),
		member
			? VoterParticipation.findOne({ electionId: election._id, memberId: member._id })
					.select("votedAt verificationMethod")
					.lean<{ votedAt?: Date; verificationMethod?: string } | null>()
			: null,
		effectiveStatus === "results_published"
			? Vote.find({ electionId: election._id }).select("selections").lean<PlainVoteDoc[]>()
			: Promise.resolve([] as PlainVoteDoc[]),
	]);

	const approvedCandidates = (election.candidates || [])
		.filter((c) => c.status === "approved")
		.map((c) => ({
			_id: String(c._id),
			memberName: c.memberName,
			membershipId: c.membershipId,
			membershipType: c.membershipType,
			positionId: c.positionId,
			manifesto: c.manifesto || "",
			photoUrl: c.photoUrl || "",
		}));

	const myNominations = member
		? (election.candidates || [])
				.filter((c) => String(c.membershipRef) === String(member._id))
				.map((c) => ({
					_id: String(c._id),
					positionId: c.positionId,
					status: c.status,
					manifesto: c.manifesto || "",
					reviewNote: c.reviewNote || "",
				}))
		: [];

	const eligibility = member
		? isMemberEligibleToVote(member, election)
		: { eligible: false, reason: "Sign in or verify with your member email to vote." };

	const results =
		effectiveStatus === "results_published"
			? computeElectionResults(
					election.positions || [],
					election.candidates || [],
					votes,
					normalizeTieBreakMap(election.tieBreakWinners)
				)
			: null;

	return {
		_id: String(election._id),
		title: election.title,
		tenureLabel: election.tenureLabel,
		description: election.description || "",
		status: election.status,
		effectiveStatus,
		nominationStart: election.nominationStart,
		nominationEnd: election.nominationEnd,
		votingStart: election.votingStart,
		votingEnd: election.votingEnd,
		eligibleVoterTypes: election.eligibleVoterTypes || [...ADULT_VOTER_TYPES],
		requireBrregVerified: Boolean(election.requireBrregVerified),
		allowSelfNomination: Boolean(election.allowSelfNomination),
		positions: [...(election.positions || [])].sort((a, b) => a.displayOrder - b.displayOrder),
		candidates: approvedCandidates,
		totalBallotsCast,
		eligibleVoterCount,
		turnoutPercent:
			eligibleVoterCount > 0 ? Math.round((totalBallotsCast / eligibleVoterCount) * 1000) / 10 : 0,
		hasVoted: Boolean(participation),
		votedAt: participation?.votedAt || null,
		myNominations,
		eligibility,
		results,
		resultsPublishedAt: election.resultsPublishedAt || null,
		boardTransitionedAt: election.boardTransitionedAt || null,
	};
}
