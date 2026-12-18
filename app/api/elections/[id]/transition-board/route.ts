import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import Vote from "@/models/Vote.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import {
	computeElectionResults,
	getEffectiveElectionStatus,
	parseOptionalElectionDate,
} from "@/lib/election";
import { normalizeTieBreakMap, type PlainElectionDoc, type PlainVoteDoc } from "@/lib/electionServer";
import { recordElectionAuditLog } from "@/lib/electionAudit";
import { verifySameOriginMutation } from "@/lib/requestSecurity";
import { archiveBoardMembers } from "@/lib/managementHistory";

export async function POST(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	let claimedTransitionId: string | null = null;
	let completedTransition = false;

	try {
		const originError = verifySameOriginMutation(request);
		if (originError) return originError;

		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		const body = await request.json();
		const termEndRes = parseOptionalElectionDate(body.termEnd ?? new Date(), "outgoing board term end");
		if (!termEndRes.ok || !termEndRes.date) {
			return NextResponse.json(
				{ error: termEndRes.ok ? "Outgoing board term end date is required." : termEndRes.error },
				{ status: 400 }
			);
		}
		const newStartRes = parseOptionalElectionDate(body.newTermStart ?? new Date(), "new board term start");
		if (!newStartRes.ok || !newStartRes.date) {
			return NextResponse.json(
				{ error: newStartRes.ok ? "New board term start date is required." : newStartRes.error },
				{ status: 400 }
			);
		}
		const fallbackStartRes = parseOptionalElectionDate(
			body.fallbackOldTermStart,
			"fallback old term start"
		);
		if (!fallbackStartRes.ok) {
			return NextResponse.json({ error: fallbackStartRes.error }, { status: 400 });
		}

		const termEnd = termEndRes.date;
		const newTermStart = newStartRes.date;
		const fallbackOldTermStart = fallbackStartRes.date;
		const archiveCurrent = body.archiveCurrent !== false;

		await connectDB();

		// Atomically claim the transition lock to prevent concurrent double-archiving
		const election = await Election.findOneAndUpdate(
			{ _id: id, boardTransitionedAt: null },
			{
				$set: {
					boardTransitionedAt: new Date(),
					boardTransitionedBy: auth.session?.user?.email || "admin",
				},
			},
			{ new: true }
		);

		if (!election) {
			const existing = await Election.findById(id).select("boardTransitionedAt").lean();
			if (!existing) {
				return NextResponse.json({ error: "Election not found" }, { status: 404 });
			}
			return NextResponse.json(
				{ error: "This election's winners have already been transitioned to the board." },
				{ status: 409 }
			);
		}
		claimedTransitionId = String(election._id);

		const plainElection = election.toObject() as PlainElectionDoc;
		const effectiveStatus = getEffectiveElectionStatus(plainElection);
		if (effectiveStatus !== "closed" && effectiveStatus !== "results_published") {
			return NextResponse.json(
				{ error: "Close voting before transitioning the board." },
				{ status: 400 }
			);
		}

		const votes = await Vote.find({ electionId: election._id })
			.select("selections")
			.lean<PlainVoteDoc[]>();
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

		let currentBoard: Array<{
			_id: unknown;
			firstName: string;
			middleName?: string;
			lastName: string;
			position?: string;
			membershipType: string;
			boardTermStart?: Date;
			displayOrder?: number;
		}> = [];
		if (archiveCurrent) {
			currentBoard = await Membership.find({
				membershipType: { $in: ["Executive", "Advisor"] },
				membershipStatus: "approved",
			}).lean<typeof currentBoard>();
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
			}
		}

		let archivedCount = 0;
		if (archiveCurrent && currentBoard.length > 0) {
			const createdHistory = await archiveBoardMembers(
				currentBoard,
				termEnd,
				fallbackOldTermStart,
				false
			);
			archivedCount = createdHistory.length;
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
		await election.save();
		completedTransition = true;

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_board_transitioned",
			details: {
				electionId: String(election._id),
				electionTitle: election.title,
				phase: "results_published",
				archivedCount,
				promotedCount,
				summary: `Archived ${archivedCount} outgoing board member(s) and promoted ${promotedCount} elected winner(s)`,
			},
		});

		return NextResponse.json({
			success: true,
			archivedCount,
			promotedCount,
		});
	} catch (error) {
		console.error("Error transitioning board:", error);
		return NextResponse.json({ error: "Failed to transition board" }, { status: 500 });
	} finally {
		// Release the atomic lock if validation aborted before mutating Membership/History
		if (claimedTransitionId && !completedTransition) {
			await Election.updateOne(
				{ _id: claimedTransitionId },
				{ $set: { boardTransitionedAt: null, boardTransitionedBy: null } }
			).catch(() => {});
		}
	}
}
