import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Vote from "@/models/Vote.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { canAccessMemberships } from "@/lib/roles";
import {
	ADULT_VOTER_TYPES,
	ELECTION_STATUSES,
	getEffectiveElectionStatus,
	isElectionBallotStructureLocked,
	MAX_ELECTION_DESCRIPTION_LENGTH,
	MAX_ELECTION_TENURE_LENGTH,
	MAX_ELECTION_TITLE_LENGTH,
	MAX_POSITIONS_PER_ELECTION,
	MAX_SEATS_PER_POSITION,
	parseOptionalElectionDate,
	slugifyPositionId,
	validateElectionSchedule,
	validateElectionStatusTransition,
	validateTieBreakWinnersInput,
	type ElectionPositionInput,
	type ElectionStatus,
} from "@/lib/election";
import {
	buildAdminElectionSummary,
	buildPublicElectionView,
	resolveSessionMember,
	type PlainElectionDoc,
	type PlainVoteDoc,
} from "@/lib/electionServer";
import { recordElectionAuditLog } from "@/lib/electionAudit";
import { verifySameOriginMutation } from "@/lib/requestSecurity";

export async function GET(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();
		const election = await Election.findById(id).lean<PlainElectionDoc | null>();
		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		const { searchParams } = new URL(request.url);
		if (searchParams.get("scope") === "admin") {
			const auth = await requireMembershipAdmin();
			if (auth.response) return auth.response;
			const summary = await buildAdminElectionSummary(election);
			return NextResponse.json({ election: summary });
		}

		const session = await getServerSession(authOptions);
		const isAdmin = canAccessMemberships(session?.user?.role)
			? !(await requireMembershipAdmin()).response
			: false;
		if (!isAdmin && (election.status === "draft" || election.status === "archived")) {
			return NextResponse.json({ error: "Election is not publicly available" }, { status: 404 });
		}

		const member = await resolveSessionMember(session);
		const view = await buildPublicElectionView(election, member);
		return NextResponse.json({ election: view });
	} catch (error) {
		console.error("Error loading election:", error);
		return NextResponse.json({ error: "Failed to load election" }, { status: 500 });
	}
}

export async function PATCH(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const originError = verifySameOriginMutation(request);
		if (originError) return originError;

		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();
		const election = await Election.findById(id);
		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		const plainElection = election.toObject() as PlainElectionDoc;
		const currentEffectiveStatus = getEffectiveElectionStatus(plainElection);
		const totalBallotsCast = await VoterParticipation.countDocuments({ electionId: election._id });
		const structureLocked = isElectionBallotStructureLocked(currentEffectiveStatus, totalBallotsCast);

		const body = await request.json();
		const changedFields: string[] = [];

		if (body.title !== undefined) {
			const nextTitle = String(body.title).trim();
			if (!nextTitle || nextTitle.length > MAX_ELECTION_TITLE_LENGTH) {
				return NextResponse.json(
					{ error: `Election title must be 1–${MAX_ELECTION_TITLE_LENGTH} characters.` },
					{ status: 400 }
				);
			}
			election.title = nextTitle;
			changedFields.push("title");
		}
		if (body.tenureLabel !== undefined) {
			const nextTenure = String(body.tenureLabel).trim();
			if (!nextTenure || nextTenure.length > MAX_ELECTION_TENURE_LENGTH) {
				return NextResponse.json(
					{ error: `Tenure label must be 1–${MAX_ELECTION_TENURE_LENGTH} characters.` },
					{ status: 400 }
				);
			}
			election.tenureLabel = nextTenure;
			changedFields.push("tenureLabel");
		}
		if (body.description !== undefined) {
			const nextDesc = String(body.description).trim();
			if (nextDesc.length > MAX_ELECTION_DESCRIPTION_LENGTH) {
				return NextResponse.json(
					{ error: `Description cannot exceed ${MAX_ELECTION_DESCRIPTION_LENGTH} characters.` },
					{ status: 400 }
				);
			}
			election.description = nextDesc;
			changedFields.push("description");
		}

		if (body.status !== undefined) {
			const nextStatus = String(body.status) as ElectionStatus;
			if (!(ELECTION_STATUSES as readonly string[]).includes(nextStatus)) {
				return NextResponse.json({ error: "Invalid election status" }, { status: 400 });
			}
			const transitionCheck = validateElectionStatusTransition({
				currentEffectiveStatus,
				nextStatus,
				totalBallotsCast,
			});
			if (!transitionCheck.ok) {
				return NextResponse.json({ error: transitionCheck.error }, { status: 409 });
			}
			election.status = nextStatus;
			if (nextStatus === "results_published" && !election.resultsPublishedAt) {
				election.resultsPublishedAt = new Date();
			}
			changedFields.push(`status:${nextStatus}`);
		}

		const hasScheduleMutation =
			body.nominationStart !== undefined ||
			body.nominationEnd !== undefined ||
			body.votingStart !== undefined ||
			body.votingEnd !== undefined;

		if (hasScheduleMutation) {
			if (
				currentEffectiveStatus === "closed" ||
				currentEffectiveStatus === "results_published" ||
				currentEffectiveStatus === "archived"
			) {
				return NextResponse.json(
					{ error: "Cannot alter election schedule after voting has closed." },
					{ status: 409 }
				);
			}

			let nextNomStart = election.nominationStart;
			let nextNomEnd = election.nominationEnd;
			let nextVoteStart = election.votingStart;
			let nextVoteEnd = election.votingEnd;

			if (body.nominationStart !== undefined) {
				const r = parseOptionalElectionDate(body.nominationStart, "nomination start");
				if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
				nextNomStart = r.date;
			}
			if (body.nominationEnd !== undefined) {
				const r = parseOptionalElectionDate(body.nominationEnd, "nomination end");
				if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
				nextNomEnd = r.date;
			}
			if (body.votingStart !== undefined) {
				const r = parseOptionalElectionDate(body.votingStart, "voting start");
				if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
				nextVoteStart = r.date;
			}
			if (body.votingEnd !== undefined) {
				const r = parseOptionalElectionDate(body.votingEnd, "voting end");
				if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
				nextVoteEnd = r.date;
			}

			const scheduleCheck = validateElectionSchedule({
				nominationStart: nextNomStart,
				nominationEnd: nextNomEnd,
				votingStart: nextVoteStart,
				votingEnd: nextVoteEnd,
			});
			if (!scheduleCheck.ok) {
				return NextResponse.json({ error: scheduleCheck.error }, { status: 400 });
			}

			election.nominationStart = nextNomStart;
			election.nominationEnd = nextNomEnd;
			election.votingStart = nextVoteStart;
			election.votingEnd = nextVoteEnd;
			changedFields.push("schedule");
		}

		const structuralFieldsProvided =
			body.requireBrregVerified !== undefined ||
			body.allowMultiplePositionsPerCandidate !== undefined ||
			Array.isArray(body.eligibleVoterTypes) ||
			Array.isArray(body.positions);

		if (structuralFieldsProvided && structureLocked) {
			return NextResponse.json(
				{
					error:
						"Voter eligibility, BRREG requirement, and board positions are locked once voting begins or ballots are cast.",
				},
				{ status: 409 }
			);
		}

		if (body.requireBrregVerified !== undefined) {
			election.requireBrregVerified = Boolean(body.requireBrregVerified);
			changedFields.push("requireBrregVerified");
		}
		if (body.allowSelfNomination !== undefined) {
			election.allowSelfNomination = Boolean(body.allowSelfNomination);
			changedFields.push("allowSelfNomination");
		}
		if (body.allowMultiplePositionsPerCandidate !== undefined) {
			election.allowMultiplePositionsPerCandidate = Boolean(body.allowMultiplePositionsPerCandidate);
			changedFields.push("allowMultiplePositionsPerCandidate");
		}
		if (Array.isArray(body.eligibleVoterTypes)) {
			const filtered = body.eligibleVoterTypes.filter((t: string) =>
				(ADULT_VOTER_TYPES as readonly string[]).includes(t)
			);
			if (filtered.length === 0) {
				return NextResponse.json(
					{ error: "At least one eligible adult voter type is required." },
					{ status: 400 }
				);
			}
			election.eligibleVoterTypes = filtered;
			changedFields.push("eligibleVoterTypes");
		}

		if (Array.isArray(body.positions)) {
			if (body.positions.length === 0 || body.positions.length > MAX_POSITIONS_PER_ELECTION) {
				return NextResponse.json(
					{ error: `Positions count must be between 1 and ${MAX_POSITIONS_PER_ELECTION}.` },
					{ status: 400 }
				);
			}
			const usedIds = new Set<string>();
			const normalizedPositions: ElectionPositionInput[] = body.positions.map(
				(pos: Record<string, unknown>, index: number) => {
					const posTitle = String(pos.title || "").trim().slice(0, 120) || `Position ${index + 1}`;
					let positionId = String(pos.positionId || slugifyPositionId(posTitle)).slice(0, 80);
					while (usedIds.has(positionId)) {
						positionId = `${positionId}-${index + 1}`;
					}
					usedIds.add(positionId);
					return {
						positionId,
						title: posTitle,
						targetMembershipType: pos.targetMembershipType === "Advisor" ? "Advisor" : "Executive",
						seats: Math.min(MAX_SEATS_PER_POSITION, Math.max(1, Number(pos.seats) || 1)),
						displayOrder: Number.isFinite(Number(pos.displayOrder)) ? Number(pos.displayOrder) : index + 1,
						description: String(pos.description || "").trim().slice(0, 500),
					};
				}
			);
			election.positions = normalizedPositions;
			changedFields.push("positions");
		}

		if (body.tieBreakWinners && typeof body.tieBreakWinners === "object") {
			const votes = await Vote.find({ electionId: election._id })
				.select("selections")
				.lean<PlainVoteDoc[]>();
			const tieCheck = validateTieBreakWinnersInput({
				effectiveStatus: currentEffectiveStatus,
				positions: plainElection.positions || [],
				candidates: plainElection.candidates || [],
				votes,
				rawTieBreaks: body.tieBreakWinners as Record<string, unknown>,
			});
			if (!tieCheck.ok) {
				return NextResponse.json({ error: tieCheck.error }, { status: 409 });
			}
			for (const [positionId, winnerIds] of Object.entries(tieCheck.sanitized)) {
				election.tieBreakWinners.set(positionId, winnerIds);
			}
			changedFields.push("tieBreakWinners");
		}

		await election.save();

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_updated",
			details: {
				electionId: String(election._id),
				electionTitle: election.title,
				phase: getEffectiveElectionStatus(election.toObject() as PlainElectionDoc),
				summary: `Updated election (${changedFields.join(", ") || "metadata"})`,
			},
		});

		const summary = await buildAdminElectionSummary(election.toObject());
		return NextResponse.json({ success: true, election: summary });
	} catch (error) {
		console.error("Error updating election:", error);
		return NextResponse.json({ error: "Failed to update election" }, { status: 500 });
	}
}

export async function DELETE(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const originError = verifySameOriginMutation(request, { requireJsonContentType: false });
		if (originError) return originError;

		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();
		const [voteCount, participationCount] = await Promise.all([
			Vote.countDocuments({ electionId: id }),
			VoterParticipation.countDocuments({ electionId: id }),
		]);
		if (voteCount > 0 || participationCount > 0) {
			return NextResponse.json(
				{ error: "Cannot delete an election after ballots have been cast. Archive it instead." },
				{ status: 400 }
			);
		}

		const deleted = await Election.findByIdAndDelete(id);
		if (!deleted) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_deleted",
			details: {
				electionId: String(deleted._id),
				electionTitle: deleted.title,
				phase: deleted.status,
				summary: `Deleted election "${deleted.title}" (${deleted.tenureLabel})`,
			},
		});

		return NextResponse.json({ success: true });
	} catch (error) {
		console.error("Error deleting election:", error);
		return NextResponse.json({ error: "Failed to delete election" }, { status: 500 });
	}
}
