import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { canAccessMemberships } from "@/lib/roles";
import {
	ADULT_VOTER_TYPES,
	ELECTION_STATUSES,
	MAX_ELECTION_DESCRIPTION_LENGTH,
	MAX_ELECTION_TENURE_LENGTH,
	MAX_ELECTION_TITLE_LENGTH,
	MAX_POSITIONS_PER_ELECTION,
	MAX_SEATS_PER_POSITION,
	parseOptionalElectionDate,
	slugifyPositionId,
	STANDARD_BOARD_POSITIONS,
	validateElectionSchedule,
	type ElectionPositionInput,
	type ElectionStatus,
} from "@/lib/election";
import {
	buildAdminElectionSummary,
	buildPublicElectionView,
	resolveSessionMember,
	type PlainElectionDoc,
} from "@/lib/electionServer";
import { recordElectionAuditLog } from "@/lib/electionAudit";
import { verifySameOriginMutation } from "@/lib/requestSecurity";

export async function GET(request: NextRequest) {
	try {
		await connectDB();

		const { searchParams } = new URL(request.url);
		const scope = searchParams.get("scope");
		const session = await getServerSession(authOptions);

		if (scope === "admin") {
			const auth = await requireMembershipAdmin();
			if (auth.response) return auth.response;

			const elections = await Election.find({})
				.sort({ createdAt: -1 })
				.lean<PlainElectionDoc[]>();

			const summaries = await Promise.all(elections.map((e) => buildAdminElectionSummary(e)));
			return NextResponse.json({ elections: summaries });
		}

		const isAdmin = canAccessMemberships(session?.user?.role)
			? !(await requireMembershipAdmin()).response
			: false;

		// Member/Public view: hide draft & archived unless verified admin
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
		const originError = verifySameOriginMutation(request);
		if (originError) return originError;

		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		const title = String(body.title || "").trim();
		const tenureLabel = String(body.tenureLabel || "").trim();
		const description = String(body.description || "").trim();

		if (!title || !tenureLabel) {
			return NextResponse.json(
				{ error: "Election title and tenure label are required." },
				{ status: 400 }
			);
		}
		if (title.length > MAX_ELECTION_TITLE_LENGTH || tenureLabel.length > MAX_ELECTION_TENURE_LENGTH) {
			return NextResponse.json(
				{ error: "Election title or tenure label exceeds maximum length." },
				{ status: 400 }
			);
		}
		if (description.length > MAX_ELECTION_DESCRIPTION_LENGTH) {
			return NextResponse.json(
				{ error: `Description cannot exceed ${MAX_ELECTION_DESCRIPTION_LENGTH} characters.` },
				{ status: 400 }
			);
		}

		const status: ElectionStatus = body.status ? String(body.status) as ElectionStatus : "draft";
		if (!(ELECTION_STATUSES as readonly string[]).includes(status)) {
			return NextResponse.json({ error: "Invalid election status." }, { status: 400 });
		}

		const nomStartRes = parseOptionalElectionDate(body.nominationStart, "nomination start");
		if (!nomStartRes.ok) return NextResponse.json({ error: nomStartRes.error }, { status: 400 });
		const nomEndRes = parseOptionalElectionDate(body.nominationEnd, "nomination end");
		if (!nomEndRes.ok) return NextResponse.json({ error: nomEndRes.error }, { status: 400 });
		const voteStartRes = parseOptionalElectionDate(body.votingStart, "voting start");
		if (!voteStartRes.ok) return NextResponse.json({ error: voteStartRes.error }, { status: 400 });
		const voteEndRes = parseOptionalElectionDate(body.votingEnd, "voting end");
		if (!voteEndRes.ok) return NextResponse.json({ error: voteEndRes.error }, { status: 400 });

		const scheduleCheck = validateElectionSchedule({
			nominationStart: nomStartRes.date,
			nominationEnd: nomEndRes.date,
			votingStart: voteStartRes.date,
			votingEnd: voteEndRes.date,
		});
		if (!scheduleCheck.ok) {
			return NextResponse.json({ error: scheduleCheck.error }, { status: 400 });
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
		if (rawPositions.length > MAX_POSITIONS_PER_ELECTION) {
			return NextResponse.json(
				{ error: `Cannot exceed ${MAX_POSITIONS_PER_ELECTION} positions per election.` },
				{ status: 400 }
			);
		}

		const usedIds = new Set<string>();
		const positions: ElectionPositionInput[] = rawPositions.map((pos: Record<string, unknown>, index: number) => {
			const posTitle = String(pos.title || "").trim().slice(0, 120) || `Position ${index + 1}`;
			let positionId = String(pos.positionId || slugifyPositionId(posTitle)).slice(0, 80);
			while (usedIds.has(positionId)) {
				positionId = `${positionId}-${index + 1}`;
			}
			usedIds.add(positionId);
			return {
				positionId,
				title: posTitle,
				targetMembershipType: pos.targetMembershipType === "Advisor" ? "Advisor" : "Executive",
				seats: Math.min(MAX_SEATS_PER_POSITION, Math.max(1, Number(pos.seats) || 1)),
				displayOrder: Number.isFinite(Number(pos.displayOrder)) ? Number(pos.displayOrder) : index + 1,
				description: String(pos.description || "").trim().slice(0, 500),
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
			description,
			status,
			nominationStart: nomStartRes.date,
			nominationEnd: nomEndRes.date,
			votingStart: voteStartRes.date,
			votingEnd: voteEndRes.date,
			eligibleVoterTypes: eligibleVoterTypes.length > 0 ? eligibleVoterTypes : [...ADULT_VOTER_TYPES],
			requireBrregVerified: Boolean(body.requireBrregVerified),
			allowSelfNomination: body.allowSelfNomination !== false,
			allowMultiplePositionsPerCandidate: Boolean(body.allowMultiplePositionsPerCandidate),
			positions,
			candidates: [],
			createdBy: auth.session?.user?.email || "admin",
		});

		await recordElectionAuditLog({
			request,
			session: auth.session,
			action: "election_created",
			details: {
				electionId: String(created._id),
				electionTitle: created.title,
				phase: created.status,
				summary: `Created election "${created.title}" (${created.tenureLabel})`,
			},
		});

		const summary = await buildAdminElectionSummary(created.toObject());
		return NextResponse.json({ success: true, election: summary }, { status: 201 });
	} catch (error) {
		console.error("Error creating election:", error);
		return NextResponse.json({ error: "Failed to create election" }, { status: 500 });
	}
}
