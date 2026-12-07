import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { sendBirthdayWishEmail } from "@/lib/email";
import { requireAdmin } from "@/lib/apiAuth";
import {
	buildBirthdayEligibleMemberQuery,
	findTodaysBirthdayMembers,
	getOsloDateParts,
} from "@/lib/membership";

export const dynamic = "force-dynamic";

const MEMBER_SELECT_FIELDS =
	"firstName middleName lastName email phone personalNumber membershipType membershipStatus lastBirthdayEmailYear lastBirthdayEmailSentAt";

export async function POST(request: Request) {
	try {
		const cronSecret = request.headers.get("x-cron-secret");
		const envCronSecret = process.env.CRON_SECRET;
		const isValidCron = cronSecret && envCronSecret && cronSecret === envCronSecret;

		if (!isValidCron) {
			console.warn("Cron secret mismatch or missing. Falling back to admin auth.", {
				hasCronHeader: !!cronSecret,
				hasEnvSecret: !!envCronSecret,
			});
			const auth = await requireAdmin();
			if (auth.response) return auth.response;
		}

		await connectDB();

		console.log("Starting daily birthday wish process...");

		// Get all non-blocked registered members irrespective of membership type
		// (Children, General, Active, Executive, Advisor; both approved and pending)
		const members = await Membership.find(buildBirthdayEligibleMemberQuery()).select(MEMBER_SELECT_FIELDS);

		console.log(`Found ${members.length} registered members to check`);

		const { date: today, birthdayMembers, skippedInvalidPersonalNumber, skippedMissingEmail } =
			findTodaysBirthdayMembers(members);

		console.log(`Processing birthday wishes for: ${today}`);
		if (skippedInvalidPersonalNumber > 0 || skippedMissingEmail > 0) {
			console.log(
				`Skipped ${skippedInvalidPersonalNumber} with invalid personal number and ${skippedMissingEmail} with missing email`,
			);
		}
		console.log(`Found ${birthdayMembers.length} members with birthdays today`);

		if (birthdayMembers.length === 0) {
			return NextResponse.json({
				success: true,
				message: "No birthdays today",
				date: today,
				processed: 0,
				results: [],
			});
		}

		const emailResults = [];
		const { year: osloYear } = getOsloDateParts();

		// Send birthday wishes to all members with birthdays today
		for (const member of birthdayMembers) {
			if (member.birthdayWishSent) {
				emailResults.push({
					memberId: member._id,
					name: member.fullName,
					email: member.email,
					membershipType: member.membershipType,
					membershipStatus: member.membershipStatus,
					status: "skipped",
					message: `Birthday wish already sent for ${osloYear}`,
				});
				continue;
			}

			try {
				await sendBirthdayWishEmail({
					name: member.fullName,
					email: member.email,
					age: member.age,
				});

				const sentAt = new Date();
				await Membership.findByIdAndUpdate(member._id, {
					lastBirthdayEmailYear: osloYear,
					lastBirthdayEmailSentAt: sentAt,
				});

				emailResults.push({
					memberId: member._id,
					name: member.fullName,
					email: member.email,
					membershipType: member.membershipType,
					membershipStatus: member.membershipStatus,
					status: "success",
					message: "Birthday wish sent successfully",
					sentAt: sentAt.toISOString(),
				});

				console.log(`✅ Birthday wish sent to ${member.fullName} (${member.email})`);

				// Add a small delay between emails to stay within Resend's 2 req/sec rate limit
				await new Promise((resolve) => setTimeout(resolve, 1000));
			} catch (emailError) {
				console.error(`❌ Failed to send birthday wish to ${member.fullName}:`, emailError);

				emailResults.push({
					memberId: member._id,
					name: member.fullName,
					email: member.email,
					membershipType: member.membershipType,
					membershipStatus: member.membershipStatus,
					status: "error",
					message: emailError instanceof Error ? emailError.message : "Unknown error",
				});
			}
		}

		const successfulEmails = emailResults.filter((r) => r.status === "success").length;
		const skippedEmails = emailResults.filter((r) => r.status === "skipped").length;
		const failedEmails = emailResults.filter((r) => r.status === "error").length;

		console.log(
			`Daily birthday wish process completed: ${successfulEmails} successful, ${skippedEmails} skipped, ${failedEmails} failed`,
		);

		return NextResponse.json({
			success: true,
			message: `Processed ${birthdayMembers.length} birthdays today`,
			date: today,
			processed: birthdayMembers.length,
			successful: successfulEmails,
			skipped: skippedEmails,
			failed: failedEmails,
			results: emailResults,
		});
	} catch (error) {
		console.error("Error in daily birthday wish process:", error);
		return NextResponse.json(
			{
				error: "Failed to process daily birthday wishes",
				details: error instanceof Error ? error.message : "Unknown error",
			},
			{ status: 500 },
		);
	}
}

// GET method for testing/logging (admin only)
export async function GET() {
	try {
		const auth = await requireAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const members = await Membership.find(buildBirthdayEligibleMemberQuery()).select(MEMBER_SELECT_FIELDS);
		const { date, birthdayMembers } = findTodaysBirthdayMembers(members);

		return NextResponse.json({
			success: true,
			date,
			birthdayCount: birthdayMembers.length,
			birthdayMembers,
		});
	} catch (error) {
		console.error("Error checking today's birthdays:", error);
		return NextResponse.json({ error: "Failed to check today's birthdays" }, { status: 500 });
	}
}
