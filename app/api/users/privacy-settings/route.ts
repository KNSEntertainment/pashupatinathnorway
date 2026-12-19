import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { findPortalMemberByEmail } from "@/lib/data/members";

export async function GET() {
	try {
		const session = await getServerSession(authOptions);

		if (!session?.user?.email) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		await connectDB();

		const member = await findPortalMemberByEmail(session.user.email.trim().toLowerCase());
		if (!member) {
			return NextResponse.json({ error: "Member not found" }, { status: 404 });
		}

		return NextResponse.json({
			permissionPhotos: Boolean(member.permissionPhotos),
			permissionPhone: Boolean(member.permissionPhone),
			permissionEmail: Boolean(member.permissionEmail),
		});
	} catch (error) {
		console.error("Error fetching privacy settings:", error);
		return NextResponse.json({ error: "Internal server error" }, { status: 500 });
	}
}

export async function PATCH(request: NextRequest) {
	try {
		const session = await getServerSession(authOptions);

		if (!session?.user?.email) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { permissionPhotos, permissionPhone, permissionEmail } = await request.json();

		if (
			typeof permissionPhotos !== "boolean" ||
			typeof permissionPhone !== "boolean" ||
			typeof permissionEmail !== "boolean"
		) {
			return NextResponse.json(
				{ error: "Invalid input. All fields must be boolean values." },
				{ status: 400 },
			);
		}

		await connectDB();

		const existingMember = await findPortalMemberByEmail(session.user.email.trim().toLowerCase());
		if (!existingMember) {
			return NextResponse.json({ error: "Member not found" }, { status: 404 });
		}

		const member = await Membership.findByIdAndUpdate(
			existingMember._id,
			{
				$set: {
					permissionPhotos,
					permissionPhone,
					permissionEmail,
				},
			},
			{ new: true },
		);

		if (!member) {
			return NextResponse.json({ error: "Member not found" }, { status: 404 });
		}

		return NextResponse.json({
			message: "Privacy settings updated successfully",
			permissionPhotos: Boolean(member.permissionPhotos),
			permissionPhone: Boolean(member.permissionPhone),
			permissionEmail: Boolean(member.permissionEmail),
		});
	} catch (error) {
		console.error("Error updating privacy settings:", error);
		return NextResponse.json({ error: "Internal server error" }, { status: 500 });
	}
}
