import { NextRequest, NextResponse } from "next/server";
import Membership from "@/models/Membership.Model";
import AuditLog from "@/models/AuditLog.Model";
import connectDB from "@/lib/mongodb";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import {
	ExportableMemberDoc,
	buildMemberExportMongoQuery,
	formatMemberExportRows,
	parseMemberExportFilters,
	toCsv,
} from "@/lib/membership";
import {
	EXPORT_VERIFICATION_HEADER,
	consumeExportGrant,
	getRequestMetadata,
	recordExportAuditEvent,
	resolveAdminVerificationActor,
} from "@/lib/membership/exportVerification";

export async function GET(request: NextRequest) {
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
			allowedTypes: ["download_members_csv"],
		});

		if (!grant) {
			await recordExportAuditEvent({
				action: "download_members_csv",
				actor,
				status: "failed",
				ipAddress,
				userAgent,
				details: {
					summary: "Blocked CSV download attempt without valid OTP verification grant",
				},
				errorMessage: "Missing, expired, or already-used OTP verification token",
			});
			return NextResponse.json(
				{
					error: "Reason and mobile OTP verification are required before downloading membership data.",
					requiresVerification: true,
				},
				{ status: 403 },
			);
		}

		await connectDB();

		const { searchParams } = new URL(request.url);
		const filters = parseMemberExportFilters(searchParams);

		auditLog = new AuditLog({
			action: "download_members_csv",
			user: {
				id: actor.id,
				name: actor.name,
				email: actor.email,
				role: actor.role,
			},
			details: {
				reason: grant.reason,
				verifiedPhoneMasked: grant.verifiedPhoneMasked,
				otpVerifiedAt: grant.otpVerifiedAt,
				exportGrantId: grant._id,
				exportType: grant.exportType,
				filters: {
					search: filters.search,
					statusFilter: filters.statusFilter,
					typeFilter: filters.typeFilter,
					osloStatusFilter: filters.osloStatusFilter,
					brregReasonFilter: filters.brregReasonFilter,
					yearFilter: filters.yearFilter,
					exportPreset: filters.exportPreset,
				},
			},
			ipAddress,
			userAgent,
			status: "initiated",
		});

		await auditLog.save();

		const query = buildMemberExportMongoQuery(filters);
		const memberships = await Membership.find(query).sort({ createdAt: -1 }).lean();

		const csvData = formatMemberExportRows(memberships as ExportableMemberDoc[], filters.exportPreset);
		const csvContent = "\uFEFF" + toCsv(csvData);
		const buffer = Buffer.from(csvContent, "utf-8");

		const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
		const prefix =
			filters.osloStatusFilter === "follow_up_needed"
				? "members_followup_needed"
				: filters.osloStatusFilter === "needs_action"
					? "members_brreg_action_needed"
					: filters.exportPreset === "brreg_submission"
						? `brreg_submission_${filters.yearFilter || "all"}`
						: "members";
		const filename = `${prefix}_${timestamp}.csv`;

		await AuditLog.findByIdAndUpdate(auditLog._id, {
			status: "completed",
			"details.totalRows": memberships.length,
			"details.fileName": filename,
			"details.fileSize": buffer.length,
		});

		return new NextResponse(buffer, {
			headers: {
				"Content-Type": "text/csv;charset=utf-8;",
				"Content-Disposition": `attachment; filename="${filename}"`,
				"Cache-Control": "no-store, no-cache, must-revalidate, private",
				Pragma: "no-cache",
			},
		});
	} catch (error) {
		console.error("Download CSV error:", error);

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

		return NextResponse.json({ error: "Internal server error during CSV download" }, { status: 500 });
	}
}
