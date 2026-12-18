import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import ConsumedElectionToken from "@/models/ConsumedElectionToken.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { canAccessMemberships } from "@/lib/roles";
import {
	getEffectiveElectionStatus,
	isElectionBallotStructureLocked,
	isMemberEligibleToVote,
	MAX_CANDIDATE_MANIFESTO_LENGTH,
	MAX_REVIEW_NOTE_LENGTH,
	verifyElectionVerificationToken,
	type SignedElectionTokenPayload,
} from "@/lib/election";
import { checkAndConsumeRateLimit, consumeVerificationTokenOnce } from "@/lib/electionRateLimit";
import { buildAdminElectionSummary, resolveSessionMember, type PlainElectionDoc } from "@/lib/electionServer";
import { recordElectionAuditLog } from "@/lib/electionAudit";
import { getClientIp, verifySameOriginMutation } from "@/lib/requestSecurity";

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
		const election = await Election.findById(id);
		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		const plainElection = election.toObject() as PlainElectionDoc;
		const effectiveStatus = getEffectiveElectionStatus(plainElection);
		const totalBallotsCast = await VoterParticipation.countDocuments({ electionId: election._id });

		const body = await request.json();
		const session = await getServerSession(authOptions);
		const claimsAdmin = canAccessMemberships(session?.user?.role);

		let targetMember = null;
		let isSelfNomination = false;
		let verifiedToken: SignedElectionTokenPayload | null = null;
		let adminAuthSession = session;

		if (claimsAdmin && body.memberId && body.mode !== "self") {
			const auth = await requireMembershipAdmin();
			if (auth.response) return auth.response;
			adminAuthSession = auth.session;

			if (isElectionBallotStructureLocked(effectiveStatus, totalBallotsCast)) {
				return NextResponse.json(
					{ error: "Cannot add candidates once voting has opened or ballots have been cast." },
					{ status: 409 }
				);
			}
			const rawMemberId = String(body.memberId);
			if (!mongoose.Types.ObjectId.isValid(rawMemberId)) {
				return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });
			}
			targetMember = await Membership.findById(rawMemberId);
		} else {
			isSelfNomination = true;
			const clientIp = getClientIp(request);
			const ipLimit = await checkAndConsumeRateLimit({
				namespace: "election-nominate-ip",
				identifier: `${id}:${clientIp}`,
				maxAttempts: 15,
				windowSeconds: 15 * 60,
			});
			if (!ipLimit.allowed) {
				return NextResponse.json(
					{ error: "Too many nomination requests. Please try again later." },
					{
						status: 429,
						headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
					}
				);
			}

			if (effectiveStatus !== "nomination") {
				return NextResponse.json(
					{ error: "Self-nomination is only open during the nomination phase." },
					{ status: 400 }
				);
			}
			if (!election.allowSelfNomination) {
				return NextResponse.json(
					{ error: "Self-nomination is disabled for this election." },
					{ status: 403 }
				);
			}

			if (body.verificationToken) {
				const verified = verifyElectionVerificationToken(String(body.verificationToken));
				if (!verified || verified.electionId !== id || verified.purpose !== "nominate") {
					return NextResponse.json(
						{ error: "Verification token is invalid or expired." },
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
				targetMember = await Membership.findById(verified.memberId);
			} else {
				const sessionMember = await resolveSessionMember(session);
				if (sessionMember) {
					targetMember = await Membership.findById(sessionMember._id);
				}
			}
		}

		if (!targetMember) {
			return NextResponse.json(
				{ error: "Please verify your membership before submitting a nomination." },
				{ status: 401 }
			);
		}

		const eligibility = isMemberEligibleToVote(targetMember, election);
		if (!eligibility.eligible) {
			return NextResponse.json({ error: eligibility.reason }, { status: 403 });
		}

		const positionId = String(body.positionId || "").trim();
		const position = election.positions.find((p: { positionId: string }) => p.positionId === positionId);
		if (!position) {
			return NextResponse.json({ error: "Selected position does not exist." }, { status: 400 });
		}

		const manifesto = String(body.manifesto || "").trim();
		if (manifesto.length > MAX_CANDIDATE_MANIFESTO_LENGTH) {
			return NextResponse.json(
				{ error: `Manifesto cannot exceed ${MAX_CANDIDATE_MANIFESTO_LENGTH} characters.` },
				{ status: 400 }
			);
		}

		const existing = election.candidates.find(
			(c: { membershipRef: unknown; positionId: string; status: string }) => {
				if (String(c.membershipRef) !== String(targetMember._id)) return false;
				if (c.status === "withdrawn" || c.status === "rejected") return false;
				if (election.allowMultiplePositionsPerCandidate) {
					return c.positionId === positionId;
				}
				return true;
			}
		);
		if (existing) {
			return NextResponse.json(
				{
					error: election.allowMultiplePositionsPerCandidate
						? "This member already has an active nomination for that position."
						: "This member already has an active nomination in this election.",
				},
				{ status: 409 }
			);
		}

		if (verifiedToken) {
			const claimed = await consumeVerificationTokenOnce(verifiedToken);
			if (!claimed) {
				return NextResponse.json(
					{ error: "Verification token has already been used. Please verify your email again." },
					{ status: 401 }
				);
			}
		}

		const fullName = [targetMember.firstName, targetMember.middleName, targetMember.lastName]
			.filter(Boolean)
			.join(" ");

		election.candidates.push({
			membershipRef: targetMember._id,
			memberName: fullName,
			membershipId: targetMember.membershipId,
			membershipType: targetMember.membershipType,
			positionId,
			manifesto,
			photoUrl: targetMember.profilePhoto || "",
			source: isSelfNomination ? "self_nomination" : "admin_added",
			status: isSelfNomination ? "pending" : "approved",
			reviewedBy: isSelfNomination ? undefined : adminAuthSession?.user?.email || "admin",
			reviewedAt: isSelfNomination ? undefined : new Date(),
		});

		await election.save();

		if (!isSelfNomination) {
			await recordElectionAuditLog({
				request,
				session: adminAuthSession,
				action: "election_candidate_added",
				details: {
					electionId: String(election._id),
					electionTitle: election.title,
					memberName: fullName,
					phase: effectiveStatus,
					summary: `Added approved candidate ${fullName} (${targetMember.membershipId}) for ${positionId}`,
				},
			});
			const summary = await buildAdminElectionSummary(election.toObject());
			return NextResponse.json({ success: true, election: summary }, { status: 201 });
		}

		return NextResponse.json(
			{
				success: true,
				message: "Your nomination has been submitted for Election Admin approval.",
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error("Error adding candidate:", error);
		return NextResponse.json({ error: "Failed to submit candidate" }, { status: 500 });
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

		const effectiveStatus = getEffectiveElectionStatus(election.toObject() as PlainElectionDoc);
		const totalBallotsCast = await VoterParticipation.countDocuments({ electionId: election._id });
		if (isElectionBallotStructureLocked(effectiveStatus, totalBallotsCast)) {
			return NextResponse.json(
				{ error: "Candidate roster and approvals are locked once voting opens or ballots are cast." },
				{ status: 409 }
			);
		}

		const body = await request.json();
		const candidateId = String(body.candidateId || "");
		if (!mongoose.Types.ObjectId.isValid(candidateId)) {
			return NextResponse.json({ error: "Invalid candidate ID" }, { status: 400 });
		}
		const candidate = election.candidates.id(candidateId);
		if (!candidate) {
			return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
		}

		if (body.status && ["pending", "approved", "rejected", "withdrawn"].includes(body.status)) {
			candidate.status = body.status;
			candidate.reviewedBy = auth.session?.user?.email || "admin";
			candidate.reviewedAt = new Date();
		}
		if (body.reviewNote !== undefined) {
			const note = String(body.reviewNote).trim();
			if (note.length > MAX_REVIEW_NOTE_LENGTH) {
				return NextResponse.json(
					{ error: `Review note cannot exceed ${MAX_REVIEW_NOTE_LENGTH} characters.` },
					{ status: 400 }
				);
			}
			candidate.reviewNote = note;
		}
		if (body.manifesto !== undefined) {
			const manifesto = String(body.manifesto).trim();
			if (manifesto.length > MAX_CANDIDATE_MANIFESTO_LENGTH) {
				return NextResponse.json(
					{ error: `Manifesto cannot exceed ${MAX_CANDIDATE_MANIFESTO_LENGTH} characters.` },
					{ status: 400 }
				);
			}
			candidate.manifesto = manifesto;
		}

		await election.save();

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_candidate_updated",
			details: {
				electionId: String(election._id),
				electionTitle: election.title,
				candidateId,
				memberName: candidate.memberName,
				phase: effectiveStatus,
				summary: `Updated candidate ${candidate.memberName} (status: ${candidate.status})`,
			},
		});

		const summary = await buildAdminElectionSummary(election.toObject());
		return NextResponse.json({ success: true, election: summary });
	} catch (error) {
		console.error("Error updating candidate:", error);
		return NextResponse.json({ error: "Failed to update candidate" }, { status: 500 });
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
		const { searchParams } = new URL(request.url);
		const candidateId = searchParams.get("candidateId");
		if (
			!mongoose.Types.ObjectId.isValid(id) ||
			!candidateId ||
			!mongoose.Types.ObjectId.isValid(candidateId)
		) {
			return NextResponse.json({ error: "Invalid election or candidate ID" }, { status: 400 });
		}

		await connectDB();
		const election = await Election.findById(id);
		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		const effectiveStatus = getEffectiveElectionStatus(election.toObject() as PlainElectionDoc);
		const totalBallotsCast = await VoterParticipation.countDocuments({ electionId: election._id });
		if (isElectionBallotStructureLocked(effectiveStatus, totalBallotsCast)) {
			return NextResponse.json(
				{ error: "Candidates cannot be removed after voting has opened or ballots have been cast." },
				{ status: 409 }
			);
		}

		const targetCandidate = election.candidates.id(candidateId);
		if (!targetCandidate) {
			return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
		}
		const removedName = targetCandidate.memberName;

		election.candidates.pull({ _id: candidateId });
		await election.save();

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_candidate_removed",
			details: {
				electionId: String(election._id),
				electionTitle: election.title,
				candidateId,
				memberName: removedName,
				phase: effectiveStatus,
				summary: `Removed candidate ${removedName}`,
			},
		});

		const summary = await buildAdminElectionSummary(election.toObject());
		return NextResponse.json({ success: true, election: summary });
	} catch (error) {
		console.error("Error removing candidate:", error);
		return NextResponse.json({ error: "Failed to remove candidate" }, { status: 500 });
	}
}
