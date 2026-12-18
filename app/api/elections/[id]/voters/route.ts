import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { ADULT_VOTER_TYPES } from "@/lib/election";

export async function GET(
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

		return NextResponse.json({
			election: {
				_id: String(election._id),
				title: election.title,
				tenureLabel: election.tenureLabel,
				eligibleVoterTypes: election.eligibleVoterTypes || [...ADULT_VOTER_TYPES],
				requireBrregVerified: Boolean(election.requireBrregVerified),
			},
			voters,
		});
	} catch (error) {
		console.error("Error fetching voters list:", error);
		return NextResponse.json({ error: "Failed to load voters list" }, { status: 500 });
	}
}
