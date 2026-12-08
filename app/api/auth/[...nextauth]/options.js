import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import User from "@/models/User.Model";
import Membership from "@/models/Membership.Model";
import Pujari from "@/models/Pujari.Model";
import connectDB from "@/lib/mongodb";
import NextAuth from "next-auth";
import { normalizeUserRole } from "@/lib/roles";

function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildEmailQuery(rawEmail) {
	const trimmed = String(rawEmail || "").trim();
	const normalized = trimmed.toLowerCase();
	if (!trimmed) return null;
	if (trimmed === normalized) {
		return {
			normalized,
			filter: {
				$or: [
					{ email: normalized },
					{ email: { $regex: new RegExp(`^${escapeRegex(trimmed)}$`, "i") } },
				],
			},
		};
	}
	return {
		normalized,
		filter: {
			$or: [
				{ email: normalized },
				{ email: trimmed },
				{ email: { $regex: new RegExp(`^${escapeRegex(trimmed)}$`, "i") } },
			],
		},
	};
}

/** @type {import('next-auth').AuthOptions} */
export const authOptions = {
	session: {
		strategy: "jwt",
		maxAge: 24 * 60 * 60, // 24 hours
	},
	providers: [
		CredentialsProvider({
			id: "credentials",
			name: "Credentials",
			credentials: {
				email: { label: "Email", type: "text" },
				password: { label: "Password", type: "password" },
			},
			async authorize(credentials) {
				console.log("=== AUTHORIZE FUNCTION CALLED ===");
				console.log("Email from credentials:", credentials?.email);

				await connectDB();

				try {
					const emailQuery = buildEmailQuery(credentials?.email);
					if (!emailQuery) {
						throw new Error("Email is required");
					}

					// First check if it's a user account (admin, post, treasurer, web_update, or user) in User model
					const user = await User.findOne(emailQuery.filter);
					
					if (user) {
						console.log("Found user in User model");

						if (!user.password) {
							throw new Error("Please set your password first.");
						}
						
						// Validate user password
						const isValid = await bcrypt.compare(credentials.password, user.password);
						if (!isValid) {
							throw new Error("Invalid credentials");
						}
						
						// Return user data with normalized role
						return {
							_id: user._id,
							email: user.email,
							fullName: user.fullName,
							phone: user.phone,
							role: normalizeUserRole(user.role) || user.role,
							isMember: false,
						};
					}

					// If not admin, check if it's a login-eligible member in Membership model (exclude Children)
					const member = await Membership.findOne({ 
						...emailQuery.filter,
						membershipStatus: "approved", // Only allow approved members to login
						membershipType: { $ne: "Children" },
					});
					
					if (!member) {
						// Also check if there's a member with the pending email (after email change)
						const pendingMember = await Membership.findOne({ 
							...emailQuery.filter,
							membershipType: { $ne: "Children" },
							pendingEmail: { $exists: true } // Check if this email was set as pending
						});
						
						// If no member found with either email, throw error
						if (!pendingMember) {
							throw new Error("No approved member found with this email");
						}
						
						// If found member with pending email, use that one (email was changed)
						if (pendingMember) {
							// Check if this member has a password set
							if (!pendingMember.password) {
								throw new Error("Please set your password first. Check your email for the setup link.");
							}
							
							// Validate password for the member with updated email
							const isValid = await bcrypt.compare(credentials.password, pendingMember.password);
							if (!isValid) {
								throw new Error("Invalid credentials");
							}
							
							const pujariRecord = await Pujari.findOne({ membershipRef: pendingMember._id, isActive: true }).lean();

							// Return the member with the updated email (pendingEmail becomes primary after verification)
							return {
								_id: pendingMember._id,
								email: pendingMember.email, // Use the new email that was set as pending
								fullName: `${pendingMember.firstName} ${pendingMember.middleName ? pendingMember.middleName + ' ' : ''}${pendingMember.lastName}`,
								phone: pendingMember.phone,
								role: "member",
								membershipType: pendingMember.membershipType,
								membershipStatus: pendingMember.membershipStatus,
								isMember: true,
								isPujari: Boolean(pujariRecord),
								pujariId: pujariRecord ? String(pujariRecord._id) : undefined,
							};
						}
					}
					
					// Check if member has a password set
					if (!member.password) {
						throw new Error("Please set your password first. Check your email for the setup link.");
					}
					
					// Validate member password
					const isValid = await bcrypt.compare(credentials.password, member.password);
					if (!isValid) {
						throw new Error("Invalid credentials");
					}
					
					const pujariRecord = await Pujari.findOne({ membershipRef: member._id, isActive: true }).lean();

					// Return member data for NextAuth
					return {
						_id: member._id,
						email: member.email,
						fullName: `${member.firstName} ${member.middleName ? member.middleName + ' ' : ''}${member.lastName}`,
						phone: member.phone,
						role: "member", // All members get "member" role
						membershipType: member.membershipType,
						membershipStatus: member.membershipStatus,
						isMember: true, // Flag to identify this is a member
						isPujari: Boolean(pujariRecord),
						pujariId: pujariRecord ? String(pujariRecord._id) : undefined,
					};
				} catch (error) {
					throw new Error(error.message);
				}
			},
		}),
	],
	pages: {
		signIn: "/login",
		signOut: "/logout",
		error: "/error",
		verifyRequest: "/verify-request",
		newUser: null,
	},
	callbacks: {
		async jwt({ token, user }) {
			if (user) {
				token._id = user._id;
				token.isVerified = user.isVerified;
				token.isAcceptingMessages = user.isAcceptingMessages;
				token.username = user.username;
				token.fullName = user.fullName;
				token.role = user.role;
				token.phone = user.phone;
				// Member-specific fields
				token.isMember = user.isMember;
				token.membershipType = user.membershipType;
				token.membershipStatus = user.membershipStatus;
				token.isPujari = user.isPujari;
				token.pujariId = user.pujariId;
			}
			return token;
		},
		async session({ session, token }) {
			if (token) {
				session.user = {
					id: token._id,
					email: token.email,
					isVerified: token.isVerified,
					isAcceptingMessages: token.isAcceptingMessages,
					username: token.username,
					fullName: token.fullName,
					role: token.role,
					phone: token.phone,
					// Member-specific fields
					isMember: token.isMember,
					membershipType: token.membershipType,
					membershipStatus: token.membershipStatus,
					isPujari: token.isPujari,
					pujariId: token.pujariId,
				};
			}

			return session;
		},
		async redirect({ url, baseUrl }) {
			// If logging in from /login page, redirect based on user role
			if (url === "/login" || url.includes("/login")) {
				// This will be handled by the client-side logic
				return `${baseUrl}/en`; // Fallback to home
			}
			// Allows relative callback URLs
			if (url.startsWith("/")) return `${baseUrl}${url}`;
			// Allows callback URLs on the same origin
			else if (new URL(url).origin === baseUrl) return url;
			return baseUrl;
		},
	},
	secret: process.env.NEXTAUTH_SECRET,
};

export const { GET, POST } = NextAuth(authOptions);
