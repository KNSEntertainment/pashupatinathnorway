import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";

const SAFE_MEMBER_EXCLUDE =
	"-password -passwordSetupToken -passwordSetupTokenExpiry -passwordResetToken -emailVerificationToken -emailVerificationTokenExpiry";

export async function getMembers() {
	await connectDB();
	return Membership.find().select(SAFE_MEMBER_EXCLUDE).lean();
}

/**
 * Finds the portal-eligible (non-Children) membership record for an authenticated user email,
 * preferring an approved adult record and falling back to any matching record.
 */
export async function findPortalMemberByEmail(email: string) {
	await connectDB();
	return (
		(await Membership.findOne({
			email,
			membershipType: { $ne: "Children" },
			membershipStatus: "approved",
		})) ||
		(await Membership.findOne({
			email,
			membershipType: { $ne: "Children" },
		})) ||
		(await Membership.findOne({ email }))
	);
}
