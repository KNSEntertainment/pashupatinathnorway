import { NextRequest, NextResponse } from "next/server";
import connectMongoDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { requireAttendanceAccess } from "@/lib/apiAuth";

export async function GET(request: NextRequest) {
	try {
		const auth = await requireAttendanceAccess();
		if (auth.response) return auth.response;

		const { searchParams } = new URL(request.url);
		const query = searchParams.get("query");

		if (!query || query.trim() === "") {
			return NextResponse.json({ members: [] });
		}

		await connectMongoDB();

		// Escape regex special characters to prevent ReDoS and wildcard dumps
		const escapedQuery = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const searchRegex = new RegExp(escapedQuery, "i");

		const members = await Membership.find({
			$or: [
				{ firstName: searchRegex },
				{ lastName: searchRegex },
				{ fullName: searchRegex },
				{ email: searchRegex },
				{ phone: searchRegex },
				{ membershipId: searchRegex },
			],
			membershipStatus: "approved",
		})
			.select("firstName middleName lastName fullName email phone membershipId membershipStatus createdAt")
			.limit(20)
			.sort({ firstName: 1, lastName: 1 });

		const formattedMembers = members.map((member) => ({
			_id: member._id.toString(),
			membershipId: member.membershipId,
			fullName:
				member.fullName ||
				[member.firstName, member.middleName, member.lastName].filter(Boolean).join(" "),
			email: member.email,
			phone: member.phone,
			membershipStatus: member.membershipStatus,
			createdAt: member.createdAt,
		}));

		return NextResponse.json({
			success: true,
			members: formattedMembers,
		});
	} catch (error) {
		console.error("Error searching members:", error);
		return NextResponse.json(
			{
				success: false,
				error: "Failed to search members",
			},
			{ status: 500 }
		);
	}
}
