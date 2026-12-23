/* eslint-disable @typescript-eslint/no-explicit-any */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import Membership from '@/models/Membership.Model';
import User from '@/models/User.Model';
import { sendPasswordResetEmail, sendEmail } from '@/lib/email';
import {
	buildLanguagePreferenceFooterHtml,
	resolveRecipientLanguage,
} from '@/lib/communicationLanguage';
import { escapeHtml } from '@/lib/emailTemplates/renderer';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export interface PasswordResetResult {
	success: boolean;
	error?: string;
	message?: string;
}

export interface TokenValidationResult {
	valid: boolean;
	user?: any;
	member?: any;
	model?: 'User' | 'Membership';
	error?: string;
}

// Token types
export enum TokenType {
	PASSWORD_RESET = 'passwordReset',
	PASSWORD_SETUP = 'passwordSetup',
}

// Generate a secure random token
export function generateToken(): string {
	return crypto.randomBytes(32).toString('hex');
}

// Generate token expiry (default 1 hour)
export function generateTokenExpiry(hours: number = 1): Date {
	return new Date(Date.now() + hours * 60 * 60 * 1000);
}

// Hash password
export async function hashPassword(password: string): Promise<string> {
	return await bcrypt.hash(password, 10);
}

// Verify password
export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
	return await bcrypt.compare(password, hashedPassword);
}

export function buildCaseInsensitiveEmailRegex(email: string): RegExp {
	const escaped = email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`^${escaped}$`, 'i');
}

// Check whether an email is shared with another login-eligible (non-Children) account
export async function isEmailSharedWithLoginAccount(
	memberId: unknown,
	email?: string
): Promise<boolean> {
	if (!email || !email.trim()) return false;
	const emailRegex = buildCaseInsensitiveEmailRegex(email);
	const [otherAdultMember, userAccount] = await Promise.all([
		Membership.findOne({
			_id: { $ne: memberId },
			membershipType: { $ne: 'Children' },
			email: { $regex: emailRegex },
		}).select('_id'),
		User.findOne({ email: { $regex: emailRegex } }).select('_id'),
	]);
	return Boolean(otherAdultMember || userAccount);
}

// Find user or login-eligible member by email (excludes Children records that may share a parent's email)
export async function findUserOrMember(email: string): Promise<{ user?: any; member?: any; model: 'User' | 'Membership' | null }> {
	const emailRegex = buildCaseInsensitiveEmailRegex(email);
	
	// Try approved non-Children Membership first, then any non-Children Membership
	const member =
		(await Membership.findOne({
			email: { $regex: emailRegex },
			membershipType: { $ne: 'Children' },
			membershipStatus: 'approved',
		})) ||
		(await Membership.findOne({
			email: { $regex: emailRegex },
			membershipType: { $ne: 'Children' },
		}));
	if (member) {
		return { member, model: 'Membership' };
	}
	
	// Try User
	const user = await User.findOne({ email: { $regex: emailRegex } });
	if (user) {
		return { user, model: 'User' };
	}
	
	return { model: null };
}

// Set token strictly on a specific User or Membership document by ID
export async function setTokenById(
	model: 'User' | 'Membership',
	id: string,
	tokenType: TokenType,
	token: string,
	expiry: Date
): Promise<PasswordResetResult> {
	const tokenField = model === 'User'
		? (tokenType === TokenType.PASSWORD_RESET ? 'resetToken' : 'setupToken')
		: (tokenType === TokenType.PASSWORD_RESET ? 'passwordResetToken' : 'passwordSetupToken');

	const expiryField = model === 'User'
		? (tokenType === TokenType.PASSWORD_RESET ? 'resetTokenExpiry' : 'setupTokenExpiry')
		: (tokenType === TokenType.PASSWORD_RESET ? 'passwordResetTokenExpiry' : 'passwordSetupTokenExpiry');

	try {
		if (model === 'Membership') {
			const updated = await Membership.findByIdAndUpdate(id, {
				[tokenField]: token,
				[expiryField]: expiry,
			});
			if (!updated) return { success: false, error: 'Member not found' };
		} else {
			const updated = await User.findByIdAndUpdate(id, {
				[tokenField]: token,
				[expiryField]: expiry,
			});
			if (!updated) return { success: false, error: 'User not found' };
		}
		return { success: true };
	} catch (error) {
		console.error('Error setting token by ID:', error);
		return { success: false, error: 'Failed to set token' };
	}
}

// Set token on user or member
export async function setToken(
	email: string,
	tokenType: TokenType,
	token: string,
	expiry: Date
): Promise<PasswordResetResult> {
	const { user, member, model } = await findUserOrMember(email);
	
	if (!user && !member) {
		return { success: false, error: 'User not found' };
	}
	
	if (model === 'Membership' && member) {
		return setTokenById('Membership', String(member._id), tokenType, token, expiry);
	}
	if (model === 'User' && user) {
		return setTokenById('User', String(user._id), tokenType, token, expiry);
	}
	return { success: false, error: 'User not found' };
}

// Validate token
export async function validateToken(
	token: string,
	tokenType: TokenType
): Promise<TokenValidationResult> {
	// Membership model field names
	const membershipTokenField = tokenType === TokenType.PASSWORD_RESET ? 'passwordResetToken' : 'passwordSetupToken';
	const membershipExpiryField = tokenType === TokenType.PASSWORD_RESET ? 'passwordResetTokenExpiry' : 'passwordSetupTokenExpiry';
	
	// User model field names
	const userTokenField = tokenType === TokenType.PASSWORD_RESET ? 'resetToken' : 'setupToken';
	const userExpiryField = tokenType === TokenType.PASSWORD_RESET ? 'resetTokenExpiry' : 'setupTokenExpiry';
	
	// Try Membership first
	const member = await Membership.findOne({
		[membershipTokenField]: token,
		[membershipExpiryField]: { $gt: Date.now() },
	});
	
	if (member) {
		return { valid: true, member, model: 'Membership' };
	}
	
	// Try User with its field names
	const user = await User.findOne({
		[userTokenField]: token,
		[userExpiryField]: { $gt: Date.now() },
	});
	
	if (user) {
		return { valid: true, user, model: 'User' };
	}
	
	return { valid: false, error: 'Invalid or expired token' };
}

// Clear tokens from user or member
export async function clearTokens(email: string): Promise<void> {
	const { user, member, model } = await findUserOrMember(email);
	
	if (model === 'Membership' && member) {
		await Membership.findByIdAndUpdate(member._id, {
			passwordResetToken: undefined,
			passwordResetTokenExpiry: undefined,
			passwordSetupToken: undefined,
			passwordSetupTokenExpiry: undefined,
		});
	} else if (model === 'User' && user) {
		await User.findByIdAndUpdate(user._id, {
			resetToken: undefined,
			resetTokenExpiry: undefined,
			setupToken: undefined,
			setupTokenExpiry: undefined,
		});
	}
}

// Update password (and optionally email) strictly by Membership _id so shared emails never collide
export async function updateMemberPasswordById(
	memberId: string,
	newPassword: string,
	newEmail?: string
): Promise<PasswordResetResult> {
	try {
		const member = await Membership.findById(memberId);
		if (!member) {
			return { success: false, error: 'Member not found' };
		}

		const updateFields: Record<string, unknown> = {
			password: await hashPassword(newPassword),
			passwordResetToken: undefined,
			passwordResetTokenExpiry: undefined,
			passwordSetupToken: undefined,
			passwordSetupTokenExpiry: undefined,
		};

		if (newEmail && newEmail.trim()) {
			const cleanEmail = newEmail.trim().toLowerCase();
			const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
			if (!emailRegex.test(cleanEmail)) {
				return { success: false, error: 'Invalid email format' };
			}

			if (cleanEmail !== member.email?.toLowerCase()) {
				const existingOtherMember = await Membership.findOne({
					_id: { $ne: member._id },
					email: { $regex: `^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
				});
				const existingUser = await User.findOne({ email: cleanEmail });
				if (existingOtherMember || existingUser) {
					return { success: false, error: 'This email address is already used by another account. Please use your own unique email.' };
				}
				updateFields.email = cleanEmail;
			}
		}

		await Membership.findByIdAndUpdate(member._id, updateFields);
		return { success: true, message: 'Password updated successfully' };
	} catch (error) {
		console.error('Error updating member password by ID:', error);
		return { success: false, error: 'Failed to update password' };
	}
}

// Update password
export async function updatePassword(
	email: string,
	newPassword: string
): Promise<PasswordResetResult> {
	const { user, member, model } = await findUserOrMember(email);
	
	if (!user && !member) {
		return { success: false, error: 'User not found' };
	}
	
	try {
		const hashedPassword = await hashPassword(newPassword);
		
		if (model === 'Membership' && member) {
			await Membership.findByIdAndUpdate(member._id, {
				password: hashedPassword,
				passwordResetToken: undefined,
				passwordResetTokenExpiry: undefined,
				passwordSetupToken: undefined,
				passwordSetupTokenExpiry: undefined,
			});
		} else if (model === 'User' && user) {
			await User.findByIdAndUpdate(user._id, {
				password: hashedPassword,
				resetToken: undefined,
				resetTokenExpiry: undefined,
				setupToken: undefined,
				setupTokenExpiry: undefined,
			});
		}
		
		return { success: true, message: 'Password updated successfully' };
	} catch (error) {
		console.error('Error updating password:', error);
		return { success: false, error: 'Failed to update password' };
	}
}

// Send password reset email
export async function sendPasswordResetEmailNotification(
	email: string,
	name: string,
	resetUrl: string,
	userType: 'member' | 'user' = 'member'
): Promise<PasswordResetResult> {
	try {
		await sendPasswordResetEmail({ name, email, resetUrl, userType });
		return { success: true, message: 'Password reset email sent successfully' };
	} catch (error) {
		console.error('Error sending password reset email:', error);
		return { success: false, error: 'Failed to send password reset email' };
	}
}

// Send password change notification
export async function sendPasswordChangeNotification(
	email: string,
	name: string
): Promise<PasswordResetResult> {
	const language = await resolveRecipientLanguage({ email });
	const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
	const loginUrl = `${baseUrl}/${language}/login`;
	const safeName = escapeHtml(name);
	const safeEmail = escapeHtml(email);
	const timestamp =
		language === 'ne'
			? new Date().toLocaleString('ne-NP')
			: `${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`;
	const langFooter = buildLanguagePreferenceFooterHtml(email, language);
	const isNepali = language === 'ne';

	try {
		await sendEmail({
			to: email,
			subject: isNepali
				? 'पासवर्ड परिवर्तन भयो - पशुपतिनाथ नर्वे मन्दिर सदस्यता'
				: 'Password Changed - Pashupatinath Norway Temple Membership',
			html: isNepali
				? `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9f9; border-radius: 8px;">
					<h2 style="color: #333; margin-bottom: 20px;">पासवर्ड सफलतापूर्वक परिवर्तन भयो</h2>
					<p>नमस्ते ${safeName} जी,</p>
					<p>तपाईंको पशुपतिनाथ नर्वे मन्दिर सदस्यता खाताको पासवर्ड सफलतापूर्वक परिवर्तन गरिएको छ।</p>
					
					<div style="background: #d4edda; padding: 15px; border-radius: 6px; margin: 20px 0; border-left: 4px solid #28a745;">
						<h3 style="color: #155724; margin-bottom: 10px;">सुरक्षा जानकारी:</h3>
						<ul style="color: #155724; font-size: 14px; line-height: 1.6;">
							<li>पासवर्ड परिवर्तन समय: ${escapeHtml(timestamp)}</li>
							<li>यदि तपाईंले यो परिवर्तन गर्नुभएको होइन भने कृपया तुरुन्तै हामीलाई सम्पर्क गर्नुहोस्</li>
							<li>आफ्नो नयाँ पासवर्ड बलियो र गोप्य राख्नुहोस्</li>
						</ul>
					</div>
					
					<div style="background: white; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #666; margin-bottom: 10px;">लगइन जानकारी:</h3>
						<p style="color: #666; font-size: 14px;">
							तपाईं आफ्नो इमेल <strong>${safeEmail}</strong> र नयाँ पासवर्ड प्रयोग गरी यहाँ लगइन गर्न सक्नुहुन्छ:<br>
							<a href="${loginUrl}" style="color: #2563eb; text-decoration: none;">${loginUrl}</a>
						</p>
					</div>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 12px; text-align: center;">
						यो एक स्वचालित सुरक्षा सूचना हो। यदि तपाईंले आफ्नो पासवर्ड परिवर्तन गर्नुभएको होइन भने कृपया तुरुन्तै post@nepalihindu.no मा सम्पर्क गर्नुहोस्।
					</p>
					
					<p style="color: #999; font-size: 12px; text-align: center;">
						सादर,<br>पशुपतिनाथ नर्वे मन्दिर टोली
					</p>
					${langFooter}
				</div>
			`
				: `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9f9; border-radius: 8px;">
					<h2 style="color: #333; margin-bottom: 20px;">Password Changed Successfully</h2>
					<p>Dear ${safeName},</p>
					<p>Your password for your Pashupatinath Norway Temple membership account has been successfully changed.</p>
					
					<div style="background: #d4edda; padding: 15px; border-radius: 6px; margin: 20px 0; border-left: 4px solid #28a745;">
						<h3 style="color: #155724; margin-bottom: 10px;">Security Information:</h3>
						<ul style="color: #155724; font-size: 14px; line-height: 1.6;">
							<li>Password changed on: ${escapeHtml(timestamp)}</li>
							<li>If you did not make this change, please contact us immediately</li>
							<li>Ensure your new password is strong and unique</li>
						</ul>
					</div>
					
					<div style="background: white; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #666; margin-bottom: 10px;">Login Information:</h3>
						<p style="color: #666; font-size: 14px;">
							You can login with your email: <strong>${safeEmail}</strong> and your new password at:<br>
							<a href="${loginUrl}" style="color: #2563eb; text-decoration: none;">${loginUrl}</a>
						</p>
					</div>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 12px; text-align: center;">
						This is an automated security notification. If you did not change your password, 
						please contact our support team immediately at post@nepalihindu.no
					</p>
					
					<p style="color: #999; font-size: 12px; text-align: center;">
						Best regards,<br>The Pashupatinath Norway Temple Team
					</p>
					${langFooter}
				</div>
			`,
		});
		
		return { success: true, message: 'Password change notification sent' };
	} catch (error) {
		console.error('Error sending password change notification:', error);
		return { success: false, error: 'Failed to send notification' };
	}
}

// Admin: Generate random password and email it
export async function adminGenerateAndEmailPassword(
	email: string,
	name: string
): Promise<PasswordResetResult> {
	const { member } = await findUserOrMember(email);
	
	if (!member) {
		return { success: false, error: 'Member not found' };
	}
	
	try {
		// Generate random 6-character password
		const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
		let password = '';
		for (let i = 0; i < 6; i++) {
			password += chars.charAt(crypto.randomInt(chars.length));
		}
		
		// Hash and update
		const hashedPassword = await hashPassword(password);
		await Membership.findByIdAndUpdate(member._id, {
			password: hashedPassword,
			passwordResetToken: undefined,
			passwordResetTokenExpiry: undefined,
		});

		const language = await resolveRecipientLanguage({
			email,
			explicitLanguage: member.preferredLanguage,
		});
		const isNepali = language === 'ne';
		const baseUrl = (process.env.NEXTAUTH_URL || 'https://nepalihindu.no').replace(/\/$/, '');
		const loginUrl = `${baseUrl}/${language}/login`;
		const safeName = escapeHtml(name);
		const safeEmail = escapeHtml(email);
		const safePassword = escapeHtml(password);
		const langFooter = buildLanguagePreferenceFooterHtml(email, language);
		
		// Send email
		const mailOptions = {
			from: `"Pashupatinath Norway Temple" <${process.env.EMAIL_USER!}>`,
			to: [email],
			subject: isNepali
				? 'पासवर्ड रिसेट - पशुपतिनाथ नर्वे मन्दिर सदस्यता'
				: 'Password Reset - Pashupatinath Norway Temple Membership',
			html: isNepali
				? `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9f9; border-radius: 8px;">
					<h2 style="color: #333; margin-bottom: 20px;">पासवर्ड रिसेट</h2>
					<p>नमस्ते ${safeName} जी,</p>
					<p>प्रशासकले तपाईंको पशुपतिनाथ नर्वे मन्दिर सदस्यता खाताको पासवर्ड रिसेट गर्नुभएको छ।</p>
					
					<div style="background: white; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #666; margin-bottom: 10px;">तपाईंको नयाँ पासवर्ड:</h3>
						<p style="font-size: 18px; font-weight: bold; color: #333; margin-bottom: 5px;">${safePassword}</p>
						<p style="color: #666; font-size: 14px;">यो अस्थायी पासवर्ड हो।</p>
						<p style="color: #666; font-size: 14px;">कृपया लगइन गरेपछि आफ्नो <strong>पासवर्ड परिवर्तन गर्नुहोस्</strong>।</p>
					</div>
					
					<div style="background: #fff3cd; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #721c24; margin-bottom: 10px;">लगइन निर्देशन:</h3>
						<ol style="color: #721c24; font-size: 14px; line-height: 1.6;">
							<li>यहाँ जानुहोस्: <a href="${loginUrl}" style="color: #2563eb; text-decoration: none;">${loginUrl}</a></li>
							<li>आफ्नो इमेल हाल्नुहोस्: <strong>${safeEmail}</strong></li>
							<li>अस्थायी पासवर्ड प्रयोग गर्नुहोस्: <strong>${safePassword}</strong></li>
							<li>लगइन गरेपछि "Profile" → "Change Password" मा जानुहोस्</li>
							<li>आफ्नो नयाँ स्थायी पासवर्ड बनाउनुहोस्</li>
						</ol>
					</div>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 12px; text-align: center;">
						यो एक स्वचालित सन्देश हो। यदि तपाईंले यो अनुरोध गर्नुभएको होइन भने कृपया तुरुन्तै हामीलाई सम्पर्क गर्नुहोस्।
					</p>
					
					<p style="color: #999; font-size: 12px; text-align: center;">
						सादर,<br>पशुपतिनाथ नर्वे मन्दिर टोली
					</p>
					${langFooter}
				</div>
			`
				: `
				<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9f9; border-radius: 8px;">
					<h2 style="color: #333; margin-bottom: 20px;">Password Reset</h2>
					<p>Dear ${safeName},</p>
					<p>An administrator has reset your password for your Pashupatinath Norway Temple membership account.</p>
					
					<div style="background: white; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #666; margin-bottom: 10px;">Your New Password:</h3>
						<p style="font-size: 18px; font-weight: bold; color: #333; margin-bottom: 5px;">${safePassword}</p>
						<p style="color: #666; font-size: 14px;">This password is temporary and was generated randomly.</p>
						<p style="color: #666; font-size: 14px;">Please <strong>change your password</strong> after logging in.</p>
					</div>
					
					<div style="background: #fff3cd; padding: 15px; border-radius: 6px; margin: 20px 0;">
						<h3 style="color: #721c24; margin-bottom: 10px;">Login Instructions:</h3>
						<ol style="color: #721c24; font-size: 14px; line-height: 1.6;">
							<li>Go to: <a href="${loginUrl}" style="color: #2563eb; text-decoration: none;">${loginUrl}</a></li>
							<li>Enter your email: <strong>${safeEmail}</strong></li>
							<li>Use the temporary password: <strong>${safePassword}</strong></li>
							<li>After logging in, click on "Profile" → "Change Password"</li>
							<li>Create your new permanent password</li>
						</ol>
					</div>
					
					<hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
					<p style="color: #999; font-size: 12px; text-align: center;">
						This is an automated message. If you did not request this password reset, please contact our support team immediately.
					</p>
					
					<p style="color: #999; font-size: 12px; text-align: center;">
						Best regards,<br>The Pashupatinath Norway Temple Team
					</p>
					${langFooter}
				</div>
			`,
		};
		
		const { error } = await resend.emails.send(mailOptions);
		
		if (error) {
			console.error('Resend email error:', error);
			return { success: false, error: 'Failed to send password reset email' };
		}
		
		return { success: true, message: 'Password reset email sent successfully' };
	} catch (error) {
		console.error('Admin password reset error:', error);
		return { success: false, error: 'Failed to reset password' };
	}
}
