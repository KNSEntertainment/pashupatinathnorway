import type { NextRequest } from "next/server";
import mongoose from "mongoose";
import AuditLog from "@/models/AuditLog.Model";
import User from "@/models/User.Model";
import { getClientIp } from "@/lib/requestSecurity";

interface AuditSessionLike {
	user?: {
		id?: string;
		email?: string | null;
		fullName?: string | null;
		role?: string | null;
	} | null;
}

export async function recordElectionAuditLog(params: {
	request: NextRequest;
	session: AuditSessionLike | null;
	action: string;
	status?: "initiated" | "completed" | "failed" | "partial_success";
	details?: {
		electionId?: string;
		electionTitle?: string;
		candidateId?: string;
		phase?: string;
		targetEmail?: string;
		memberName?: string;
		promotedCount?: number;
		archivedCount?: number;
		recordCount?: number;
		summary?: string;
	};
	errorMessage?: string;
}): Promise<void> {
	try {
		const { request, session, action, status = "completed", details, errorMessage } = params;
		const email = session?.user?.email?.trim().toLowerCase() || "";
		let userId: mongoose.Types.ObjectId | null = null;
		let userName = session?.user?.fullName || email || "Admin";
		let userRole = session?.user?.role || "admin";

		if (session?.user?.id && mongoose.Types.ObjectId.isValid(session.user.id)) {
			userId = new mongoose.Types.ObjectId(session.user.id);
		} else if (email) {
			const dbUser = await User.findOne({ email }).select("_id fullName role").lean<{
				_id: mongoose.Types.ObjectId;
				fullName?: string;
				role?: string;
			} | null>();
			if (dbUser) {
				userId = dbUser._id;
				userName = dbUser.fullName || userName;
				userRole = dbUser.role || userRole;
			}
		}

		if (!userId) return;

		await AuditLog.create({
			action,
			user: {
				id: userId,
				name: userName,
				email: email || "admin@nepalihindu.no",
				role: userRole,
			},
			details: details || {},
			ipAddress: getClientIp(request),
			userAgent: request.headers.get("user-agent") || "",
			status,
			...(errorMessage ? { errorMessage } : {}),
		});
	} catch (err) {
		console.error("Failed to record election audit log:", err);
	}
}
