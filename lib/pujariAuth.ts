import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Pujari from "@/models/Pujari.Model";
import Membership from "@/models/Membership.Model";

export async function getAuthenticatedPujari() {
	const session = await getServerSession(authOptions);
	if (!session?.user?.email) {
		return { session: null, pujari: null };
	}

	await connectDB();

	let pujari = null;
	if (session.user.id) {
		pujari = await Pujari.findOne({ membershipRef: session.user.id, isActive: true });
	}
	if (!pujari) {
		const member = await Membership.findOne({
			email: session.user.email.toLowerCase(),
			membershipType: { $ne: "Children" },
		}).lean<{ _id: unknown } | null>();
		if (member) {
			pujari = await Pujari.findOne({ membershipRef: member._id, isActive: true });
		}
	}

	return { session, pujari };
}
