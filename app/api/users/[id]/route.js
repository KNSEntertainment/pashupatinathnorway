import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User.Model";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { normalizeUserRole } from "@/lib/roles";

export async function PUT(request, { params }) {
	const { id } = await params;
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		// Only allow updating certain fields for security
		const allowedFields = ["fullName", "email", "userName", "role", "phone", "password"];
		const updateData = {};
		for (const key of allowedFields) {
			if (body[key] !== undefined) {
				if (key === "password" && body[key]) {
					// Hash the password if it's provided
					updateData[key] = await bcrypt.hash(body[key], 10);
				} else if (key === "role") {
					const normalizedRole = normalizeUserRole(body[key]);
					if (!normalizedRole) {
						return NextResponse.json({ success: false, error: "Invalid user role" }, { status: 400 });
					}
					updateData[key] = normalizedRole;
				} else if (key === "email") {
					updateData[key] = String(body[key]).trim().toLowerCase();
				} else if (key !== "password") {
					updateData[key] = body[key];
				}
			}
		}
		const updatedUser = await User.findByIdAndUpdate(id, updateData, {
			new: true,
			runValidators: true,
		}).select(
			"-password -resetToken -resetTokenExpiry -setupToken -setupTokenExpiry -emailVerificationToken -emailVerificationTokenExpiry",
		);
		if (!updatedUser) {
			return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
		}
		return NextResponse.json({ success: true, user: updatedUser }, { status: 200 });
	} catch (error) {
		console.error("Error updating user:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}

export async function DELETE(request, { params }) {
	const { id } = await params;

	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const userId = id;

		const deleteduser = await User.findByIdAndDelete(userId);

		if (!deleteduser) {
			return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
		}

		return NextResponse.json({ success: true, message: "User deleted successfully" }, { status: 200 });
	} catch (error) {
		console.error("Error in API route:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}
