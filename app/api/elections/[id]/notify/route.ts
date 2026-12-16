import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Election from "@/models/Election.Model";
import Membership from "@/models/Membership.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { buildEligibleVoterFilter } from "@/lib/electionServer";
import { sendElectionPhaseNotificationEmail } from "@/lib/email";

function formatWindow(start?: Date | null, end?: Date | null): string | undefined {
	if (!start && !end) return undefined;
	const fmt = (d: Date) =>
		d.toLocaleDateString("en-GB", {
			day: "2-digit",
			month: "short",
			year: "numeric",
		});
	if (start && end) return `${fmt(new Date(start))} – ${fmt(new Date(end))}`;
	if (end) return `Closes ${fmt(new Date(end))}`;
	return `Opens ${fmt(new Date(start!))}`;
}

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

		const body = await request.json();
		const phase = body.phase as "nomination" | "voting" | "results_published";
		if (!["nomination", "voting", "results_published"].includes(phase)) {
			return NextResponse.json(
				{ error: "Notification phase must be nomination, voting, or results_published." },
				{ status: 400 }
			);
		}

		const locale = typeof body.locale === "string" && ["en", "no", "ne"].includes(body.locale)
			? body.locale
			: "en";
		const baseUrl =
			process.env.NEXT_PUBLIC_BASE_URL ||
			process.env.NEXTAUTH_URL ||
			"https://nepalihindu.no";
		const voteUrl = `${baseUrl.replace(/\/$/, "")}/${locale}/vote?electionId=${String(election._id)}`;
		const portalUrl = `${baseUrl.replace(/\/$/, "")}/${locale}/profile/voting`;

		const deadlineText =
			phase === "nomination"
				? formatWindow(election.nominationStart, election.nominationEnd)
				: phase === "voting"
					? formatWindow(election.votingStart, election.votingEnd)
					: undefined;

		const eligibleMembers = await Membership.find(buildEligibleVoterFilter(election))
			.select("firstName middleName lastName email")
			.lean<
				Array<{
					firstName: string;
					middleName?: string;
					lastName: string;
					email: string;
				}>
			>();

		// Deduplicate emails so shared family emails receive one clean notification per address
		const seenEmails = new Set<string>();
		const uniqueRecipients = eligibleMembers.filter((m) => {
			const email = String(m.email || "").trim().toLowerCase();
			if (!email || seenEmails.has(email)) return false;
			seenEmails.add(email);
			return true;
		});

		let sentCount = 0;
		let failedCount = 0;

		const BATCH_SIZE = 10;
		for (let i = 0; i < uniqueRecipients.length; i += BATCH_SIZE) {
			const batch = uniqueRecipients.slice(i, i + BATCH_SIZE);
			const results = await Promise.all(
				batch.map((member) => {
					const fullName = [member.firstName, member.middleName, member.lastName]
						.filter(Boolean)
						.join(" ");
					return sendElectionPhaseNotificationEmail({
						email: member.email,
						memberName: fullName,
						electionTitle: election.title,
						tenureLabel: election.tenureLabel,
						phase,
						voteUrl,
						portalUrl,
						deadlineText,
					});
				})
			);
			for (const ok of results) {
				if (ok) sentCount++;
				else failedCount++;
			}
		}

		election.lastNotificationSentAt = new Date();
		election.lastNotificationPhase = phase;
		await election.save();

		return NextResponse.json({
			success: true,
			sentCount,
			failedCount,
			totalRecipients: uniqueRecipients.length,
		});
	} catch (error) {
		console.error("Error sending election notifications:", error);
		return NextResponse.json({ error: "Failed to send voter notifications" }, { status: 500 });
	}
}
