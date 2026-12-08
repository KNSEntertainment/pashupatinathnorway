import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessMemberships } from "@/lib/roles";
import Membership from "@/models/Membership.Model";
import AuditLog from "@/models/AuditLog.Model";
import connectDB from "@/lib/mongodb";
import {
	ExportableMemberDoc,
	buildMemberExportMongoQuery,
	formatMemberExportRows,
	parseMemberExportFilters,
	toCsv,
} from "@/lib/membership";

export async function GET(request: NextRequest) {
	let auditLog = null;

	try {
		await connectDB();

		const session = await getServerSession(authOptions);
		if (!session?.user || !canAccessMemberships(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized. Full admin access required." }, { status: session?.user ? 403 : 401 });
		}

		const { searchParams } = new URL(request.url);
		const filters = parseMemberExportFilters(searchParams);

		const userAgent = request.headers.get("user-agent") || "Unknown";
		const ipAddress =
			request.headers.get("x-forwarded-for") ||
			request.headers.get("x-real-ip") ||
			"Unknown";

		auditLog = new AuditLog({
			action: "download_members_csv",
			user: {
				id: session.user.id,
				name: session.user.fullName,
				email: session.user.email,
				role: session.user.role,
			},
			details: {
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
