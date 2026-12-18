import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import ElectionOtp from "@/models/ElectionOtp.Model";
import Membership from "@/models/Membership.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import {
	generateSixDigitOtp,
	getEffectiveElectionStatus,
	hashOtpCode,
	isMemberEligibleToVote,
	selectSharedEmailVoter,
	signElectionVerificationToken,
} from "@/lib/election";
import {
	checkAndConsumeRateLimit,
	clearRateLimit,
	isRateLimited,
} from "@/lib/electionRateLimit";
import { getClientIp, verifySameOriginMutation } from "@/lib/requestSecurity";
import { sendElectionOtpEmail } from "@/lib/email";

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
			namespace: "election-otp-ip",
			identifier: `${id}:${clientIp}`,
			maxAttempts: 25,
			windowSeconds: 15 * 60,
		});
		if (!ipLimit.allowed) {
			return NextResponse.json(
				{ error: "Too many verification requests from your network. Please try again later." },
				{
					status: 429,
					headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
				}
			);
		}

		const election = await Election.findById(id).lean<{
			_id: unknown;
			title: string;
			status: "draft" | "nomination" | "voting" | "closed" | "results_published" | "archived";
			nominationStart?: Date | null;
			nominationEnd?: Date | null;
			votingStart?: Date | null;
			votingEnd?: Date | null;
			eligibleVoterTypes?: string[];
			requireBrregVerified?: boolean;
		} | null>();

		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		const body = await request.json();
		const action = body.action === "verify" ? "verify" : "send";
		const purpose = body.purpose === "nominate" ? "nominate" : "vote";
		const email = String(body.email || "").trim().toLowerCase();
		const identifier = String(body.memberIdentifier || "").trim();

		if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			return NextResponse.json({ error: "A valid member email is required." }, { status: 400 });
		}

		const effectiveStatus = getEffectiveElectionStatus(election);
		if (purpose === "vote" && effectiveStatus !== "voting") {
			return NextResponse.json({ error: "Voting is not currently open for this election." }, { status: 400 });
		}
		if (purpose === "nominate" && effectiveStatus !== "nomination") {
			return NextResponse.json({ error: "Nominations are not currently open for this election." }, { status: 400 });
		}

		const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const candidates = await Membership.find({
			email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
			membershipType: { $ne: "Children" },
			membershipStatus: "approved",
		}).lean<
			Array<{
				_id: unknown;
				firstName: string;
				middleName?: string;
				lastName: string;
				email: string;
				membershipId: string;
				personalNumber: string;
				membershipStatus: string;
				membershipType: string;
				osloVerificationStatus?: string;
			}>
		>();

		if (candidates.length > 1 && identifier) {
			const pnLock = await isRateLimited({
				namespace: "election-pn-fail",
				identifier: `${id}:${email}`,
				maxAttempts: 5,
			});
			if (pnLock.limited) {
				return NextResponse.json(
					{
						requiresIdentifier: true,
						error: "Too many incorrect personal number attempts. Please wait 30 minutes or sign in with your member account.",
					},
					{
						status: 429,
						headers: { "Retry-After": String(pnLock.retryAfterSeconds) },
					}
				);
			}
		}

		const selection = selectSharedEmailVoter(candidates, identifier);
		if (selection.status === "none") {
			return NextResponse.json(
				{ error: "No approved adult membership was found with this email." },
				{ status: 404 }
			);
		}
		if (selection.status === "requires_personal_number") {
			return NextResponse.json(
				{
					requiresIdentifier: true,
					error: "Multiple approved members share this email. Enter your 11-digit personal number to verify your identity.",
				},
				{ status: 409 }
			);
		}
		if (selection.status === "not_matched") {
			const pnFail = await checkAndConsumeRateLimit({
				namespace: "election-pn-fail",
				identifier: `${id}:${email}`,
				maxAttempts: 5,
				windowSeconds: 30 * 60,
			});
			if (!pnFail.allowed) {
				return NextResponse.json(
					{
						requiresIdentifier: true,
						error: "Too many incorrect personal number attempts. Please wait 30 minutes before trying again.",
					},
					{
						status: 429,
						headers: { "Retry-After": String(pnFail.retryAfterSeconds) },
					}
				);
			}
			return NextResponse.json(
				{
					requiresIdentifier: true,
					error: "Personal number did not match any approved member with this email.",
				},
				{ status: 404 }
			);
		}

		const member = selection.member;
		const memberIdStr = String(member._id);
		const eligibility = isMemberEligibleToVote(member, election);
		if (!eligibility.eligible) {
			return NextResponse.json({ error: eligibility.reason }, { status: 403 });
		}

		if (action === "send") {
			// Atomic 60s cooldown prevents parallel send races
			const cooldown = await checkAndConsumeRateLimit({
				namespace: "election-otp-cooldown",
				identifier: `${id}:${memberIdStr}:${purpose}`,
				maxAttempts: 1,
				windowSeconds: 60,
			});
			if (!cooldown.allowed) {
				return NextResponse.json(
					{ error: "Please wait 60 seconds before requesting another verification code." },
					{
						status: 429,
						headers: { "Retry-After": String(cooldown.retryAfterSeconds) },
					}
				);
			}

			// Hourly cap per member prevents inbox flooding & OTP brute-force resets
			const hourlyCap = await checkAndConsumeRateLimit({
				namespace: "election-otp-hourly",
				identifier: `${id}:${memberIdStr}:${purpose}`,
				maxAttempts: 5,
				windowSeconds: 60 * 60,
			});
			if (!hourlyCap.allowed) {
				return NextResponse.json(
					{ error: "Too many verification codes requested. Please try again later." },
					{
						status: 429,
						headers: { "Retry-After": String(hourlyCap.retryAfterSeconds) },
					}
				);
			}

			const code = generateSixDigitOtp();
			const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
			await ElectionOtp.deleteMany({
				electionId: election._id,
				memberId: member._id,
				purpose,
			});
			await ElectionOtp.create({
				electionId: election._id,
				memberId: member._id,
				email: member.email.toLowerCase(),
				purpose,
				codeHash: hashOtpCode(code, { electionId: id, memberId: memberIdStr, purpose }),
				expiresAt,
			});

			const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");
			const sent = await sendElectionOtpEmail({
				email: member.email,
				memberName: fullName,
				electionTitle: election.title,
				code,
				purpose,
			});

			if (!sent) {
				await Promise.all([
					ElectionOtp.deleteMany({ electionId: election._id, memberId: member._id, purpose }),
					clearRateLimit("election-otp-cooldown", `${id}:${memberIdStr}:${purpose}`),
				]);
				return NextResponse.json(
					{ error: "Failed to send verification code email. Please try again." },
					{ status: 500 }
				);
			}

			return NextResponse.json({
				success: true,
				message: `Verification code sent to ${member.email}.`,
			});
		}

		// Atomic Verify OTP (eliminates parallel brute-force race conditions)
		const code = String(body.code || "").trim();
		if (!/^\d{6}$/.test(code)) {
			return NextResponse.json({ error: "Enter the 6-digit verification code." }, { status: 400 });
		}

		const now = new Date();
		const codeHash = hashOtpCode(code, { electionId: id, memberId: memberIdStr, purpose });
		const matchedOtp = await ElectionOtp.findOneAndDelete({
			electionId: election._id,
			memberId: member._id,
			purpose,
			codeHash,
			attempts: { $lt: 5 },
			expiresAt: { $gt: now },
		});

		if (!matchedOtp) {
			const activeOtp = await ElectionOtp.findOneAndUpdate(
				{
					electionId: election._id,
					memberId: member._id,
					purpose,
					attempts: { $lt: 5 },
					expiresAt: { $gt: now },
				},
				{ $inc: { attempts: 1 } },
				{ new: true }
			);

			if (!activeOtp) {
				await ElectionOtp.deleteMany({ electionId: election._id, memberId: member._id, purpose });
				return NextResponse.json(
					{ error: "Verification code not found, expired, or locked. Request a new code." },
					{ status: 400 }
				);
			}

			if (activeOtp.attempts >= 5) {
				await ElectionOtp.deleteMany({ _id: activeOtp._id });
				return NextResponse.json(
					{ error: "Too many incorrect attempts. Request a new verification code." },
					{ status: 429 }
				);
			}

			return NextResponse.json({ error: "Invalid verification code." }, { status: 400 });
		}

		// Clear shared-email PN failure bucket once identity is proven via OTP
		await clearRateLimit("election-pn-fail", `${id}:${email}`);

		// Check participation ONLY after OTP verification so unauthenticated callers
		// cannot enumerate whether a specific member has already voted.
		if (purpose === "vote") {
			const alreadyVoted = await VoterParticipation.findOne({
				electionId: election._id,
				memberId: member._id,
			}).lean();
			if (alreadyVoted) {
				return NextResponse.json(
					{ error: "A ballot has already been cast for this membership." },
					{ status: 409 }
				);
			}
		}

		const token = signElectionVerificationToken({
			electionId: String(election._id),
			memberId: memberIdStr,
			purpose,
		});

		return NextResponse.json({
			success: true,
			verificationToken: token,
			member: {
				_id: memberIdStr,
				fullName: [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" "),
				membershipId: member.membershipId,
				membershipType: member.membershipType,
			},
		});
	} catch (error) {
		console.error("Election OTP error:", error);
		return NextResponse.json({ error: "Failed to process verification code" }, { status: 500 });
	}
}
