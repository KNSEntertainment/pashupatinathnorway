import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Pujari from "@/models/Pujari.Model";
import Membership from "@/models/Membership.Model";

export async function GET() {
	try {
		const session = await getServerSession(authOptions);
		if (!session?.user?.email) {
			return NextResponse.json({ isPujari: false, pujari: null });
		}

		await connectDB();

		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		let pujari: Record<string, any> | null = null;
		if (session.user.id) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			pujari = await Pujari.findOne({ membershipRef: session.user.id, isActive: true }).lean<Record<string, any> | null>();
		}
		if (!pujari) {
			const member = await Membership.findOne({
				email: session.user.email.toLowerCase(),
				membershipType: { $ne: "Children" },
			}).lean<{ _id: unknown } | null>();
			if (member) {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				pujari = await Pujari.findOne({ membershipRef: member._id, isActive: true }).lean<Record<string, any> | null>();
			}
		}

		if (!pujari) {
			return NextResponse.json({ isPujari: false, pujari: null });
		}

		return NextResponse.json({
			isPujari: true,
			pujari: {
				_id: String(pujari._id),
				membershipRef: String(pujari.membershipRef),
				membershipId: pujari.membershipId,
				name: pujari.name,
				email: pujari.email,
				phone: pujari.phone,
				title: pujari.title,
				bio: pujari.bio,
				languages: pujari.languages || [],
				supportsHomeVisit: Boolean(pujari.supportsHomeVisit),
				availableDates: pujari.availableDates || [],
				isActive: Boolean(pujari.isActive),
			},
		});
	} catch (error) {
		console.error("[GET /api/pujari/me] Error:", error);
		return NextResponse.json({ isPujari: false, pujari: null }, { status: 500 });
	}
}
