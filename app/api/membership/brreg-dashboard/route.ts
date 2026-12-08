import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import BrregVerificationBatch from "@/models/BrregVerificationBatch.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import {
	BRREG_REASON_CODES,
	MEMBERSHIP_STATUSES,
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
	getAvailableReportingYears,
} from "@/lib/membership";

export async function GET(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const { searchParams } = new URL(request.url);
		const yearParam = searchParams.get("year") || "all";
		const selectedYear =
			yearParam !== "all" && /^\d{4}$/.test(yearParam) ? Number(yearParam) : null;

		const [allMembers, batches] = await Promise.all([
			Membership.find({})
				.select(
					"membershipType membershipStatus osloVerificationStatus osloVerificationReason lastBrregCheckedYear lastBrregVerifiedYear pendingApprovalEmail createdAt",
				)
				.lean(),
			BrregVerificationBatch.find({})
				.sort({ reportingYear: -1, createdAt: -1 })
				.limit(100)
				.lean(),
		]);

		const extraYears: number[] = [];
		for (const b of batches) {
			if (typeof b.reportingYear === "number") extraYears.push(b.reportingYear);
		}
		for (const m of allMembers) {
			if (m.createdAt) {
				const d = new Date(m.createdAt);
				if (!isNaN(d.getTime())) extraYears.push(d.getUTCFullYear());
			}
			if (typeof m.lastBrregCheckedYear === "number") extraYears.push(m.lastBrregCheckedYear);
		}
		const availableYears = getAvailableReportingYears(extraYears);

		const membersInScope = selectedYear
			? allMembers.filter((m) => {
					if (!m.createdAt) return false;
					const d = new Date(m.createdAt);
					return !isNaN(d.getTime()) && d.getUTCFullYear() === selectedYear;
				})
			: allMembers;

		const brregCounts: Record<string, number> = {
			pending: 0,
			verified: 0,
			rejected: 0,
			follow_up_needed: 0,
		};
		const membershipStatusCounts: Record<string, number> = {
			pending: 0,
			approved: 0,
			blocked: 0,
		};
		const reasonCounts: Record<string, number> = {};
		for (const code of BRREG_REASON_CODES) reasonCounts[code] = 0;

		const typeMatrix: Record<
			string,
			{
				total: number;
				pending: number;
				verified: number;
				rejected: number;
				follow_up_needed: number;
				approvedMembership: number;
				pendingMembership: number;
				blockedMembership: number;
			}
		> = {};
		for (const t of MEMBERSHIP_TYPES) {
			typeMatrix[t] = {
				total: 0,
				pending: 0,
				verified: 0,
				rejected: 0,
				follow_up_needed: 0,
				approvedMembership: 0,
				pendingMembership: 0,
				blockedMembership: 0,
			};
		}

		for (const m of membersInScope) {
			const brregStatus =
				m.osloVerificationStatus && (OSLO_VERIFICATION_STATUSES as readonly string[]).includes(m.osloVerificationStatus)
					? m.osloVerificationStatus
					: "pending";
			brregCounts[brregStatus] = (brregCounts[brregStatus] || 0) + 1;

			const mStatus =
				m.membershipStatus && (MEMBERSHIP_STATUSES as readonly string[]).includes(m.membershipStatus)
					? m.membershipStatus
					: "pending";
			membershipStatusCounts[mStatus] = (membershipStatusCounts[mStatus] || 0) + 1;

			if (m.osloVerificationReason && reasonCounts[m.osloVerificationReason] !== undefined) {
				reasonCounts[m.osloVerificationReason]++;
			}

			const mType = m.membershipType || "General";
			if (!typeMatrix[mType]) {
				typeMatrix[mType] = {
					total: 0,
					pending: 0,
					verified: 0,
					rejected: 0,
					follow_up_needed: 0,
					approvedMembership: 0,
					pendingMembership: 0,
					blockedMembership: 0,
				};
			}
			typeMatrix[mType].total++;
			typeMatrix[mType][brregStatus as "pending" | "verified" | "rejected" | "follow_up_needed"]++;
			if (mStatus === "approved") typeMatrix[mType].approvedMembership++;
			else if (mStatus === "blocked") typeMatrix[mType].blockedMembership++;
			else typeMatrix[mType].pendingMembership++;
		}

		// Year-by-year summary across all years
		const yearlySummary = availableYears.map((yr) => {
			const joinedInYear = allMembers.filter((m) => {
				if (!m.createdAt) return false;
				const d = new Date(m.createdAt);
				return !isNaN(d.getTime()) && d.getUTCFullYear() === yr;
			});
			const verified = joinedInYear.filter((m) => m.osloVerificationStatus === "verified").length;
			const followUp = joinedInYear.filter((m) => m.osloVerificationStatus === "follow_up_needed").length;
			const rejected = joinedInYear.filter((m) => m.osloVerificationStatus === "rejected").length;
			const pending = joinedInYear.filter(
				(m) => !m.osloVerificationStatus || m.osloVerificationStatus === "pending",
			).length;

			const typeCounts: Record<string, number> = {};
			for (const t of MEMBERSHIP_TYPES) typeCounts[t] = 0;
			const yearReasonCounts: Record<string, number> = {};
			for (const code of BRREG_REASON_CODES) yearReasonCounts[code] = 0;

			for (const m of joinedInYear) {
				const t = m.membershipType || "General";
				typeCounts[t] = (typeCounts[t] || 0) + 1;
				if (m.osloVerificationReason && yearReasonCounts[m.osloVerificationReason] !== undefined) {
					yearReasonCounts[m.osloVerificationReason]++;
				}
			}

			const yearBatches = batches.filter((b) => b.reportingYear === yr);
			const latestAppliedOrPreview = yearBatches.find((b) => b.status === "applied") || yearBatches[0] || null;

			return {
				year: yr,
				joinedCount: joinedInYear.length,
				verifiedCount: verified,
				pendingCount: pending,
				followUpCount: followUp,
				rejectedCount: rejected,
				typeCounts,
				reasonCounts: yearReasonCounts,
				batchCount: yearBatches.length,
				latestBatch: latestAppliedOrPreview
					? {
							_id: String(latestAppliedOrPreview._id),
							status: latestAppliedOrPreview.status,
							fileName: latestAppliedOrPreview.fileName,
							brregGyldigCount: latestAppliedOrPreview.brregGyldigCount ?? null,
							brregUtgattCount: latestAppliedOrPreview.brregUtgattCount ?? null,
							cleanCount: latestAppliedOrPreview.cleanCount ?? 0,
							flaggedCount: latestAppliedOrPreview.flaggedCount ?? 0,
							remarks: latestAppliedOrPreview.remarks || "",
							appliedAt: latestAppliedOrPreview.appliedAt || null,
							createdAt: latestAppliedOrPreview.createdAt,
						}
					: null,
			};
		});

		const pendingApprovalEmailCount = allMembers.filter(
			(m) =>
				m.pendingApprovalEmail === true &&
				m.membershipStatus === "approved" &&
				["Active", "Executive", "Advisor"].includes(m.membershipType),
		).length;

		const filteredBatches = selectedYear
			? batches.filter((b) => b.reportingYear === selectedYear)
			: batches;

		return NextResponse.json({
			success: true,
			selectedYear: selectedYear ?? "all",
			availableYears,
			totalMembers: membersInScope.length,
			brregCounts,
			membershipStatusCounts,
			reasonCounts,
			typeMatrix,
			yearlySummary,
			pendingApprovalEmailCount,
			batches: filteredBatches.map((b) => ({
				...b,
				_id: String(b._id),
			})),
		});
	} catch (error) {
		console.error("BRREG dashboard GET error:", error);
		return NextResponse.json(
			{ error: "Failed to load BRREG status dashboard" },
			{ status: 500 },
		);
	}
}

export async function PATCH(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const body = await request.json();
		const batchId = String(body?.batchId || "");
		if (!batchId) {
			return NextResponse.json({ error: "batchId is required" }, { status: 400 });
		}

		const update: Record<string, unknown> = {};
		if (typeof body?.remarks === "string") {
			update.remarks = body.remarks.trim();
		}
		if (body?.brregGyldigCount !== undefined) {
			update.brregGyldigCount =
				body.brregGyldigCount === null || body.brregGyldigCount === ""
					? null
					: Number(body.brregGyldigCount);
		}
		if (body?.brregUtgattCount !== undefined) {
			update.brregUtgattCount =
				body.brregUtgattCount === null || body.brregUtgattCount === ""
					? null
					: Number(body.brregUtgattCount);
		}

		const updated = await BrregVerificationBatch.findByIdAndUpdate(
			batchId,
			{ $set: update },
			{ new: true },
		).lean();

		if (!updated) {
			return NextResponse.json({ error: "Verification batch not found" }, { status: 404 });
		}

		return NextResponse.json({ success: true, batch: updated });
	} catch (error) {
		console.error("BRREG dashboard PATCH error:", error);
		return NextResponse.json(
			{ error: "Failed to update verification log" },
			{ status: 500 },
		);
	}
}
