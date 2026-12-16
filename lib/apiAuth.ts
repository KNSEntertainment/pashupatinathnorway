import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import {
	canAccessAttendance,
	canAccessBookingsAndPujaris,
	canAccessCommunication,
	canAccessFinancials,
	canAccessMemberships,
	canAccessWebContent,
	hasAdminAccess,
	isDashboardStaff,
} from "@/lib/roles";

async function requireRoleCheck(predicate: (role?: string | null) => boolean, message: string) {
	const session = await getServerSession(authOptions);

	if (!session?.user || !predicate(session.user.role)) {
		return {
			session,
			response: NextResponse.json({ error: message }, { status: session?.user ? 403 : 401 }),
		};
	}

	return { session, response: null };
}

export async function requireAdmin() {
	const session = await getServerSession(authOptions);

	if (!session?.user || !hasAdminAccess(session.user.role)) {
		return {
			session,
			response: NextResponse.json({ error: "Unauthorized. Admin access required." }, { status: 401 }),
		};
	}

	return { session, response: null };
}

export function requireFinancialsAccess() {
	return requireRoleCheck(canAccessFinancials, "Unauthorized. Financial access required.");
}

export function requireBookingsAccess() {
	return requireRoleCheck(canAccessBookingsAndPujaris, "Unauthorized. Booking management access required.");
}

export function requireCommunicationAccess() {
	return requireRoleCheck(canAccessCommunication, "Unauthorized. Communication access required.");
}

export function requireWebContentAccess() {
	return requireRoleCheck(canAccessWebContent, "Unauthorized. Web content access required.");
}

export function requireDashboardStaff() {
	return requireRoleCheck(isDashboardStaff, "Unauthorized. Dashboard staff access required.");
}

export function requireAttendanceAccess() {
	return requireRoleCheck(canAccessAttendance, "Unauthorized. Attendance access required.");
}

export async function requireMembershipAdmin() {
	const session = await getServerSession(authOptions);

	if (!session?.user || !canAccessMemberships(session.user.role)) {
		return {
			session,
			response: NextResponse.json(
				{ error: "Unauthorized. Full admin access required for membership management." },
				{ status: session?.user ? 403 : 401 },
			),
		};
	}

	return { session, response: null };
}

export async function requireAuthenticatedMember() {
	const session = await getServerSession(authOptions);

	if (!session?.user?.email) {
		return {
			session,
			response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
		};
	}

	return { session, response: null };
}

export async function requireAdminOrExecutive() {
	const session = await getServerSession(authOptions);

	if (!session?.user?.email) {
		return {
			session,
			response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
		};
	}

	if (canAccessFinancials(session.user.role)) {
		return { session, response: null };
	}

	await connectDB();
	const membership = await Membership.findOne({
		email: session.user.email,
		membershipStatus: "approved",
		membershipType: "Executive",
	}).select("_id");

	if (!membership) {
		return {
			session,
			response: NextResponse.json({ error: "Unauthorized. Executive access required." }, { status: 403 }),
		};
	}

	return { session, response: null };
}
