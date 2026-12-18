import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";

const SAFE_USER_PROJECTION =
	"-password -resetToken -resetTokenExpiry -setupToken -setupTokenExpiry -emailVerificationToken -emailVerificationTokenExpiry";

export async function GET(req) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const { searchParams } = new URL(req.url);
		const email = searchParams.get("email");

		if (email) {
			// Return specific user by email
			const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select(SAFE_USER_PROJECTION);
			if (!user) {
				return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
			}
			return NextResponse.json(user, { status: 200 });
		}

		// Return all users without sensitive credentials/tokens
		const users = await User.find().select(SAFE_USER_PROJECTION);
		return NextResponse.json({ success: true, users }, { status: 200 });
	} catch (error) {
		console.error("Error fetching users:", error);
		return NextResponse.json({ success: false, error: "Failed to fetch users" }, { status: 500 });
	}
}
