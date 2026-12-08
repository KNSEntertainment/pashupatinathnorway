import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { migrateUnder15ToChildren, promoteAgedOutChildren } from "@/lib/membership/promoteChildren";

export async function POST(request: Request) {
	try {
		const cronSecret = request.headers.get("x-cron-secret");
		const envCronSecret = process.env.CRON_SECRET;
		const isValidCron = cronSecret && envCronSecret && cronSecret === envCronSecret;

		if (!isValidCron) {
			const auth = await requireMembershipAdmin();
			if (auth.response) return auth.response;
		}

		await connectDB();

		const body = await request.json().catch(() => ({}));
		const includeMigration = Boolean(body?.migrateUnder15 ?? body?.migrateUnder16);

		const promotionResult = await promoteAgedOutChildren({ sendEmails: true });
		const migrationResult = includeMigration
			? await migrateUnder15ToChildren({ dryRun: Boolean(body?.dryRun) })
			: null;

		return NextResponse.json({
			success: true,
			promotionResult,
			...(migrationResult ? { migrationResult } : {}),
		});
	} catch (error) {
		console.error("Error in promote-aged-out-children route:", error);
		return NextResponse.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Failed to promote aged-out children",
			},
			{ status: 500 },
		);
	}
}
