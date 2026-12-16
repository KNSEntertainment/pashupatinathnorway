import type { AdultVoterType } from "./election";

export interface VoterRollItem {
	_id: string;
	membershipId: string;
	fullName: string;
	email: string;
	phone: string;
	city?: string;
	membershipType: string;
	osloVerificationStatus: string;
	hasVoted: boolean;
	votedAt?: string | null;
	verificationMethod?: string | null;
}

export type VoterParticipationFilter = "all" | "voted" | "not_voted";
export type VoterSortMode = "name" | "membershipId" | "type";

export interface VoterListFilterOptions {
	voterTypes: string[];
	participation: VoterParticipationFilter;
	brregVerifiedOnly: boolean;
	sortBy: VoterSortMode;
}

const TYPE_SORT_ORDER: Record<string, number> = {
	Executive: 1,
	Advisor: 2,
	Active: 3,
	General: 4,
};

export function filterAndSortVoters(
	voters: VoterRollItem[],
	options: VoterListFilterOptions
): VoterRollItem[] {
	if (options.voterTypes.length === 0) return [];
	const allowedTypes = new Set(options.voterTypes);

	const filtered = voters.filter((voter) => {
		if (!allowedTypes.has(voter.membershipType)) return false;
		if (options.brregVerifiedOnly && voter.osloVerificationStatus !== "verified") return false;
		if (options.participation === "voted" && !voter.hasVoted) return false;
		if (options.participation === "not_voted" && voter.hasVoted) return false;
		return true;
	});

	return [...filtered].sort((a, b) => {
		if (options.sortBy === "membershipId") {
			return a.membershipId.localeCompare(b.membershipId);
		}
		if (options.sortBy === "type") {
			const orderDiff = (TYPE_SORT_ORDER[a.membershipType] ?? 99) - (TYPE_SORT_ORDER[b.membershipType] ?? 99);
			if (orderDiff !== 0) return orderDiff;
		}
		return a.fullName.localeCompare(b.fullName);
	});
}

export function summarizeVoterRoll(voters: VoterRollItem[]) {
	const byType: Record<AdultVoterType, number> = {
		General: 0,
		Active: 0,
		Executive: 0,
		Advisor: 0,
	};
	let votedCount = 0;
	let verifiedCount = 0;

	for (const voter of voters) {
		if (voter.membershipType in byType) {
			byType[voter.membershipType as AdultVoterType] += 1;
		}
		if (voter.hasVoted) votedCount += 1;
		if (voter.osloVerificationStatus === "verified") verifiedCount += 1;
	}

	return {
		total: voters.length,
		votedCount,
		notVotedCount: voters.length - votedCount,
		verifiedCount,
		byType,
	};
}
