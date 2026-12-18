import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import Membership from "@/models/Membership.Model";
import connectDB from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { canAccessMemberships } from "@/lib/roles";
import { performEventCheckIn } from "@/lib/attendanceCheckin";

export async function GET(
	request: NextRequest,
	context: { params: Promise<{ membershipNumber: string }> }
) {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		const { membershipNumber } = await context.params;
		if (!membershipNumber) {
			return NextResponse.json({ error: "Member identifier is required" }, { status: 400 });
		}

		await connectDB();

		let member = await Membership.findOne({ membershipId: membershipNumber });
		if (!member && mongoose.Types.ObjectId.isValid(membershipNumber)) {
			member = await Membership.findById(membershipNumber);
		}
		if (!member && /^\d{11}$/.test(membershipNumber) && canAccessMemberships(auth.session?.user?.role)) {
			member = await Membership.findOne({ personalNumber: membershipNumber });
		}

		if (!member) {
			return NextResponse.json(
				{
					valid: false,
					error: "Member not found",
					timestamp: new Date().toISOString(),
				},
				{ status: 404 }
			);
		}

		const isActive = member.membershipStatus === "approved";
		const issuedDate = new Date(member.createdAt);
		const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");

		return NextResponse.json({
			valid: isActive,
			member: {
				memberId: member._id,
				membershipNumber: member.membershipId || member._id.toString().slice(-6).toUpperCase(),
				fullName,
				email: member.email,
				phone: member.phone,
				city: member.city,
				membershipStatus: member.membershipStatus,
				issuedDate: issuedDate.toISOString().split("T")[0],
				photoUrl: member.profilePhoto || null,
			},
			organization: {
				name: "Pashupatinath Norway Temple",
				location: "Oslo, Norway",
				contact: "nepalihindusamfunn@gmail.com",
			},
			timestamp: new Date().toISOString(),
			checks: {
				isActive,
				isExpired: false,
				status: member.membershipStatus,
			},
		});
	} catch (error) {
		console.error("Verification error:", error);
		return NextResponse.json(
			{
				valid: false,
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
				timestamp: new Date().toISOString(),
			},
			{ status: 500 }
		);
	}
}

export async function POST(
	request: NextRequest,
	context: { params: Promise<{ membershipNumber: string }> }
) {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		const { membershipNumber } = await context.params;
		const { eventId, markedBy, notes, scannerName, scannerRole } = await request.json();

		if (!membershipNumber) {
			return NextResponse.json({ error: "Member identifier is required" }, { status: 400 });
		}

		if (!eventId) {
			return NextResponse.json({ error: "Event ID is required for attendance" }, { status: 400 });
		}

		await connectDB();

		const isObjectId = mongoose.Types.ObjectId.isValid(membershipNumber);
		const result = await performEventCheckIn(
			{
				eventId,
				memberId: isObjectId ? membershipNumber : undefined,
				membershipId: !isObjectId ? membershipNumber : undefined,
				personalNumber: !isObjectId && /^\d{11}$/.test(membershipNumber) ? membershipNumber : undefined,
			},
			{
				markedBy: markedBy || auth.session?.user?.id || "attendance-scanner",
				scannerName: scannerName || auth.session?.user?.name || auth.session?.user?.email || "Admin",
				scannerRole: scannerRole || auth.session?.user?.role || "admin",
				notes,
			}
		);

		return NextResponse.json(result.payload, { status: result.status });
	} catch (error) {
		console.error("Attendance marking error:", error);
		return NextResponse.json(
			{
				error: "Internal server error",
				details: error instanceof Error ? error.message : "Unknown error occurred",
			},
			{ status: 500 }
		);
	}
}
