import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import AuditLog from "@/models/AuditLog.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { sendActiveMemberApprovalEmailEnglish, sendBRREGVerificationApprovalEmail } from "@/lib/email";
import { normalizeCommunicationLanguage, resolveRecipientLanguage } from "@/lib/communicationLanguage";
import { createPasswordSetupToken, isLoginEligibleType } from "@/lib/membership";

const DELAY_BETWEEN_EMAILS_MS = 600;
const DEFAULT_BATCH_SIZE = 20;
const MAX_BATCH_SIZE = 80;

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET() {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const queuedMembers = await Membership.find({
			pendingApprovalEmail: true,
			membershipStatus: "approved",
			membershipType: { $in: ["Active", "Executive", "Advisor"] },
		})
			.select("firstName lastName email membershipType osloVerificationStatus lastBrregVerifiedYear createdAt")
			.sort({ createdAt: 1 })
			.lean();

		return NextResponse.json({
			success: true,
			pendingCount: queuedMembers.length,
			members: queuedMembers.map((m) => ({
				_id: String(m._id),
				firstName: m.firstName,
				lastName: m.lastName,
				email: m.email,
				membershipType: m.membershipType,
				lastBrregVerifiedYear: m.lastBrregVerifiedYear || null,
			})),
		});
	} catch (error) {
		console.error("Error fetching queued approval emails:", error);
		return NextResponse.json(
			{ error: "Failed to fetch queued login emails" },
			{ status: 500 },
		);
	}
}

export async function POST(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const body = await request.json().catch(() => ({}));
		const rawBatchSize = Number(body?.batchSize ?? DEFAULT_BATCH_SIZE);
		const batchSize =
			Number.isInteger(rawBatchSize) && rawBatchSize > 0
				? Math.min(rawBatchSize, MAX_BATCH_SIZE)
				: DEFAULT_BATCH_SIZE;
		const explicitLanguage =
			body?.language === "auto" || !body?.language
				? null
				: normalizeCommunicationLanguage(body.language);
		const memberIds: string[] = Array.isArray(body?.memberIds)
			? body.memberIds.map((id: unknown) => String(id))
			: [];

		const query: Record<string, unknown> = {
			pendingApprovalEmail: true,
			membershipStatus: "approved",
			membershipType: { $in: ["Active", "Executive", "Advisor"] },
		};
		if (memberIds.length > 0) {
			query._id = { $in: memberIds };
		}

		const candidates = await Membership.find(query)
			.select("firstName middleName lastName email membershipType membershipStatus preferredLanguage")
			.sort({ createdAt: 1 })
			.limit(batchSize);

		if (candidates.length === 0) {
			return NextResponse.json({
				success: true,
				results: {
					attempted: 0,
					sent: 0,
					failed: 0,
					remainingInQueue: 0,
					quotaReached: false,
					message: "No members currently waiting in the login setup email queue.",
				},
			});
		}

		let sent = 0;
		let failed = 0;
		let quotaReached = false;
		const errors: string[] = [];

		for (let i = 0; i < candidates.length; i++) {
			const member = candidates[i];
			if (!member.email || !isLoginEligibleType(member.membershipType)) {
				await Membership.updateOne({ _id: member._id }, { $set: { pendingApprovalEmail: false } });
				continue;
			}

			try {
				const created = createPasswordSetupToken(24 * 7);
				await Membership.updateOne(
					{ _id: member._id },
					{
						$set: {
							passwordSetupToken: created.token,
							passwordSetupTokenExpiry: created.expiry,
						},
					},
				);

				const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");
				const memberLanguage = await resolveRecipientLanguage({
					email: member.email,
					explicitLanguage: explicitLanguage || member.preferredLanguage,
				});
				if (memberLanguage === "en") {
					await sendActiveMemberApprovalEmailEnglish({
						name: fullName,
						email: member.email,
						setupToken: created.token,
						familyMembers: [],
					});
				} else {
					await sendBRREGVerificationApprovalEmail({
						name: fullName,
						email: member.email,
						setupToken: created.token,
					});
				}

				await Membership.updateOne(
					{ _id: member._id },
					{
						$set: {
							pendingApprovalEmail: false,
							approvalEmailSentAt: new Date(),
						},
					},
				);
				sent++;
			} catch (err) {
				failed++;
				const msg = err instanceof Error ? err.message : "Unknown error";
				errors.push(`${member.email}: ${msg}`);
				if (msg.toLowerCase().includes("quota") || msg.toLowerCase().includes("rate") || msg.toLowerCase().includes("limit")) {
					quotaReached = true;
					break;
				}
			}

			if (i < candidates.length - 1) {
				await sleep(DELAY_BETWEEN_EMAILS_MS);
			}
		}

		const remainingInQueue = await Membership.countDocuments({
			pendingApprovalEmail: true,
			membershipStatus: "approved",
			membershipType: { $in: ["Active", "Executive", "Advisor"] },
		});

		await AuditLog.create({
			action: "send_queued_approval_emails",
			user: {
				id: auth.session?.user?.id,
				name: auth.session?.user?.fullName || auth.session?.user?.name || "Admin",
				email: auth.session?.user?.email,
				role: auth.session?.user?.role || "admin",
			},
			details: {
				recordCount: sent,
				validRows: sent,
				skippedRows: remainingInQueue,
			},
			status: failed > 0 && sent === 0 ? "failed" : failed > 0 ? "partial_success" : "completed",
		});

		return NextResponse.json({
			success: true,
			results: {
				attempted: sent + failed,
				sent,
				failed,
				remainingInQueue,
				quotaReached,
				errors,
				message: `Sent ${sent} login setup email(s)${failed > 0 ? ` (${failed} failed)` : ""}. ${remainingInQueue} remaining in queue.`,
			},
		});
	} catch (error) {
		console.error("Send queued approval emails error:", error);
		return NextResponse.json(
			{ error: "Failed to dispatch queued approval emails" },
			{ status: 500 },
		);
	}
}
