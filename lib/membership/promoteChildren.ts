import Membership from "@/models/Membership.Model";
import { sendAge15PromotionEmail } from "@/lib/email";
import { calculateAgeFromPersonalNumber, isAdultAge, isChildAge } from "./age";
import { createPasswordSetupToken } from "./rules";

export interface PromoteChildrenResult {
	checked: number;
	promotedToActive: number;
	promotedToGeneral: number;
	emailsSent: number;
	emailsFailed: number;
}

/**
 * Finds all non-blocked Children members who have reached age 15+,
 * promotes them to Active (if BRREG-verified) or General (if unverified),
 * and sends a one-time promotion email asking them to set up their email & password.
 */
export async function promoteAgedOutChildren(options: { sendEmails?: boolean; referenceDate?: Date } = {}): Promise<PromoteChildrenResult> {
	const { sendEmails = true, referenceDate = new Date() } = options;

	const childrenMembers = await Membership.find({
		membershipType: "Children",
		membershipStatus: { $ne: "blocked" },
		personalNumber: { $exists: true, $ne: "" },
	}).select(
		"firstName middleName lastName email membershipId personalNumber membershipType membershipStatus osloVerificationStatus generalMemberSince activeMemberSince age16PromotionEmailSentAt",
	);

	let promotedToActive = 0;
	let promotedToGeneral = 0;
	let emailsSent = 0;
	let emailsFailed = 0;

	for (const member of childrenMembers) {
		const age = calculateAgeFromPersonalNumber(member.personalNumber, referenceDate);
		if (!isAdultAge(age)) {
			continue;
		}

		const now = new Date();
		const isVerified = member.osloVerificationStatus === "verified";
		const promotedTo: "Active" | "General" = isVerified ? "Active" : "General";

		const updateFields: Record<string, unknown> = {
			membershipType: promotedTo,
			membershipStatus: isVerified ? "approved" : "pending",
		};

		if (!member.generalMemberSince) {
			updateFields.generalMemberSince = now;
		}

		let setupToken: string | undefined;
		let requiresEmailSetup = false;

		if (promotedTo === "Active") {
			if (!member.activeMemberSince) {
				updateFields.activeMemberSince = now;
			}
			const created = createPasswordSetupToken(24 * 7); // 7 days for age-15 onboarding
			setupToken = created.token;
			updateFields.passwordSetupToken = created.token;
			updateFields.passwordSetupTokenExpiry = created.expiry;

			if (member.email) {
				const escapedEmail = member.email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
				const sharedWithAnother = await Membership.exists({
					_id: { $ne: member._id },
					membershipType: { $ne: "Children" },
					email: { $regex: `^${escapedEmail}$`, $options: "i" },
				});
				requiresEmailSetup = Boolean(sharedWithAnother);
			}
		}

		await Membership.updateOne({ _id: member._id }, { $set: updateFields });

		if (promotedTo === "Active") {
			promotedToActive++;
		} else {
			promotedToGeneral++;
		}

		// Note: keep existing DB field `age16PromotionEmailSentAt` for backward compatibility
		if (sendEmails && member.email && !member.age16PromotionEmailSentAt) {
			const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");
			try {
				await sendAge15PromotionEmail({
					name: fullName,
					email: member.email,
					membershipId: member.membershipId,
					promotedTo,
					setupToken,
					requiresEmailSetup,
				});
				await Membership.updateOne(
					{ _id: member._id },
					{ $set: { age16PromotionEmailSentAt: new Date() } },
				);
				emailsSent++;
			} catch (error) {
				console.error(`Failed to send age-15 promotion email to ${member.email}:`, error);
				emailsFailed++;
			}
		}
	}

	return {
		checked: childrenMembers.length,
		promotedToActive,
		promotedToGeneral,
		emailsSent,
		emailsFailed,
	};
}

/**
 * Idempotent helper to convert existing under-15 non-blocked members (e.g. legacy General/pending)
 * into Children membership (approved, no login) without sending bulk emails.
 */
export async function migrateUnder15ToChildren(options: { dryRun?: boolean; referenceDate?: Date } = {}) {
	const { dryRun = false, referenceDate = new Date() } = options;

	const candidates = await Membership.find({
		membershipType: { $ne: "Children" },
		membershipStatus: { $ne: "blocked" },
		personalNumber: { $exists: true, $ne: "" },
	}).select("_id membershipId membershipType membershipStatus personalNumber");

	const toMigrateIds: unknown[] = [];

	for (const member of candidates) {
		const age = calculateAgeFromPersonalNumber(member.personalNumber, referenceDate);
		if (isChildAge(age)) {
			toMigrateIds.push(member._id);
		}
	}

	let modifiedCount = 0;
	if (!dryRun && toMigrateIds.length > 0) {
		const res = await Membership.updateMany(
			{ _id: { $in: toMigrateIds } },
			{
				$set: {
					membershipType: "Children",
					membershipStatus: "approved",
				},
			},
		);
		modifiedCount = res.modifiedCount;
	}

	return {
		scanned: candidates.length,
		matchedUnder15: toMigrateIds.length,
		modifiedCount: dryRun ? 0 : modifiedCount,
		dryRun,
	};
}
