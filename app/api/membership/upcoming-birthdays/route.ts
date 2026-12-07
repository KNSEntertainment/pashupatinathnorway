import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { findUpcomingBirthdayMembers } from "@/lib/membership";
import { requireAdmin } from "@/lib/apiAuth";

export const dynamic = "force-dynamic";

const MEMBER_SELECT_FIELDS =
	"firstName middleName lastName email phone personalNumber profilePhoto membershipType membershipStatus lastBirthdayEmailYear lastBirthdayEmailSentAt";

export async function GET() {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const members = await Membership.find({
			membershipStatus: { $ne: "blocked" },
			personalNumber: { $exists: true, $ne: "" },
		}).select(MEMBER_SELECT_FIELDS);

		const { date, upcomingBirthdays, skippedInvalidPersonalNumber, skippedOutsideWindow } =
			findUpcomingBirthdayMembers(members, { windowDays: 30 });

		console.log(
			`Total members: ${members.length}, Invalid personal numbers: ${skippedInvalidPersonalNumber}, Skipped (outside 30 days): ${skippedOutsideWindow}, Upcoming/today birthdays: ${upcomingBirthdays.length}`,
		);

		return NextResponse.json({
			success: true,
			date,
			data: upcomingBirthdays,
			count: upcomingBirthdays.length,
		});
	} catch (error) {
		console.error("Error fetching upcoming birthdays:", error);
		return NextResponse.json(
			{ error: "Failed to fetch upcoming birthdays" },
			{ status: 500 },
		);
	}
}
