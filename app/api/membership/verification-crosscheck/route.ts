import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessMemberships } from "@/lib/roles";
import Membership from "@/models/Membership.Model";
import AuditLog from "@/models/AuditLog.Model";
import BrregVerificationBatch from "@/models/BrregVerificationBatch.Model";
import connectDB from "@/lib/mongodb";
import {
	BrregScopeMode,
	BrregVerificationScope,
	MISSING_FODSELSNUMMER_COLUMN_ERROR,
	getReportingPeriodBounds,
	parseBrregExceptionCsv,
	partitionBrregCrosscheckMembers,
	reconcileBrregCounts,
} from "@/lib/membership";

function parseOptionalNonNegInt(value: FormDataEntryValue | null): number | null {
	if (value === null || value === undefined) return null;
	const str = String(value).trim();
	if (!str) return null;
	const num = Number(str);
	if (!Number.isInteger(num) || num < 0) return null;
	return num;
}

export async function POST(request: NextRequest) {
	let auditLog = null;

	try {
		await connectDB();

		const session = await getServerSession(authOptions);
		if (!session?.user || !canAccessMemberships(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized. Full admin access required." }, { status: session?.user ? 403 : 401 });
		}

		const formData = await request.formData();
		const file = formData.get("file") as File;

		const rawScope = String(formData.get("scope") || "all_non_blocked");
		const verificationScope: BrregVerificationScope =
			rawScope === "unverified_only"
				? "unverified_only"
				: rawScope === "unverified_and_followup"
					? "unverified_and_followup"
					: "all_non_blocked";

		const rawScopeMode = String(formData.get("scopeMode") || "joined_in_year");
		const scopeMode: BrregScopeMode =
			rawScopeMode === "cumulative_until_cutoff"
				? "cumulative_until_cutoff"
				: rawScopeMode === "custom_range"
					? "custom_range"
					: "joined_in_year";

		const rawYear = Number(formData.get("reportingYear"));
		const reportingYear =
			Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100
				? rawYear
				: new Date().getFullYear() - 1;

		const customStart = formData.get("periodStart") ? String(formData.get("periodStart")) : null;
		const customEnd = formData.get("periodEnd") ? String(formData.get("periodEnd")) : null;
		const { periodStart, periodEnd } = getReportingPeriodBounds(
			reportingYear,
			scopeMode,
			customStart,
			customEnd,
		);

		const brregGyldigCount = parseOptionalNonNegInt(formData.get("brregGyldigCount"));
		const brregUtgattCount = parseOptionalNonNegInt(formData.get("brregUtgattCount"));
		const remarks = String(formData.get("remarks") || "").trim();

		if (!file) {
			return NextResponse.json({ error: "No file provided" }, { status: 400 });
		}

		if (!file.name.toLowerCase().endsWith(".csv")) {
			return NextResponse.json({ error: "Only CSV files are allowed" }, { status: 400 });
		}

		const userAgent = request.headers.get("user-agent") || "Unknown";
		const ipAddress =
			request.headers.get("x-forwarded-for") ||
			request.headers.get("x-real-ip") ||
			"Unknown";

		auditLog = new AuditLog({
			action: "crosscheck_personal_numbers",
			user: {
				id: session.user.id,
				name: session.user.fullName || session.user.name || "Admin",
				email: session.user.email,
				role: session.user.role,
			},
			details: {
				fileName: file.name,
				fileSize: file.size,
				scope: verificationScope,
				scopeMode,
				year: reportingYear,
			},
			ipAddress,
			userAgent,
			status: "initiated",
		});

		await auditLog.save();

		const text = await file.text();
		const parsed = parseBrregExceptionCsv(text);

		if (!parsed.hasFodselsnummerColumn) {
			await AuditLog.findByIdAndUpdate(auditLog._id, {
				status: "failed",
				errorMessage: MISSING_FODSELSNUMMER_COLUMN_ERROR,
			});

			return NextResponse.json(
				{ error: MISSING_FODSELSNUMMER_COLUMN_ERROR },
				{ status: 400 },
			);
		}

		if (parsed.entries.length === 0 && parsed.malformedEntries.length === 0) {
			await AuditLog.findByIdAndUpdate(auditLog._id, {
				status: "failed",
				errorMessage: "CSV file is empty or contains no personal numbers",
			});

			return NextResponse.json(
				{ error: "CSV file is empty or contains no personal numbers" },
				{ status: 400 },
			);
		}

		// Load all members so partitionBrregCrosscheckMembers can cleanly classify in-scope vs post-cutoff vs blocked
		const allMembers = await Membership.find({})
			.select(
				"firstName lastName personalNumber email membershipType membershipStatus osloVerificationStatus osloVerificationReason osloVerificationNote createdAt",
			)
			.lean();

		const partition = partitionBrregCrosscheckMembers(
			allMembers.map((m) => ({
				_id: m._id,
				firstName: m.firstName,
				lastName: m.lastName,
				personalNumber: m.personalNumber,
				email: m.email,
				membershipType: m.membershipType,
				membershipStatus: m.membershipStatus,
				osloVerificationStatus: m.osloVerificationStatus,
				osloVerificationReason: m.osloVerificationReason,
				osloVerificationNote: m.osloVerificationNote,
				createdAt: m.createdAt,
			})),
			parsed.entries,
			{
				periodStart,
				periodEnd,
				verificationScope,
				allMembersForLookup: allMembers.map((m) => ({
					_id: m._id,
					firstName: m.firstName,
					lastName: m.lastName,
					personalNumber: m.personalNumber,
					email: m.email,
					membershipType: m.membershipType,
					membershipStatus: m.membershipStatus,
					osloVerificationStatus: m.osloVerificationStatus,
					createdAt: m.createdAt,
				})),
			},
		);

		if (partition.totalScopedMembers === 0) {
			await AuditLog.findByIdAndUpdate(auditLog._id, {
				status: "failed",
				errorMessage: `No eligible members found in ${reportingYear} scope`,
			});

			return NextResponse.json(
				{ error: `No eligible members found in the selected ${reportingYear} date/status scope` },
				{ status: 404 },
			);
		}

		const reconciliation = reconcileBrregCounts({
			cleanCount: partition.cleanCount,
			flaggedInScopeCount: partition.flaggedCount,
			totalCsvEntries: parsed.entries.length,
			brregGyldigCount: brregGyldigCount ?? partition.cleanCount,
			brregUtgattCount: brregUtgattCount ?? partition.flaggedCount,
		});

		const batch = await BrregVerificationBatch.create({
			reportingYear,
			scopeMode,
			verificationScope,
			periodStart,
			periodEnd,
			fileName: file.name,
			fileSize: file.size,
			brregGyldigCount: brregGyldigCount ?? partition.cleanCount,
			brregUtgattCount: brregUtgattCount ?? partition.flaggedCount,
			totalInScope: partition.totalScopedMembers,
			excludedAfterCutoffCount: partition.excludedAfterCutoffCount,
			excludedBeforeStartCount: partition.excludedBeforeStartCount,
			excludedAlreadyVerifiedCount: partition.excludedAlreadyVerifiedCount,
			cleanCount: partition.cleanCount,
			flaggedCount: partition.flaggedCount,
			flaggedAdultsCount: partition.flaggedSummary.adultCount,
			flaggedChildrenCount: partition.flaggedSummary.childrenCount,
			unmatchedCsvCount: partition.unmatchedCsvEntries.length,
			outOfScopeCsvCount: partition.outOfScopeCsvEntries.length,
			malformedCsvCount: parsed.malformedEntries.length,
			reasonCounts: partition.reasonCounts,
			status: "previewed",
			remarks,
			performedBy: {
				id: session.user.id,
				name: session.user.fullName || session.user.name || "Admin",
				email: session.user.email,
			},
			flaggedSnapshot: partition.flaggedList.map((item) => ({
				memberId: item._id,
				firstName: item.firstName,
				lastName: item.lastName,
				email: item.email,
				personalNumber: item.personalNumber,
				membershipType: item.membershipType,
				reasonCode: item.reasonCode,
				rawStatus: item.rawStatus,
				additionalInfo: item.additionalInfo,
				replacementPersonalNumber: item.replacementPersonalNumber || "",
				appliedStatus: "",
				remark: item.reason,
			})),
			unmatchedSnapshot: partition.unmatchedCsvEntries.map((entry) => ({
				personalNumber: entry.personalNumber,
				rawStatus: entry.rawStatus,
				additionalInfo: entry.additionalInfo,
				reasonCode: entry.reasonCode,
				reason: entry.reason,
			})),
		});

		const results = {
			batchId: String(batch._id),
			reportingYear,
			scopeMode,
			periodStart: periodStart ? periodStart.toISOString() : null,
			periodEnd: periodEnd ? periodEnd.toISOString() : null,
			...partition,
			malformedCsvEntries: parsed.malformedEntries,
			hasHeaderRow: parsed.hasHeaderRow,
			hasReasonColumn: parsed.hasReasonColumn,
			hasAdditionalInfoColumn: parsed.hasAdditionalInfoColumn,
			totalCsvEntries: parsed.entries.length,
			reconciliation,
			remarks,
			scope: verificationScope,
		};

		await AuditLog.findByIdAndUpdate(auditLog._id, {
			status: "completed",
			"details.totalRows": partition.totalScopedMembers,
			"details.validRows": partition.cleanCount,
			"details.flaggedCount": partition.flaggedCount,
			"details.flaggedChildrenCount": partition.flaggedSummary.childrenCount,
			"details.unmatchedCsvCount": partition.unmatchedCsvEntries.length,
			"details.malformedCsvCount": parsed.malformedEntries.length,
			"details.verificationFileRows": parsed.entries.length + parsed.malformedEntries.length,
		});

		return NextResponse.json({
			success: true,
			results,
			message: `Year ${reportingYear} crosscheck ready: ${partition.flaggedCount} flagged, ${partition.cleanCount} clean out of ${partition.totalScopedMembers} in scope (${partition.excludedAfterCutoffCount} post-cutoff members safely excluded).`,
		});
	} catch (error) {
		console.error("Verification crosscheck error:", error);

		try {
			if (auditLog && auditLog._id) {
				await AuditLog.findByIdAndUpdate(auditLog._id, {
					status: "failed",
					errorMessage: error instanceof Error ? error.message : "Unknown error",
				});
			}
		} catch (auditError) {
			console.error("Failed to update audit log:", auditError);
		}

		return NextResponse.json(
			{ error: "Internal server error during verification crosscheck" },
			{ status: 500 },
		);
	}
}
