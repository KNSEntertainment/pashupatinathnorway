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
	slugifyPositionId,
	type ElectionPositionInput,
} from "@/lib/election";
import {
	buildAdminElectionSummary,
	buildPublicElectionView,
	resolveSessionMember,
	type PlainElectionDoc,
} from "@/lib/electionServer";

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
		const isAdmin = canAccessMemberships(session?.user?.role);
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

		const body = await request.json();

		if (body.title !== undefined) election.title = String(body.title).trim();
		if (body.tenureLabel !== undefined) election.tenureLabel = String(body.tenureLabel).trim();
		if (body.description !== undefined) election.description = String(body.description).trim();

		if (body.status !== undefined) {
			if (!(ELECTION_STATUSES as readonly string[]).includes(body.status)) {
				return NextResponse.json({ error: "Invalid election status" }, { status: 400 });
			}
			election.status = body.status;
			if (body.status === "results_published" && !election.resultsPublishedAt) {
				election.resultsPublishedAt = new Date();
			}
		}

		if (body.nominationStart !== undefined) {
			election.nominationStart = body.nominationStart ? new Date(body.nominationStart) : null;
		}
		if (body.nominationEnd !== undefined) {
			election.nominationEnd = body.nominationEnd ? new Date(body.nominationEnd) : null;
		}
		if (body.votingStart !== undefined) {
			election.votingStart = body.votingStart ? new Date(body.votingStart) : null;
		}
		if (body.votingEnd !== undefined) {
			election.votingEnd = body.votingEnd ? new Date(body.votingEnd) : null;
		}
		if (body.requireBrregVerified !== undefined) {
			election.requireBrregVerified = Boolean(body.requireBrregVerified);
		}
		if (body.allowSelfNomination !== undefined) {
			election.allowSelfNomination = Boolean(body.allowSelfNomination);
		}
		if (body.allowMultiplePositionsPerCandidate !== undefined) {
			election.allowMultiplePositionsPerCandidate = Boolean(body.allowMultiplePositionsPerCandidate);
		}
		if (Array.isArray(body.eligibleVoterTypes)) {
			const filtered = body.eligibleVoterTypes.filter((t: string) =>
				(ADULT_VOTER_TYPES as readonly string[]).includes(t)
			);
			if (filtered.length > 0) {
				election.eligibleVoterTypes = filtered;
			}
		}

		if (Array.isArray(body.positions)) {
			const usedIds = new Set<string>();
			const normalizedPositions: ElectionPositionInput[] = body.positions.map(
				(pos: Record<string, unknown>, index: number) => {
					const posTitle = String(pos.title || "").trim() || `Position ${index + 1}`;
					let positionId = String(pos.positionId || slugifyPositionId(posTitle));
					while (usedIds.has(positionId)) {
						positionId = `${positionId}-${index + 1}`;
					}
					usedIds.add(positionId);
					return {
						positionId,
						title: posTitle,
						targetMembershipType: pos.targetMembershipType === "Advisor" ? "Advisor" : "Executive",
						seats: Math.max(1, Number(pos.seats) || 1),
						displayOrder: Number.isFinite(Number(pos.displayOrder)) ? Number(pos.displayOrder) : index + 1,
						description: String(pos.description || "").trim(),
					};
				}
			);
			election.positions = normalizedPositions;
		}

		if (body.tieBreakWinners && typeof body.tieBreakWinners === "object") {
			for (const [positionId, winnerIds] of Object.entries(body.tieBreakWinners)) {
				if (Array.isArray(winnerIds)) {
					election.tieBreakWinners.set(positionId, winnerIds.map(String));
				}
			}
		}

		await election.save();
		const summary = await buildAdminElectionSummary(election.toObject());
		return NextResponse.json({ success: true, election: summary });
	} catch (error) {
		console.error("Error updating election:", error);
		return NextResponse.json({ error: "Failed to update election" }, { status: 500 });
	}
}

export async function DELETE(
	_request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();
		const voteCount = await Vote.countDocuments({ electionId: id });
		if (voteCount > 0) {
			return NextResponse.json(
				{ error: "Cannot delete an election after ballots have been cast. Archive it instead." },
				{ status: 400 }
			);
		}

		await VoterParticipation.deleteMany({ electionId: id });
		const deleted = await Election.findByIdAndDelete(id);
		if (!deleted) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		return NextResponse.json({ success: true });
	} catch (error) {
		console.error("Error deleting election:", error);
		return NextResponse.json({ error: "Failed to delete election" }, { status: 500 });
	}
}
