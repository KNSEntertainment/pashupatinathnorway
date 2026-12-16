import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { canAccessMemberships } from "@/lib/roles";
import {
	ADULT_VOTER_TYPES,
	slugifyPositionId,
	STANDARD_BOARD_POSITIONS,
	type ElectionPositionInput,
} from "@/lib/election";
import {
	buildAdminElectionSummary,
	buildPublicElectionView,
	resolveSessionMember,
	type PlainElectionDoc,
} from "@/lib/electionServer";

export async function GET(request: NextRequest) {
	try {
		await connectDB();

		const { searchParams } = new URL(request.url);
		const scope = searchParams.get("scope");
		const session = await getServerSession(authOptions);
		const isAdmin = canAccessMemberships(session?.user?.role);

		if (scope === "admin") {
			const auth = await requireMembershipAdmin();
			if (auth.response) return auth.response;

			const elections = await Election.find({})
				.sort({ createdAt: -1 })
				.lean<PlainElectionDoc[]>();

			const summaries = await Promise.all(elections.map((e) => buildAdminElectionSummary(e)));
			return NextResponse.json({ elections: summaries });
		}

		// Member/Public view: hide draft & archived unless requested explicitly by admin
		const filter = isAdmin ? {} : { status: { $nin: ["draft", "archived"] } };
		const elections = await Election.find(filter)
			.sort({ createdAt: -1 })
			.lean<PlainElectionDoc[]>();

		const member = await resolveSessionMember(session);
		const views = await Promise.all(elections.map((e) => buildPublicElectionView(e, member)));

		return NextResponse.json({
			elections: views,
			member: member
				? {
						_id: String(member._id),
						fullName: `${member.firstName} ${member.lastName}`.trim(),
						membershipId: member.membershipId,
						membershipType: member.membershipType,
						email: member.email,
					}
				: null,
		});
	} catch (error) {
		console.error("Error fetching elections:", error);
		return NextResponse.json({ error: "Failed to load elections" }, { status: 500 });
	}
}

export async function POST(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		const title = String(body.title || "").trim();
		const tenureLabel = String(body.tenureLabel || "").trim();

		if (!title || !tenureLabel) {
			return NextResponse.json(
				{ error: "Election title and tenure label are required." },
				{ status: 400 }
			);
		}

		const rawPositions = Array.isArray(body.positions) && body.positions.length > 0
			? body.positions
			: body.useStandardTemplate !== false
				? STANDARD_BOARD_POSITIONS
				: [];

		if (rawPositions.length === 0) {
			return NextResponse.json(
				{ error: "Add at least one position for the election." },
				{ status: 400 }
			);
		}

		const usedIds = new Set<string>();
		const positions: ElectionPositionInput[] = rawPositions.map((pos: Record<string, unknown>, index: number) => {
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
		});

		const eligibleVoterTypes = Array.isArray(body.eligibleVoterTypes)
			? body.eligibleVoterTypes.filter((t: string) =>
					(ADULT_VOTER_TYPES as readonly string[]).includes(t)
				)
			: [...ADULT_VOTER_TYPES];

		const created = await Election.create({
			title,
			tenureLabel,
			description: String(body.description || "").trim(),
			status: body.status || "draft",
			nominationStart: body.nominationStart ? new Date(body.nominationStart) : null,
			nominationEnd: body.nominationEnd ? new Date(body.nominationEnd) : null,
			votingStart: body.votingStart ? new Date(body.votingStart) : null,
			votingEnd: body.votingEnd ? new Date(body.votingEnd) : null,
			eligibleVoterTypes: eligibleVoterTypes.length > 0 ? eligibleVoterTypes : [...ADULT_VOTER_TYPES],
			requireBrregVerified: Boolean(body.requireBrregVerified),
			allowSelfNomination: body.allowSelfNomination !== false,
			allowMultiplePositionsPerCandidate: Boolean(body.allowMultiplePositionsPerCandidate),
			positions,
			candidates: [],
			createdBy: auth.session?.user?.email || "admin",
		});

		const summary = await buildAdminElectionSummary(created.toObject());
		return NextResponse.json({ success: true, election: summary }, { status: 201 });
	} catch (error) {
		console.error("Error creating election:", error);
		return NextResponse.json({ error: "Failed to create election" }, { status: 500 });
	}
}
