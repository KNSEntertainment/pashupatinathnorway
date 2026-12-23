import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import BrregVerificationBatch from "@/models/BrregVerificationBatch.Model";
import AuditLog from "@/models/AuditLog.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { sendBRREGVerificationApprovalEmail } from "@/lib/email";
import {
	BRREG_REASON_CODES,
	BrregReasonCode,
	DEFAULT_BRREG_REJECTION_NOTE,
	OsloVerificationStatus,
	calculateAgeFromPersonalNumber,
	createPasswordSetupToken,
	isAdultAge,
	isChildAge,
	isValidOsloVerificationStatus,
	normalizePersonalNumber,
	resolveMembershipUpdate,
	validateNorwegianPersonalNumber,
} from "@/lib/membership";

interface FlaggedApplyItem {
	memberId?: string;
	personalNumber: string;
	targetStatus?: OsloVerificationStatus;
	reasonCode?: BrregReasonCode | "";
	rawStatus?: string;
	additionalInfo?: string;
	remark?: string;
	applyReplacementPN?: boolean;
	replacementPersonalNumber?: string | null;
}

const DELAY_BETWEEN_EMAILS_MS = 600;
const MAX_IMMEDIATE_EMAILS = 20;

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const body = await request.json();
		const batchId: string | null = body?.batchId ? String(body.batchId) : null;
		const reportingYear = Number.isInteger(Number(body?.reportingYear))
			? Number(body.reportingYear)
			: new Date().getFullYear() - 1;
		const batchRemarks = typeof body?.remarks === "string" ? body.remarks.trim() : "";
		const brregGyldigCount =
			typeof body?.brregGyldigCount === "number" && Number.isInteger(body.brregGyldigCount) && body.brregGyldigCount >= 0
				? body.brregGyldigCount
				: undefined;
		const brregUtgattCount =
			typeof body?.brregUtgattCount === "number" && Number.isInteger(body.brregUtgattCount) && body.brregUtgattCount >= 0
				? body.brregUtgattCount
				: undefined;

		const applyFlagged = Boolean(body?.applyFlagged);
		const applyClean = Boolean(body?.applyClean);
		const promoteGeneralToActive = body?.promoteGeneralToActive !== false;
		const emailDispatchMode: "queue" | "send_now" =
			body?.emailDispatchMode === "send_now" ? "send_now" : "queue";

		const flaggedItems: FlaggedApplyItem[] = Array.isArray(body?.flaggedItems)
			? body.flaggedItems
			: [];
		const cleanMemberIds: string[] = Array.isArray(body?.cleanMemberIds)
			? body.cleanMemberIds.map((id: unknown) => String(id))
			: [];
		const cleanPersonalNumbers: string[] = Array.isArray(body?.cleanPersonalNumbers)
			? body.cleanPersonalNumbers.map((pn: unknown) => normalizePersonalNumber(String(pn ?? ""))).filter((pn: string) => /^\d{11}$/.test(pn))
			: [];

		if (!applyFlagged && !applyClean) {
			return NextResponse.json(
				{ error: "At least one of applyFlagged or applyClean must be true" },
				{ status: 400 },
			);
		}

		const adminName = auth.session?.user?.fullName || auth.session?.user?.name || "Admin";
		const now = new Date();

		let appliedFlaggedCount = 0;
		let appliedFollowUpCount = 0;
		let appliedRejectedCount = 0;
		let personalNumbersUpdatedCount = 0;
		const pnUpdateErrors: string[] = [];
		const snapshotUpdates = new Map<string, { appliedStatus: string; remark: string }>();

		// 1. Apply Flagged Members
		if (applyFlagged && flaggedItems.length > 0) {
			for (const item of flaggedItems) {
				const normalizedPN = normalizePersonalNumber(String(item.personalNumber || ""));
				const memberQuery = item.memberId
					? { _id: item.memberId, membershipStatus: { $ne: "blocked" } }
					: /^\d{11}$/.test(normalizedPN)
						? { personalNumber: normalizedPN, membershipStatus: { $ne: "blocked" } }
						: null;

				if (!memberQuery) continue;
				const member = await Membership.findOne(memberQuery);
				if (!member) continue;

				const targetStatus: OsloVerificationStatus =
					item.targetStatus && isValidOsloVerificationStatus(item.targetStatus)
						? item.targetStatus
						: "follow_up_needed";

				const reasonCode =
					item.reasonCode && (BRREG_REASON_CODES as readonly string[]).includes(item.reasonCode)
						? item.reasonCode
						: "";

				const baseRemark = (item.remark || "").trim() || DEFAULT_BRREG_REJECTION_NOTE;
				let finalRemark = baseRemark;
				let previousPN = "";
				let updatedPN = "";

				const updateSet: Record<string, unknown> = {
					osloVerificationStatus: targetStatus,
					osloVerificationReason: targetStatus === "verified" ? "" : reasonCode,
					osloVerificationNote: finalRemark,
					osloVerificationUpdatedAt: now,
					lastBrregCheckedYear: reportingYear,
				};

				if (targetStatus === "verified") {
					updateSet.lastBrregVerifiedYear = reportingYear;
				}

				// Handle D-number -> permanent Fødselsnummer update from Tilleggsinfo
				if (item.applyReplacementPN && item.replacementPersonalNumber) {
					const candidatePN = normalizePersonalNumber(String(item.replacementPersonalNumber));
					if (/^\d{11}$/.test(candidatePN) && validateNorwegianPersonalNumber(candidatePN) && candidatePN !== member.personalNumber) {
						const conflict = await Membership.exists({
							_id: { $ne: member._id },
							personalNumber: candidatePN,
						});
						if (conflict) {
							pnUpdateErrors.push(
								`${member.firstName} ${member.lastName}: replacement PN ${candidatePN} already belongs to another member`,
							);
						} else {
							previousPN = member.personalNumber;
							updatedPN = candidatePN;
							updateSet.personalNumber = candidatePN;
							personalNumbersUpdatedCount++;
							finalRemark = `${finalRemark} (PN updated from ${previousPN} to ${updatedPN})`.trim();
							updateSet.osloVerificationNote = finalRemark;
						}
					}
				}

				const historyEntry = {
					year: reportingYear,
					batchId: batchId || undefined,
					status: targetStatus,
					reasonCode: targetStatus === "verified" ? "" : reasonCode,
					rawReason: item.rawStatus || "",
					additionalInfo: item.additionalInfo || "",
					remark: finalRemark,
					previousPersonalNumber: previousPN || undefined,
					updatedPersonalNumber: updatedPN || undefined,
					checkedAt: now,
					checkedBy: adminName,
				};

				await Membership.updateOne(
					{ _id: member._id },
					{
						$set: updateSet,
						$push: { brregHistory: historyEntry },
					},
				);

				appliedFlaggedCount++;
				if (targetStatus === "follow_up_needed") appliedFollowUpCount++;
				if (targetStatus === "rejected") appliedRejectedCount++;

				snapshotUpdates.set(String(member._id), {
					appliedStatus: targetStatus,
					remark: finalRemark,
				});
			}
		}

		// 2. Apply Clean Members (Verified)
		let appliedVerifiedCount = 0;
		let promotedToActiveCount = 0;
		let childrenVerifiedCount = 0;
		let alreadyApprovedVerifiedCount = 0;
		let queuedApprovalEmailsCount = 0;
		let immediateEmailsSent = 0;
		let immediateEmailsFailed = 0;

		if (applyClean && (cleanMemberIds.length > 0 || cleanPersonalNumbers.length > 0)) {
			const cleanQuery: Record<string, unknown> = {
				membershipStatus: { $ne: "blocked" },
			};
			if (cleanMemberIds.length > 0) {
				cleanQuery._id = { $in: cleanMemberIds };
			} else {
				cleanQuery.personalNumber = { $in: cleanPersonalNumbers };
			}

			const cleanMembers = await Membership.find(cleanQuery).select(
				"membershipId firstName lastName email personalNumber membershipType membershipStatus osloVerificationStatus password activeMemberSince generalMemberSince boardTermStart approvalEmailSentAt preferredLanguage",
			);

			const newlyPromotedForImmediateEmail: Array<{
				_id: unknown;
				firstName: string;
				lastName: string;
				email: string;
				preferredLanguage?: "en" | "ne";
			}> = [];

			for (const member of cleanMembers) {
				const age = calculateAgeFromPersonalNumber(member.personalNumber);
				const isChild = isChildAge(age);
				const isAdult = isAdultAge(age);
				const keepAsChild = isChild || (member.membershipType === "Children" && !isAdult);

				const updateFields: Record<string, unknown> = {
					osloVerificationStatus: "verified",
					osloVerificationReason: "",
					osloVerificationNote: batchRemarks
						? `[${reportingYear} BRREG Verified] ${batchRemarks}`
						: "",
					osloVerificationUpdatedAt: now,
					lastBrregCheckedYear: reportingYear,
					lastBrregVerifiedYear: reportingYear,
				};

				let promotedNow = false;

				if (promoteGeneralToActive) {
					const patch = keepAsChild
						? { membershipType: "Children", membershipStatus: "approved" }
						: member.membershipType === "General" || (member.membershipType === "Children" && isAdult)
							? { membershipType: "Active", membershipStatus: "approved" }
							: { membershipStatus: "approved" };

					const transition = resolveMembershipUpdate(member, patch);
					if (!transition.ok) {
						console.warn(
							`Skipping clean verification promotion for ${member.membershipId || member._id}: ${transition.error}`,
						);
						continue;
					}

					updateFields.membershipType = transition.membershipType;
					updateFields.membershipStatus = transition.membershipStatus;
					if (transition.setActiveMemberSince) updateFields.activeMemberSince = now;
					if (transition.setGeneralMemberSince) updateFields.generalMemberSince = now;
					if (transition.setBoardTermStart) updateFields.boardTermStart = now;

					if (transition.membershipType === "Children") {
						childrenVerifiedCount++;
					} else if (transition.shouldSendApprovalEmail && !member.password) {
						promotedNow = true;
						promotedToActiveCount++;
						updateFields.pendingApprovalEmail = true;
						queuedApprovalEmailsCount++;
					} else {
						alreadyApprovedVerifiedCount++;
					}
				} else {
					if (keepAsChild) {
						childrenVerifiedCount++;
					} else {
						alreadyApprovedVerifiedCount++;
					}
				}

				const historyEntry = {
					year: reportingYear,
					batchId: batchId || undefined,
					status: "verified" as const,
					reasonCode: "",
					rawReason: "GYLDIG",
					remark: batchRemarks || `Verified in ${reportingYear} BRREG check`,
					checkedAt: now,
					checkedBy: adminName,
				};

				await Membership.updateOne(
					{ _id: member._id },
					{
						$set: updateFields,
						$push: { brregHistory: historyEntry },
					},
				);

				appliedVerifiedCount++;

				if (promotedNow && member.email) {
					newlyPromotedForImmediateEmail.push({
						_id: member._id,
						firstName: member.firstName,
						lastName: member.lastName,
						email: member.email,
						preferredLanguage: member.preferredLanguage,
					});
				}
			}

			// Optional immediate throttled dispatch (capped to MAX_IMMEDIATE_EMAILS; remaining stay in queue)
			if (emailDispatchMode === "send_now" && newlyPromotedForImmediateEmail.length > 0) {
				const slice = newlyPromotedForImmediateEmail.slice(0, MAX_IMMEDIATE_EMAILS);
				for (let idx = 0; idx < slice.length; idx++) {
					const m = slice[idx];
					try {
						const created = createPasswordSetupToken(24 * 7);
						await Membership.updateOne(
							{ _id: m._id },
							{
								$set: {
									passwordSetupToken: created.token,
									passwordSetupTokenExpiry: created.expiry,
								},
							},
						);
						await sendBRREGVerificationApprovalEmail({
							name: `${m.firstName} ${m.lastName}`,
							email: m.email,
							setupToken: created.token,
							preferredLanguage: m.preferredLanguage,
						});
						await Membership.updateOne(
							{ _id: m._id },
							{
								$set: {
									pendingApprovalEmail: false,
									approvalEmailSentAt: new Date(),
								},
							},
						);
						immediateEmailsSent++;
						queuedApprovalEmailsCount = Math.max(0, queuedApprovalEmailsCount - 1);
					} catch (emailErr) {
						console.error(`Failed immediate BRREG approval email for ${m.email}:`, emailErr);
						immediateEmailsFailed++;
					}
					if (idx < slice.length - 1) {
						await sleep(DELAY_BETWEEN_EMAILS_MS);
					}
				}
			}
		}

		// 3. Update BrregVerificationBatch log
		if (batchId) {
			const batch = await BrregVerificationBatch.findById(batchId);
			if (batch) {
				const nextFlaggedApplied = (batch.appliedFlaggedCount || 0) + appliedFlaggedCount;
				const nextVerifiedApplied = (batch.appliedVerifiedCount || 0) + appliedVerifiedCount;
				const hasRemainingFlagged = batch.flaggedCount > nextFlaggedApplied;
				const hasRemainingClean = batch.cleanCount > nextVerifiedApplied;

				batch.status = !hasRemainingFlagged && !hasRemainingClean ? "applied" : "partially_applied";
				batch.appliedFlaggedCount = nextFlaggedApplied;
				batch.appliedFollowUpCount = (batch.appliedFollowUpCount || 0) + appliedFollowUpCount;
				batch.appliedRejectedCount = (batch.appliedRejectedCount || 0) + appliedRejectedCount;
				batch.appliedVerifiedCount = nextVerifiedApplied;
				batch.promotedToActiveCount = (batch.promotedToActiveCount || 0) + promotedToActiveCount;
				batch.personalNumbersUpdatedCount =
					(batch.personalNumbersUpdatedCount || 0) + personalNumbersUpdatedCount;
				batch.queuedApprovalEmailsCount =
					(batch.queuedApprovalEmailsCount || 0) + queuedApprovalEmailsCount;
				batch.appliedAt = now;
				if (batchRemarks) batch.remarks = batchRemarks;
				if (brregGyldigCount !== undefined) batch.brregGyldigCount = brregGyldigCount;
				if (brregUtgattCount !== undefined) batch.brregUtgattCount = brregUtgattCount;

				if (snapshotUpdates.size > 0 && Array.isArray(batch.flaggedSnapshot)) {
					for (const snap of batch.flaggedSnapshot) {
						const upd = snapshotUpdates.get(String(snap.memberId));
						if (upd) {
							snap.appliedStatus = upd.appliedStatus;
							snap.remark = upd.remark;
						}
					}
				}

				await batch.save();
			}
		}

		await AuditLog.create({
			action: "apply_brreg_verification",
			user: {
				id: auth.session?.user?.id,
				name: adminName,
				email: auth.session?.user?.email,
				role: auth.session?.user?.role || "admin",
			},
			details: {
				year: reportingYear,
				verifiedCount: appliedVerifiedCount,
				unverifiedCount: appliedFlaggedCount,
				recordCount: appliedVerifiedCount + appliedFlaggedCount,
			},
			status: "completed",
		});

		const parts: string[] = [];
		if (appliedFlaggedCount > 0) {
			parts.push(
				`Updated ${appliedFlaggedCount} flagged member(s) (${appliedFollowUpCount} Follow-up Needed, ${appliedRejectedCount} Rejected${personalNumbersUpdatedCount > 0 ? `, ${personalNumbersUpdatedCount} personal number(s) updated from Tilleggsinfo` : ""})`,
			);
		}
		if (appliedVerifiedCount > 0) {
			parts.push(
				`Verified ${appliedVerifiedCount} clean member(s) (${promotedToActiveCount} General → Active, ${childrenVerifiedCount} Children verified, ${alreadyApprovedVerifiedCount} already-approved verified)`,
			);
		}
		if (queuedApprovalEmailsCount > 0) {
			parts.push(`${queuedApprovalEmailsCount} promoted member(s) queued for login setup email`);
		}
		if (immediateEmailsSent > 0) {
			parts.push(`${immediateEmailsSent} login email(s) sent immediately`);
		}

		return NextResponse.json({
			success: true,
			results: {
				appliedFlaggedCount,
				appliedFollowUpCount,
				appliedRejectedCount,
				personalNumbersUpdatedCount,
				pnUpdateErrors,
				appliedVerifiedCount,
				promotedToActiveCount,
				childrenVerifiedCount,
				alreadyApprovedVerifiedCount,
				queuedApprovalEmailsCount,
				immediateEmailsSent,
				immediateEmailsFailed,
				message: parts.join(". ") + ".",
			},
		});
	} catch (error) {
		console.error("BRREG apply error:", error);
		return NextResponse.json(
			{ error: "Internal server error while applying BRREG verification" },
			{ status: 500 },
		);
	}
}
