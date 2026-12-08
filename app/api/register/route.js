import connectDB from "@/lib/mongodb";
import User from "@/models/User.Model";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { normalizeUserRole } from "@/lib/roles";

export async function POST(req) {
	const auth = await requireAdmin();
	if (auth.response) return auth.response;

	// Connect to the database
	await connectDB();

	try {
		const data = await req.json();

		const { fullName, email, userName, password, role } = data;
		if (!fullName || !email || !userName || !password) {
			return NextResponse.json({ error: "All fields are required." }, { status: 400 });
		}

		if (typeof password !== "string" || password.length < 8) {
			return NextResponse.json({ error: "Password must be at least 8 characters long." }, { status: 400 });
		}

		const normalizedEmail = String(email).trim().toLowerCase();
		let userRole = "user";
		if (role !== undefined && role !== null && String(role).trim() !== "") {
			const normalizedRole = normalizeUserRole(role);
			if (!normalizedRole) {
				return NextResponse.json({ error: "Invalid user role." }, { status: 400 });
			}
			userRole = normalizedRole;
		}

		// Check if the email already exists
		const existingUser = await User.findOne({ email: normalizedEmail });
		if (existingUser) {
			return NextResponse.json({ error: "Email already in use." }, { status: 400 });
		}

		// Hash the password
		const hashedPassword = await bcrypt.hash(password, 10);

		// Create a new user
		const newUser = new User({
			fullName: String(fullName).trim(),
			email: normalizedEmail,
			userName: String(userName).trim(),
			password: hashedPassword,
			role: userRole,
		});

		// Save the user to the database
		await newUser.save();

		return NextResponse.json({ success: true, message: "User registered successfully!" });
	} catch (error) {
		console.error("Error registering user:", error);
		return NextResponse.json({ error: "Failed to register user." }, { status: 500 });
	}
}
