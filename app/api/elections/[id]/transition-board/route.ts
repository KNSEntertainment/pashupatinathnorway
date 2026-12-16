import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import Vote from "@/models/Vote.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { computeElectionResults, getEffectiveElectionStatus } from "@/lib/election";
import { normalizeTieBreakMap, type PlainElectionDoc, type PlainVoteDoc } from "@/lib/electionServer";
import { archiveBoardMembers } from "@/lib/managementHistory";

export async function POST(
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

		if (election.boardTransitionedAt) {
			return NextResponse.json(
				{ error: "This election's winners have already been transitioned to the board." },
				{ status: 400 }
			);
		}

		const body = await request.json();
		const termEnd = body.termEnd ? new Date(body.termEnd) : new Date();
		const newTermStart = body.newTermStart ? new Date(body.newTermStart) : new Date();
		const fallbackOldTermStart = body.fallbackOldTermStart
			? new Date(body.fallbackOldTermStart)
			: null;
		const archiveCurrent = body.archiveCurrent !== false;

		const plainElection = election.toObject() as PlainElectionDoc;
		const effectiveStatus = getEffectiveElectionStatus(plainElection);
		if (effectiveStatus !== "closed" && effectiveStatus !== "results_published") {
			return NextResponse.json(
				{ error: "Close voting before transitioning the board." },
				{ status: 400 }
			);
		}

		const votes = await Vote.find({ electionId: election._id }).select("selections").lean<PlainVoteDoc[]>();
		const results = computeElectionResults(
			plainElection.positions || [],
			plainElection.candidates || [],
			votes,
			normalizeTieBreakMap(plainElection.tieBreakWinners)
		);

		const unresolvedTie = results.find((pos) => pos.hasTieAtCutoff);
		if (unresolvedTie) {
			return NextResponse.json(
				{
					error: `Resolve the tie for "${unresolvedTie.title}" before transitioning the board.`,
				},
				{ status: 400 }
			);
		}

		const totalWinners = results.reduce((sum, pos) => sum + pos.winners.length, 0);
		if (totalWinners === 0) {
			return NextResponse.json(
				{ error: "No winning candidates found in this election." },
				{ status: 400 }
			);
		}

		let archivedCount = 0;
		if (archiveCurrent) {
			const currentBoard = await Membership.find({
				membershipType: { $in: ["Executive", "Advisor"] },
			});
			if (currentBoard.length > 0) {
				const missingStart = currentBoard.find(
					(m) => !m.boardTermStart && !fallbackOldTermStart
				);
				if (missingStart) {
					return NextResponse.json(
						{
							error: `${missingStart.firstName} ${missingStart.lastName} has no recorded term start date. Provide a fallback old term start date.`,
						},
						{ status: 400 }
					);
				}
				const createdHistory = await archiveBoardMembers(
					currentBoard,
					termEnd,
					fallbackOldTermStart,
					false
				);
				archivedCount = createdHistory.length;
			}
		}

		// Promote winners into Membership as Executive / Advisor with their elected positions
		let promotedCount = 0;
		const promotedMembers = new Set<string>();
		let orderCounter = 1;

		for (const posResult of results) {
			for (const winner of posResult.winners) {
				if (promotedMembers.has(winner.membershipRef)) continue;
				promotedMembers.add(winner.membershipRef);

				const updated = await Membership.findByIdAndUpdate(
					winner.membershipRef,
					{
						$set: {
							membershipType: posResult.targetMembershipType,
							position: posResult.title,
							boardTermStart: newTermStart,
							displayOrder: orderCounter++,
						},
					},
					{ new: true }
				);
				if (updated) promotedCount++;
			}
		}

		election.status = "results_published";
		if (!election.resultsPublishedAt) {
			election.resultsPublishedAt = new Date();
		}
		election.boardTransitionedAt = new Date();
		election.boardTransitionedBy = auth.session?.user?.email || "admin";
		await election.save();

		return NextResponse.json({
			success: true,
			archivedCount,
			promotedCount,
		});
	} catch (error) {
		console.error("Error transitioning board:", error);
		return NextResponse.json({ error: "Failed to transition board" }, { status: 500 });
	}
}
