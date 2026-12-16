import crypto from "crypto";
import { normalizePersonalNumber } from "./membership/age";

export const ELECTION_STATUSES = [
	"draft",
	"nomination",
	"voting",
	"closed",
	"results_published",
	"archived",
] as const;
export type ElectionStatus = (typeof ELECTION_STATUSES)[number];

export const ADULT_VOTER_TYPES = ["General", "Active", "Executive", "Advisor"] as const;
export type AdultVoterType = (typeof ADULT_VOTER_TYPES)[number];

export interface ElectionPositionInput {
	positionId: string;
	title: string;
	targetMembershipType: "Executive" | "Advisor";
	seats: number;
	displayOrder: number;
	description?: string;
}

export interface ElectionCandidateDoc {
	_id: unknown;
	membershipRef: unknown;
	memberName: string;
	membershipId: string;
	membershipType: string;
	positionId: string;
	manifesto?: string;
	photoUrl?: string;
	source: "self_nomination" | "admin_added";
	status: "pending" | "approved" | "rejected" | "withdrawn";
	reviewNote?: string;
	reviewedBy?: string;
	reviewedAt?: Date | string;
	createdAt?: Date | string;
}

export interface ElectionScheduleLike {
	status: ElectionStatus;
	nominationStart?: Date | string | null;
	nominationEnd?: Date | string | null;
	votingStart?: Date | string | null;
	votingEnd?: Date | string | null;
}

export interface VoteSelection {
	positionId: string;
	candidateId: string;
}

export interface CandidateResult {
	candidateId: string;
	membershipRef: string;
	memberName: string;
	membershipId: string;
	membershipType: string;
	manifesto?: string;
	photoUrl?: string;
	votes: number;
	percentage: number;
	isWinner: boolean;
	isTiedAtCutoff: boolean;
}

export interface PositionResult {
	positionId: string;
	title: string;
	targetMembershipType: "Executive" | "Advisor";
	seats: number;
	displayOrder: number;
	totalVotes: number;
	hasTieAtCutoff: boolean;
	candidates: CandidateResult[];
	winners: CandidateResult[];
}

export const STANDARD_BOARD_POSITIONS: ReadonlyArray<ElectionPositionInput> = [
	{
		positionId: "chairperson",
		title: "Chairperson",
		targetMembershipType: "Executive",
		seats: 1,
		displayOrder: 1,
		description: "Leads the temple executive committee and represents the organization.",
	},
	{
		positionId: "vice-chairperson",
		title: "Vice Chairperson",
		targetMembershipType: "Executive",
		seats: 1,
		displayOrder: 2,
		description: "Assists the Chairperson and assumes leadership duties when required.",
	},
	{
		positionId: "general-secretary",
		title: "General Secretary",
		targetMembershipType: "Executive",
		seats: 1,
		displayOrder: 3,
		description: "Manages official records, meeting minutes, and member communications.",
	},
	{
		positionId: "treasurer",
		title: "Treasurer",
		targetMembershipType: "Executive",
		seats: 1,
		displayOrder: 4,
		description: "Oversees temple finances, budgets, donations, and annual accounting.",
	},
	{
		positionId: "executive-member",
		title: "Executive Member",
		targetMembershipType: "Executive",
		seats: 5,
		displayOrder: 5,
		description: "Serves on the executive board for temple operations and community programs.",
	},
	{
		positionId: "advisor",
		title: "Advisor",
		targetMembershipType: "Advisor",
		seats: 3,
		displayOrder: 6,
		description: "Provides strategic and spiritual guidance to the executive committee.",
	},
];

export function slugifyPositionId(title: string): string {
	const base = title
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return base || `position-${Date.now()}`;
}

function toTimestamp(value?: Date | string | null): number | null {
	if (!value) return null;
	const ms = new Date(value).getTime();
	return Number.isNaN(ms) ? null : ms;
}

/**
 * Resolves the effective election phase from explicit status plus optional schedule windows.
 * Terminal/admin-controlled phases ("closed", "results_published", "archived") always win.
 */
export function getEffectiveElectionStatus(
	election: ElectionScheduleLike,
	now: Date = new Date()
): ElectionStatus {
	const { status } = election;
	if (status === "closed" || status === "results_published" || status === "archived") {
		return status;
	}

	const nowMs = now.getTime();
	const nomStart = toTimestamp(election.nominationStart);
	const nomEnd = toTimestamp(election.nominationEnd);
	const voteStart = toTimestamp(election.votingStart);
	const voteEnd = toTimestamp(election.votingEnd);

	if (voteStart !== null || voteEnd !== null) {
		if (voteEnd !== null && nowMs > voteEnd) {
			return "closed";
		}
		if (voteStart !== null && nowMs >= voteStart) {
			return "voting";
		}
	}

	if (nomStart !== null || nomEnd !== null) {
		const inNomStart = nomStart === null || nowMs >= nomStart;
		const beforeNomEnd = nomEnd === null || nowMs <= nomEnd;
		if (inNomStart && beforeNomEnd && status !== "voting") {
			return "nomination";
		}
	}

	return status;
}

export interface MemberEligibilitySubject {
	membershipStatus?: string;
	membershipType?: string;
	osloVerificationStatus?: string;
}

export function isMemberEligibleToVote(
	member: MemberEligibilitySubject,
	election: {
		eligibleVoterTypes?: string[];
		requireBrregVerified?: boolean;
	}
): { eligible: boolean; reason?: string } {
	if (member.membershipStatus !== "approved") {
		return { eligible: false, reason: "Your membership is not currently approved." };
	}
	if (member.membershipType === "Children") {
		return { eligible: false, reason: "Children memberships are not eligible to vote." };
	}

	const allowedTypes =
		Array.isArray(election.eligibleVoterTypes) && election.eligibleVoterTypes.length > 0
			? election.eligibleVoterTypes
			: [...ADULT_VOTER_TYPES];

	if (!member.membershipType || !allowedTypes.includes(member.membershipType)) {
		return {
			eligible: false,
			reason: `Only ${allowedTypes.join(", ")} members are eligible to vote in this election.`,
		};
	}

	if (election.requireBrregVerified && member.osloVerificationStatus !== "verified") {
		return {
			eligible: false,
			reason: "BRREG-verified membership is required to vote in this election.",
		};
	}

	return { eligible: true };
}

export function validateBallotSelections(
	selections: VoteSelection[],
	positions: ElectionPositionInput[],
	candidates: ElectionCandidateDoc[]
): { valid: true; normalized: VoteSelection[] } | { valid: false; error: string } {
	if (!Array.isArray(selections) || selections.length === 0) {
		return { valid: false, error: "Please select at least one candidate before submitting your ballot." };
	}

	const positionMap = new Map(positions.map((p) => [p.positionId, p]));
	const approvedCandidateMap = new Map<string, ElectionCandidateDoc>();
	for (const candidate of candidates) {
		if (candidate.status === "approved") {
			approvedCandidateMap.set(String(candidate._id), candidate);
		}
	}

	const countsByPosition = new Map<string, number>();
	const seenPairs = new Set<string>();
	const normalized: VoteSelection[] = [];

	for (const sel of selections) {
		const positionId = String(sel?.positionId || "").trim();
		const candidateId = String(sel?.candidateId || "").trim();
		if (!positionId || !candidateId) {
			return { valid: false, error: "Invalid ballot selection." };
		}

		const position = positionMap.get(positionId);
		if (!position) {
			return { valid: false, error: `Unknown position in ballot: ${positionId}` };
		}

		const candidate = approvedCandidateMap.get(candidateId);
		if (!candidate || candidate.positionId !== positionId) {
			return {
				valid: false,
				error: `Selected candidate is not approved for ${position.title}.`,
			};
		}

		const pairKey = `${positionId}:${candidateId}`;
		if (seenPairs.has(pairKey)) {
			return {
				valid: false,
				error: `Duplicate selection for ${candidate.memberName} in ${position.title}.`,
			};
		}
		seenPairs.add(pairKey);

		const nextCount = (countsByPosition.get(positionId) || 0) + 1;
		if (nextCount > position.seats) {
			return {
				valid: false,
				error: `You can select at most ${position.seats} candidate${position.seats === 1 ? "" : "s"} for ${position.title}.`,
			};
		}
		countsByPosition.set(positionId, nextCount);
		normalized.push({ positionId, candidateId });
	}

	return { valid: true, normalized };
}

export function computeElectionResults(
	positions: ElectionPositionInput[],
	candidates: ElectionCandidateDoc[],
	votes: Array<{ selections?: Array<{ positionId: string; candidateId: unknown }> }>,
	tieBreakWinners: Record<string, string[]> = {}
): PositionResult[] {
	const countsByPosition = new Map<string, Map<string, number>>();
	const totalVotesByPosition = new Map<string, number>();

	for (const vote of votes) {
		for (const sel of vote.selections || []) {
			const posId = String(sel.positionId);
			const candId = String(sel.candidateId);
			if (!countsByPosition.has(posId)) {
				countsByPosition.set(posId, new Map());
			}
			const posCounts = countsByPosition.get(posId)!;
			posCounts.set(candId, (posCounts.get(candId) || 0) + 1);
			totalVotesByPosition.set(posId, (totalVotesByPosition.get(posId) || 0) + 1);
		}
	}

	const sortedPositions = [...positions].sort((a, b) => a.displayOrder - b.displayOrder);

	return sortedPositions.map((position) => {
		const posCandidates = candidates.filter(
			(c) => c.positionId === position.positionId && c.status === "approved"
		);
		const posCounts = countsByPosition.get(position.positionId) || new Map<string, number>();
		const totalVotes = totalVotesByPosition.get(position.positionId) || 0;
		const manualTieBreaks = new Set(tieBreakWinners[position.positionId] || []);

		const ranked = posCandidates
			.map((c) => {
				const cid = String(c._id);
				const count = posCounts.get(cid) || 0;
				return {
					candidateId: cid,
					membershipRef: String(c.membershipRef),
					memberName: c.memberName,
					membershipId: c.membershipId,
					membershipType: c.membershipType,
					manifesto: c.manifesto,
					photoUrl: c.photoUrl,
					votes: count,
					percentage: totalVotes > 0 ? Math.round((count / totalVotes) * 1000) / 10 : 0,
					isWinner: false,
					isTiedAtCutoff: false,
				};
			})
			.sort((a, b) => {
				if (b.votes !== a.votes) return b.votes - a.votes;
				const aTieWin = manualTieBreaks.has(a.candidateId) ? 1 : 0;
				const bTieWin = manualTieBreaks.has(b.candidateId) ? 1 : 0;
				if (bTieWin !== aTieWin) return bTieWin - aTieWin;
				return a.memberName.localeCompare(b.memberName);
			});

		let hasTieAtCutoff = false;
		if (ranked.length > 0 && position.seats > 0) {
			const withVotes = ranked.filter((r) => r.votes > 0);
			if (withVotes.length > position.seats) {
				const cutoffVotes = withVotes[position.seats - 1].votes;
				const nextVotes = withVotes[position.seats].votes;
				if (cutoffVotes === nextVotes) {
					const tiedAtCutoff = withVotes.filter((r) => r.votes === cutoffVotes);
					const resolvedInTied = tiedAtCutoff.filter((r) => manualTieBreaks.has(r.candidateId));
					const strictAboveCutoffCount = withVotes.filter((r) => r.votes > cutoffVotes).length;
					const remainingSeats = position.seats - strictAboveCutoffCount;

					if (resolvedInTied.length !== remainingSeats) {
						hasTieAtCutoff = true;
						for (const item of tiedAtCutoff) {
							item.isTiedAtCutoff = true;
						}
					}
				}
			}

			if (!hasTieAtCutoff) {
				let seatsRemaining = position.seats;
				for (const item of withVotes) {
					if (seatsRemaining <= 0) break;
					item.isWinner = true;
					seatsRemaining--;
				}
			} else {
				// Award clear winners strictly above the tied cutoff votes
				const cutoffVotes = withVotes[position.seats - 1].votes;
				for (const item of withVotes) {
					if (item.votes > cutoffVotes) {
						item.isWinner = true;
					}
				}
			}
		}

		return {
			positionId: position.positionId,
			title: position.title,
			targetMembershipType: position.targetMembershipType,
			seats: position.seats,
			displayOrder: position.displayOrder,
			totalVotes,
			hasTieAtCutoff,
			candidates: ranked,
			winners: ranked.filter((c) => c.isWinner),
		};
	});
}

function getElectionSecret(): string {
	return process.env.NEXTAUTH_SECRET || process.env.ELECTION_TOKEN_SECRET || "pashupati-election-secret";
}

export function generateSixDigitOtp(): string {
	return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtpCode(code: string): string {
	return crypto.createHash("sha256").update(code).digest("hex");
}

export function createReceiptCode(): string {
	return `VOTE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export interface SignedElectionTokenPayload {
	electionId: string;
	memberId: string;
	purpose: "vote" | "nominate";
	exp: number;
}

export function signElectionVerificationToken(
	payload: Omit<SignedElectionTokenPayload, "exp">,
	ttlMinutes: number = 30
): string {
	const fullPayload: SignedElectionTokenPayload = {
		...payload,
		exp: Date.now() + ttlMinutes * 60 * 1000,
	};
	const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
	const sig = crypto.createHmac("sha256", getElectionSecret()).update(encoded).digest("base64url");
	return `${encoded}.${sig}`;
}

export interface SharedEmailVoterCandidate {
	_id: unknown;
	personalNumber?: string;
}

export type SharedEmailVoterSelection<T extends SharedEmailVoterCandidate> =
	| { status: "none" }
	| { status: "requires_personal_number" }
	| { status: "not_matched" }
	| { status: "selected"; member: T };

/**
 * Resolves a voter when multiple approved adult members share an email address.
 * Requires the voter's private 11-digit personal number rather than a visible Membership ID.
 */
export function selectSharedEmailVoter<T extends SharedEmailVoterCandidate>(
	members: T[],
	rawPersonalNumber?: string
): SharedEmailVoterSelection<T> {
	if (members.length === 0) return { status: "none" };
	if (members.length === 1) return { status: "selected", member: members[0] };

	const normalizedInput = normalizePersonalNumber(String(rawPersonalNumber || ""));
	if (!/^\d{11}$/.test(normalizedInput)) {
		return { status: "requires_personal_number" };
	}

	const matched = members.filter(
		(m) => normalizePersonalNumber(String(m.personalNumber || "")) === normalizedInput
	);
	if (matched.length === 1) {
		return { status: "selected", member: matched[0] };
	}
	return { status: "not_matched" };
}

export function verifyElectionVerificationToken(token: string): SignedElectionTokenPayload | null {
	if (!token || typeof token !== "string" || !token.includes(".")) return null;
	const [encoded, sig] = token.split(".");
	if (!encoded || !sig) return null;

	const expectedSig = crypto
		.createHmac("sha256", getElectionSecret())
		.update(encoded)
		.digest("base64url");

	const sigBuf = Buffer.from(sig);
	const expectedBuf = Buffer.from(expectedSig);
	if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
		return null;
	}

	try {
		const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedElectionTokenPayload;
		if (!decoded.electionId || !decoded.memberId || !decoded.purpose || !decoded.exp) {
			return null;
		}
		if (Date.now() > decoded.exp) {
			return null;
		}
		return decoded;
	} catch {
		return null;
	}
}
