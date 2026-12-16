import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import Vote from "@/models/Vote.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import {
	createReceiptCode,
	getEffectiveElectionStatus,
	isMemberEligibleToVote,
	validateBallotSelections,
	verifyElectionVerificationToken,
} from "@/lib/election";
import { resolveSessionMember, type PlainElectionDoc, type PlainMemberDoc } from "@/lib/electionServer";

export async function POST(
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

		const effectiveStatus = getEffectiveElectionStatus(election);
		if (effectiveStatus !== "voting") {
			return NextResponse.json(
				{ error: "Voting is not currently open for this election." },
				{ status: 400 }
			);
		}

		const body = await request.json();
		let voterMember: PlainMemberDoc | null = null;
		let verificationMethod: "session" | "email_otp" = "session";

		if (body.verificationToken) {
			const verified = verifyElectionVerificationToken(String(body.verificationToken));
			if (!verified || verified.electionId !== id || verified.purpose !== "vote") {
				return NextResponse.json(
					{ error: "Verification token is invalid or expired. Please verify your email again." },
					{ status: 401 }
				);
			}
			voterMember = await Membership.findById(verified.memberId).lean<PlainMemberDoc | null>();
			verificationMethod = "email_otp";
		} else {
			const session = await getServerSession(authOptions);
			voterMember = await resolveSessionMember(session);
			verificationMethod = "session";
		}

		if (!voterMember) {
			return NextResponse.json(
				{ error: "Authentication or email verification is required to vote." },
				{ status: 401 }
			);
		}

		const eligibility = isMemberEligibleToVote(voterMember, election);
		if (!eligibility.eligible) {
			return NextResponse.json({ error: eligibility.reason }, { status: 403 });
		}

		const validation = validateBallotSelections(
			body.selections,
			election.positions || [],
			election.candidates || []
		);
		if (!validation.valid) {
			return NextResponse.json({ error: validation.error }, { status: 400 });
		}

		// Step 1: Ensure unique index is built, then claim the member's single participation slot atomically
		await VoterParticipation.init();
		let participationDoc;
		try {
			participationDoc = await VoterParticipation.create({
				electionId: election._id,
				memberId: voterMember._id,
				verificationMethod,
				votedAt: new Date(),
			});
		} catch (err: unknown) {
			const mongoErr = err as { code?: number } | null;
			if (mongoErr?.code === 11000) {
				return NextResponse.json(
					{ error: "You have already cast your ballot in this election." },
					{ status: 409 }
				);
			}
			throw err;
		}

		// Step 2: Store anonymous Vote document with NO link to voterMember
		const receiptCode = createReceiptCode();
		try {
			await Vote.create({
				electionId: election._id,
				receiptCode,
				selections: validation.normalized.map((s) => ({
					positionId: s.positionId,
					candidateId: new mongoose.Types.ObjectId(s.candidateId),
				})),
				castAt: new Date(),
			});
		} catch (voteErr) {
			// Roll back participation claim if anonymous ballot insert fails
			await VoterParticipation.deleteOne({ _id: participationDoc._id }).catch(() => {});
			throw voteErr;
		}

		return NextResponse.json({
			success: true,
			receiptCode,
			message: "Your secret ballot has been recorded.",
		});
	} catch (error) {
		console.error("Error casting ballot:", error);
		return NextResponse.json({ error: "Failed to record your vote" }, { status: 500 });
	}
}
