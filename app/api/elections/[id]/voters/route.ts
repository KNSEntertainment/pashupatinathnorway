import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import AuditLog from "@/models/AuditLog.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { ADULT_VOTER_TYPES } from "@/lib/election";
import {
	EXPORT_VERIFICATION_HEADER,
	consumeExportGrant,
	getRequestMetadata,
	recordExportAuditEvent,
	resolveAdminVerificationActor,
} from "@/lib/membership/exportVerification";

export async function GET(
	request: NextRequest,
	context: { params: Promise<{ id: string }> }
) {
	let auditLog = null;

	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		const actor = await resolveAdminVerificationActor(auth.session!.user);
		if (!actor) {
			return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
		}

		const { ipAddress, userAgent } = getRequestMetadata(request);
		const verificationToken = request.headers.get(EXPORT_VERIFICATION_HEADER);

		const grant = await consumeExportGrant({
			token: verificationToken,
			userId: actor.id,
			allowedTypes: ["download_voters_list_pdf"],
		});

		if (!grant) {
			await recordExportAuditEvent({
				action: "download_voters_list_pdf",
				actor,
				status: "failed",
				ipAddress,
				userAgent,
				details: {
					summary: "Blocked voters roll access attempt without valid OTP verification grant",
				},
				errorMessage: "Missing, expired, or already-used OTP verification token",
			});
			return NextResponse.json(
				{
					error: "Reason and mobile OTP verification are required before accessing or downloading the voters list.",
					requiresVerification: true,
				},
				{ status: 403 }
			);
		}

		const { id } = await context.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid election ID" }, { status: 400 });
		}

		await connectDB();
		const election = await Election.findById(id)
			.select("title tenureLabel eligibleVoterTypes requireBrregVerified")
			.lean<{
				_id: unknown;
				title: string;
				tenureLabel: string;
				eligibleVoterTypes?: string[];
				requireBrregVerified?: boolean;
			} | null>();

		if (!election) {
			return NextResponse.json({ error: "Election not found" }, { status: 404 });
		}

		auditLog = await AuditLog.create({
			action: "download_voters_list_pdf",
			user: {
				id: actor.id,
				name: actor.name,
				email: actor.email,
				role: actor.role,
			},
			details: {
				electionId: String(election._id),
				electionTitle: election.title,
				reason: grant.reason,
				verifiedPhoneMasked: grant.verifiedPhoneMasked,
				otpVerifiedAt: grant.otpVerifiedAt,
				exportGrantId: grant._id,
				exportType: grant.exportType,
			},
			ipAddress,
			userAgent,
			status: "initiated",
		});

		const [members, participations] = await Promise.all([
			Membership.find({
				membershipStatus: "approved",
				membershipType: { $in: [...ADULT_VOTER_TYPES] },
			})
				.select(
					"firstName middleName lastName email phone city membershipId membershipType osloVerificationStatus"
				)
				.lean<
					Array<{
						_id: unknown;
						firstName: string;
						middleName?: string;
						lastName: string;
						email: string;
						phone?: string;
						city?: string;
						membershipId: string;
						membershipType: string;
						osloVerificationStatus?: string;
					}>
				>(),
			VoterParticipation.find({ electionId: election._id })
				.select("memberId")
				.lean<
					Array<{
						memberId: unknown;
					}>
				>(),
		]);

		const participatedMemberIds = new Set<string>(
			participations.map((p) => String(p.memberId))
		);

		const voters = members.map((m) => ({
			_id: String(m._id),
			membershipId: m.membershipId,
			fullName: [m.firstName, m.middleName, m.lastName].filter(Boolean).join(" "),
			email: m.email || "",
			phone: m.phone || "",
			city: m.city || "",
			membershipType: m.membershipType,
			osloVerificationStatus: m.osloVerificationStatus || "pending",
			hasVoted: participatedMemberIds.has(String(m._id)),
		}));

		await AuditLog.findByIdAndUpdate(auditLog._id, {
			status: "completed",
			"details.totalRows": voters.length,
			"details.recordCount": voters.length,
		});

		return NextResponse.json(
			{
				election: {
					_id: String(election._id),
					title: election.title,
					tenureLabel: election.tenureLabel,
					eligibleVoterTypes: election.eligibleVoterTypes || [...ADULT_VOTER_TYPES],
					requireBrregVerified: Boolean(election.requireBrregVerified),
				},
				voters,
			},
			{
				headers: {
					"Cache-Control": "no-store, no-cache, must-revalidate, private",
					Pragma: "no-cache",
				},
			}
		);
	} catch (error) {
		console.error("Error fetching voters list:", error);
		if (auditLog && auditLog._id) {
			try {
				await AuditLog.findByIdAndUpdate(auditLog._id, {
					status: "failed",
					errorMessage: error instanceof Error ? error.message : "Unknown error",
				});
			} catch (auditErr) {
				console.error("Failed to update audit log:", auditErr);
			}
		}
		return NextResponse.json({ error: "Failed to load voters list" }, { status: 500 });
	}
}
