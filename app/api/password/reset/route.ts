import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import {
	validateToken,
	updatePassword,
	updateMemberPasswordById,
	TokenType,
} from '@/lib/passwordManager';

async function checkIfEmailShared(memberId: unknown, email?: string): Promise<boolean> {
	if (!email) return false;
	const escaped = email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const other = await Membership.findOne({
		_id: { $ne: memberId },
		email: { $regex: `^${escaped}$`, $options: 'i' },
	}).select('_id');
	return Boolean(other);
}

export async function GET(request: NextRequest) {
	try {
		await connectDB();
		const { searchParams } = new URL(request.url);
		const token = searchParams.get('token');

		if (!token) {
			return NextResponse.json({ valid: false, error: 'Token is required' }, { status: 400 });
		}

		let validationResult = await validateToken(token, TokenType.PASSWORD_SETUP);
		if (!validationResult.valid) {
			validationResult = await validateToken(token, TokenType.PASSWORD_RESET);
		}

		if (!validationResult.valid) {
			return NextResponse.json(
				{ valid: false, error: validationResult.error || 'Invalid or expired token' },
				{ status: 400 },
			);
		}

		const member = validationResult.member;
		if (member) {
			const requiresEmailSetup = await checkIfEmailShared(member._id, member.email);
			return NextResponse.json({
				valid: true,
				memberName: [member.firstName, member.lastName].filter(Boolean).join(' '),
				currentEmail: member.email,
				requiresEmailSetup,
			});
		}

		return NextResponse.json({
			valid: true,
			memberName: validationResult.user?.fullName || '',
			currentEmail: validationResult.user?.email || '',
			requiresEmailSetup: false,
		});
	} catch (error) {
		console.error('Validate password token error:', error);
		return NextResponse.json({ valid: false, error: 'Failed to validate token' }, { status: 500 });
	}
}

export async function POST(request: NextRequest) {
	try {
		await connectDB();
		
		const { token, password, email: requestedNewEmail } = await request.json();
		
		if (!token || !password) {
			return NextResponse.json(
				{ success: false, error: 'Token and password are required' },
				{ status: 400 }
			);
		}
		
		if (password.length < 6) {
			return NextResponse.json(
				{ success: false, error: 'Password must be at least 6 characters long' },
				{ status: 400 }
			);
		}
		
		// Try to validate token with PASSWORD_RESET type first
		let validationResult = await validateToken(token, TokenType.PASSWORD_RESET);
		
		// If not found, try PASSWORD_SETUP type
		if (!validationResult.valid) {
			validationResult = await validateToken(token, TokenType.PASSWORD_SETUP);
		}
		
		if (!validationResult.valid) {
			return NextResponse.json(
				{ success: false, error: validationResult.error || 'Invalid or expired token' },
				{ status: 400 }
			);
		}

		// For Membership accounts, update strictly by _id (safe when children shared a parent email)
		if (validationResult.model === 'Membership' && validationResult.member?._id) {
			const member = validationResult.member;
			const isShared = await checkIfEmailShared(member._id, member.email);
			const trimmedNewEmail = typeof requestedNewEmail === 'string' ? requestedNewEmail.trim() : '';

			if (isShared && (!trimmedNewEmail || trimmedNewEmail.toLowerCase() === member.email?.toLowerCase())) {
				return NextResponse.json(
					{
						success: false,
						error: 'This email is shared with another family member. Please enter your own unique email address to complete account setup.',
					},
					{ status: 400 },
				);
			}

			const updateResult = await updateMemberPasswordById(
				String(member._id),
				password,
				trimmedNewEmail || undefined,
			);

			if (!updateResult.success) {
				return NextResponse.json(
					{ success: false, error: updateResult.error },
					{ status: 400 },
				);
			}

			return NextResponse.json({
				success: true,
				message: 'Password reset successfully',
			});
		}
		
		// Fallback for admin User accounts
		const email = validationResult.user?.email;
		if (!email) {
			return NextResponse.json(
				{ success: false, error: 'User email not found' },
				{ status: 400 }
			);
		}
		
		// Update password
		const updateResult = await updatePassword(email, password);
		if (!updateResult.success) {
			return NextResponse.json(
				{ success: false, error: updateResult.error },
				{ status: 500 }
			);
		}
		
		return NextResponse.json({
			success: true,
			message: 'Password reset successfully'
		});
		
	} catch (error) {
		console.error('Password reset error:', error);
		return NextResponse.json(
			{ success: false, error: error instanceof Error ? error.message : 'Failed to reset password' },
			{ status: 500 }
		);
	}
}
