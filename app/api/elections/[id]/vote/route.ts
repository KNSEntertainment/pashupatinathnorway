import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import Vote from "@/models/Vote.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import ConsumedElectionToken from "@/models/ConsumedElectionToken.Model";
import {
	createReceiptCode,
	getEffectiveElectionStatus,
	isMemberEligibleToVote,
	validateBallotSelections,
	verifyElectionVerificationToken,
	type SignedElectionTokenPayload,
	type VoteSelection,
} from "@/lib/election";
import { checkAndConsumeRateLimit, consumeVerificationTokenOnce } from "@/lib/electionRateLimit";
import { resolveSessionMember, type PlainElectionDoc, type PlainMemberDoc } from "@/lib/electionServer";
import { getClientIp, verifySameOriginMutation } from "@/lib/requestSecurity";

class VoteConflictError extends Error {
	status: number;
	constructor(message: string, status: number) {
		super(message);
		this.status = status;
	}
}

function startOfUtcDay(date: Date = new Date()): Date {
	return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function isUnsupportedTransactionError(err: unknown): boolean {
	const msg = err instanceof Error ? err.message : String(err);
	return (
		msg.includes("Transaction numbers are only allowed on a replica set") ||
		msg.includes("Sessions are not supported") ||
		msg.includes("does not support transactions")
	);
}

async function recordBallotSteps(params: {
	electionId: unknown;
	memberId: unknown;
	verificationMethod: "session" | "email_otp";
	verifiedToken: SignedElectionTokenPayload | null;
	normalizedSelections: VoteSelection[];
	dbSession?: mongoose.ClientSession;
}): Promise<string> {
	const { electionId, memberId, verificationMethod, verifiedToken, normalizedSelections, dbSession } =
		params;

	if (verifiedToken) {
		const claimed = await consumeVerificationTokenOnce(verifiedToken, dbSession);
		if (!claimed) {
			throw new VoteConflictError(
				"This verification token has already been used. Please request a new code if needed.",
				401
			);
		}
	}

	let participationId: unknown = null;
	try {
		const created = await VoterParticipation.create(
			[
				{
					electionId,
					memberId,
					verificationMethod,
					votedAt: new Date(),
				},
			],
			dbSession ? { session: dbSession } : undefined
		);
		participationId = created[0]?._id;
	} catch (err: unknown) {
		const mongoErr = err as { code?: number } | null;
		if (mongoErr?.code === 11000) {
			throw new VoteConflictError("You have already cast your ballot in this election.", 409);
		}
		throw err;
	}

	const receiptCode = createReceiptCode();
	try {
		await Vote.create(
			[
				{
					_id: new mongoose.Types.ObjectId(crypto.randomBytes(12)),
					electionId,
					receiptCode,
					selections: normalizedSelections.map((s) => ({
						positionId: s.positionId,
						candidateId: new mongoose.Types.ObjectId(s.candidateId),
					})),
					castAt: startOfUtcDay(),
				},
			],
			dbSession ? { session: dbSession } : undefined
		);
	} catch (voteErr) {
		if (!dbSession) {
			if (participationId) {
				await VoterParticipation.deleteOne({ _id: participationId }).catch(() => {});
			}
			if (verifiedToken) {
				await ConsumedElectionToken.deleteOne({ jti: verifiedToken.jti }).catch(() => {});
			}
		}
		throw voteErr;
	}

	return receiptCode;
}

export async function POST(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const originError = verifySameOriginMutation(request);
		if (originError) return originError;

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();

		const clientIp = getClientIp(request);
		const ipLimit = await checkAndConsumeRateLimit({
			namespace: "election-vote-ip",
			identifier: `${id}:${clientIp}`,
			maxAttempts: 20,
			windowSeconds: 15 * 60,
		});
		if (!ipLimit.allowed) {
			return NextResponse.json(
				{ error: "Too many voting attempts from your network. Please try again shortly." },
				{
					status: 429,
					headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
				}
			);
		}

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
		let verifiedToken: SignedElectionTokenPayload | null = null;

		if (body.verificationToken) {
			const verified = verifyElectionVerificationToken(String(body.verificationToken));
			if (!verified || verified.electionId !== id || verified.purpose !== "vote") {
				return NextResponse.json(
					{ error: "Verification token is invalid or expired. Please verify your email again." },
					{ status: 401 }
				);
			}
			const alreadyConsumed = await ConsumedElectionToken.findOne({ jti: verified.jti })
				.select("_id")
				.lean();
			if (alreadyConsumed) {
				return NextResponse.json(
					{ error: "Verification token has already been used. Please verify your email again." },
					{ status: 401 }
				);
			}
			verifiedToken = verified;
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

		await Promise.all([
			VoterParticipation.init(),
			Vote.init(),
			ConsumedElectionToken.init(),
		]);

		let receiptCode = "";
		const dbSession = await mongoose.startSession();
		try {
			await dbSession.withTransaction(async () => {
				receiptCode = await recordBallotSteps({
					electionId: election._id,
					memberId: voterMember!._id,
					verificationMethod,
					verifiedToken,
					normalizedSelections: validation.normalized,
					dbSession,
				});
			});
		} catch (txErr) {
			if (isUnsupportedTransactionError(txErr)) {
				receiptCode = await recordBallotSteps({
					electionId: election._id,
					memberId: voterMember._id,
					verificationMethod,
					verifiedToken,
					normalizedSelections: validation.normalized,
				});
			} else {
				throw txErr;
			}
		} finally {
			await dbSession.endSession();
		}

		return NextResponse.json({
			success: true,
			receiptCode,
			message: "Your secret ballot has been recorded.",
		});
	} catch (error) {
		if (error instanceof VoteConflictError) {
			return NextResponse.json({ error: error.message }, { status: error.status });
		}
		console.error("Error casting ballot:", error);
		return NextResponse.json({ error: "Failed to record your vote" }, { status: 500 });
	}
}
