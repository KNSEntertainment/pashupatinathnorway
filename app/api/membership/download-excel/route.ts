import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import Membership from "@/models/Membership.Model";
import AuditLog from "@/models/AuditLog.Model";
import connectDB from "@/lib/mongodb";
import { calculateAgeFromPersonalNumber, toCsv } from "@/lib/membership";

export async function GET(request: NextRequest) {
	let auditLog = null;

	try {
		await connectDB();

		// Check authentication and admin role
		const session = await getServerSession(authOptions);
		if (!session?.user || session.user.role !== "admin") {
			return NextResponse.json({ error: "Unauthorized. Admin access required." }, { status: 401 });
		}

		// Get query parameters for filtering
		const { searchParams } = new URL(request.url);
		const search = searchParams.get("search") || "";
		const statusFilter = searchParams.get("status") || "";
		const typeFilter = searchParams.get("type") || "";

		// Create initial audit log entry
		const userAgent = request.headers.get("user-agent") || "Unknown";
		const ipAddress = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "Unknown";

		auditLog = new AuditLog({
			action: "download_members_excel",
			user: {
				id: session.user.id,
				name: session.user.fullName,
				email: session.user.email,
				role: session.user.role,
			},
			details: {
				filters: {
					search,
					statusFilter,
					typeFilter,
				},
			},
			ipAddress,
			userAgent,
			status: "initiated",
		});

		await auditLog.save();

		// Fetch memberships with filters
		const query: {
			membershipStatus?: string;
			membershipType?: string;
			$or?: Array<{
				firstName?: { $regex: string; $options: string };
				lastName?: { $regex: string; $options: string };
				email?: { $regex: string; $options: string };
				phone?: { $regex: string; $options: string };
				personalNumber?: { $regex: string; $options: string };
			}>;
		} = {};

		if (statusFilter) {
			query.membershipStatus = statusFilter;
		}

		if (typeFilter) {
			query.membershipType = typeFilter;
		}

		const trimmedSearch = search.trim();
		if (trimmedSearch) {
			const escapedSearch = trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const compactDigits = trimmedSearch.replace(/\s+/g, "");
			const personalNumberPattern = /^\d+$/.test(compactDigits) ? compactDigits : escapedSearch;
			query.$or = [
				{ firstName: { $regex: escapedSearch, $options: "i" } },
				{ lastName: { $regex: escapedSearch, $options: "i" } },
				{ email: { $regex: escapedSearch, $options: "i" } },
				{ phone: { $regex: escapedSearch, $options: "i" } },
				{ personalNumber: { $regex: personalNumberPattern, $options: "i" } },
			];
		}

		const memberships = await Membership.find(query).sort({ createdAt: -1 });

		// Prepare data for Excel
		const excelData = memberships.map((member) => {
			const age = calculateAgeFromPersonalNumber(member.personalNumber || "");
			return {
				"First Name": member.firstName,
				"Middle Name": member.middleName || "",
				"Last Name": member.lastName,
				Email: member.email,
				Phone: member.phone,
				Address: member.address,
				City: member.city,
				"Postal Code": member.postalCode,
				Fylke: member.fylke || "",
				Kommune: member.kommune || "",
				"Personal Number": member.personalNumber,
				Gender: member.gender || "",
				"Membership Type": member.membershipType,
				"Membership Status": member.membershipStatus,
				Age: age !== null ? `${age} years` : "Unknown",
				"Registration Date": member.createdAt
					? new Date(member.createdAt).toLocaleDateString("en-US", {
							year: "numeric",
							month: "short",
							day: "numeric",
						})
					: "",
			};
		});

		// Generate filename with timestamp
		const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
		const filename = `members_${timestamp}.csv`;

		const buffer = Buffer.from(toCsv(excelData), "utf-8");

		// Update audit log with successful results
		await AuditLog.findByIdAndUpdate(auditLog._id, {
			status: "completed",
			"details.totalRows": memberships.length,
			"details.fileName": filename,
			"details.fileSize": buffer.length,
		});

		// Return CSV content from this legacy endpoint to avoid the vulnerable xlsx package.
		return new NextResponse(buffer, {
			headers: {
				"Content-Type": "text/csv;charset=utf-8;",
				"Content-Disposition": `attachment; filename="${filename}"`,
			},
		});
	} catch (error) {
		console.error("Download Excel error:", error);

		// Update audit log with error details if audit log exists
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

		return NextResponse.json({ error: "Internal server error during Excel download" }, { status: 500 });
	}
}
