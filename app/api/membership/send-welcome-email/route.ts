import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { sendWelcomeEmail } from "@/lib/email";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { createPasswordSetupToken, isLoginEligibleType } from "@/lib/membership";

interface FamilyMember {
	firstName: string;
	middleName?: string;
	lastName: string;
	personalNumber: string;
	email: string;
	phone?: string;
}

export async function POST(request: Request) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();
		
		const { membershipId } = await request.json();
		
		if (!membershipId) {
			return NextResponse.json({ 
				success: false, 
				error: "Membership ID is required" 
			}, { status: 400 });
		}

		// Find the membership
		const membership = await Membership.findById(membershipId);
		
		if (!membership) {
			return NextResponse.json({ 
				success: false, 
				error: "Membership not found" 
			}, { status: 404 });
		}

		// Check if membership is approved and login-eligible (exclude Children / General)
		if (membership.membershipStatus !== "approved" || !isLoginEligibleType(membership.membershipType)) {
			return NextResponse.json({ 
				success: false, 
				error: "Welcome password setup email is only available for approved Active, Executive, or Advisor members" 
			}, { status: 400 });
		}

		// Check if email exists
		if (!membership.email) {
			return NextResponse.json({ 
				success: false, 
				error: "Member email not found" 
			}, { status: 400 });
		}

		// Generate a setup token (valid for 24 hours)
		const { token: setupToken, expiry: tokenExpiry } = createPasswordSetupToken(24);

		// Save the token to the membership record
		await Membership.findByIdAndUpdate(membershipId, {
			passwordSetupToken: setupToken,
			passwordSetupTokenExpiry: tokenExpiry,
		});

		// Extract family member names if they exist
		const familyMemberNames = membership.familyMembers && membership.familyMembers.length > 0
			? membership.familyMembers.map((member: FamilyMember) => `${member.firstName} ${member.lastName}`)
			: [];

		// Send welcome email in the member's preferred language
		await sendWelcomeEmail({ 
			name: `${membership.firstName} ${membership.lastName}`, 
			email: membership.email, 
			setupToken,
			familyMembers: familyMemberNames,
			preferredLanguage: membership.preferredLanguage,
		});

		return NextResponse.json({ 
			success: true, 
			message: "Welcome email sent successfully" 
		});

	} catch (error) {
		console.error("Send welcome email error:", error);
		return NextResponse.json({ 
			success: false, 
			error: error instanceof Error ? error.message : "Failed to send welcome email"
		}, { status: 500 });
	}
}
