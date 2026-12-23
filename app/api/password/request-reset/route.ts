import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import User from '@/models/User.Model';
import { requireAdmin } from '@/lib/apiAuth';
import { selectMatchingMemberForReset } from '@/lib/membership';
import { resolveRecipientLanguage } from '@/lib/communicationLanguage';
import {
	buildCaseInsensitiveEmailRegex,
	generateToken,
	generateTokenExpiry,
	setTokenById,
	sendPasswordResetEmailNotification,
	TokenType,
} from '@/lib/passwordManager';

export async function POST(request: NextRequest) {
	try {
		await connectDB();
		
		const { email, targetEmail, isAdmin, memberIdentifier } = await request.json();
		
		// Determine if this is an admin request or user request
		const isAdminRequest = isAdmin === true;
		const targetEmailToUse = isAdminRequest ? targetEmail : email;
		
		if (!targetEmailToUse || !String(targetEmailToUse).trim()) {
			return NextResponse.json(
				{ success: false, error: 'Email is required' },
				{ status: 400 }
			);
		}
		
		// If admin request, verify admin auth
		if (isAdminRequest) {
			const auth = await requireAdmin();
			if (auth.response) return auth.response;
		}
		
		// Find the user/member (case-insensitive)
		const normalizedEmail = String(targetEmailToUse).trim().toLowerCase();
		const emailRegex = buildCaseInsensitiveEmailRegex(normalizedEmail);
		
		let user = null;
		let member = null;
		let userType: 'member' | 'user' = 'member';
		
		const memberQuery = isAdminRequest
			? {
					email: { $regex: emailRegex },
					membershipType: { $ne: 'Children' },
			  }
			: {
					email: { $regex: emailRegex },
					membershipStatus: 'approved',
					membershipType: { $ne: 'Children' },
			  };

		const matchingMembers = await Membership.find(memberQuery)
			.select('_id firstName middleName lastName email membershipId personalNumber preferredLanguage')
			.lean<
				Array<{
					_id: unknown;
					firstName?: string;
					middleName?: string;
					lastName?: string;
					email?: string;
					membershipId?: string;
					personalNumber?: string;
					preferredLanguage?: string;
				}>
			>();

		if (matchingMembers.length > 0) {
			const selection = selectMatchingMemberForReset(matchingMembers, memberIdentifier);
			if (selection.status === 'ambiguous') {
				return NextResponse.json(
					{
						success: false,
						requiresMemberIdentifier: true,
						error: 'Multiple adult accounts share this email address. Please enter your Membership ID or 11-digit personal number to select your account.',
					},
					{ status: 409 }
				);
			}
			if (selection.status === 'not_matched') {
				return NextResponse.json(
					{
						success: false,
						requiresMemberIdentifier: true,
						error: 'No matching account found for that Membership ID or personal number.',
					},
					{ status: 404 }
				);
			}
			if (selection.status === 'selected') {
				member = selection.member;
			}
		} else {
			user = await User.findOne({ email: { $regex: emailRegex } });
			if (user) {
				userType = 'user';
			}
		}

		if (!member && !user) {
			return NextResponse.json(
				{
					success: false,
					error: isAdminRequest ? 'User not found' : 'No account found with this email address',
				},
				{ status: 404 }
			);
		}
		
		// Generate token and attach strictly to the resolved account ID
		const token = generateToken();
		const expiry = generateTokenExpiry(1); // 1 hour
		
		const tokenResult = member
			? await setTokenById('Membership', String(member._id), TokenType.PASSWORD_RESET, token, expiry)
			: await setTokenById('User', String(user._id), TokenType.PASSWORD_RESET, token, expiry);

		if (!tokenResult.success) {
			return NextResponse.json(
				{ success: false, error: tokenResult.error },
				{ status: 400 }
			);
		}
		
		// Send email details & resolve recipient preferred language
		const recipientEmail = (member?.email || user?.email || normalizedEmail).trim();
		const preferredLanguage = await resolveRecipientLanguage({
			email: recipientEmail,
			explicitLanguage: member?.preferredLanguage || user?.preferredLanguage,
			fallbackLocale: request.headers.get('referer') || undefined,
		});

		// Generate reset URL in the recipient's preferred language
		const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
		const resetUrl = `${baseUrl}/${preferredLanguage}/reset-password?token=${token}`;

		// Get user/member details for email
		let fullName = '';
		if (member) {
			fullName = [member.firstName, member.middleName, member.lastName]
				.filter(Boolean)
				.join(' ');
		} else if (user) {
			fullName = user.fullName || user.name || '';
		}

		const emailResult = await sendPasswordResetEmailNotification(
			recipientEmail,
			fullName,
			resetUrl,
			userType
		);
		
		if (!emailResult.success) {
			return NextResponse.json(
				{ success: false, error: emailResult.error },
				{ status: 500 }
			);
		}
		
		return NextResponse.json({
			success: true,
			message: 'Password reset link sent successfully'
		});
		
	} catch (error) {
		console.error('Password request reset error:', error);
		return NextResponse.json(
			{ success: false, error: error instanceof Error ? error.message : 'Failed to request password reset' },
			{ status: 500 }
		);
	}
}
