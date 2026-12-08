import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessMemberships } from "@/lib/roles";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import Subscriber from "@/models/Subscriber.Model";
import {
	sendChildrenMemberWelcomeEmail,
	sendGeneralMemberWelcomeEmailNepali,
	sendWelcomeEmail,
} from "@/lib/email";
import generateMembershipId from "@/lib/membershipIdGenerator";
import {
	ADULT_MINIMUM_AGE,
	calculateAgeFromPersonalNumber,
	createPasswordSetupToken,
	isChildAge,
	isLoginEligibleType,
	normalizePersonalNumber,
	resolveInitialMembership,
	validatePersonalNumberUniqueness,
} from "@/lib/membership";

interface FamilyMember {
	firstName: string;
	middleName?: string;
	lastName: string;
	personalNumber: string;
	email: string;
	phone?: string;
}

// Helper function to add subscriber if not already exists
async function addSubscriberIfNotExists(email: string) {
	try {
		const existingSubscriber = await Subscriber.findOne({ subscriber: email });
		if (!existingSubscriber) {
			await Subscriber.create({ subscriber: email });
			console.log(`New subscriber added: ${email}`);
		}
	} catch (error) {
		console.error(`Error adding subscriber ${email}:`, error);
		// Don't fail the membership creation if subscriber creation fails
	}
}

interface MemberDocument {
	_id: string;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	membershipId: string;
	membershipType: string;
}

// Helper function to send appropriate email based on member type
async function sendMemberWelcomeEmail(member: MemberDocument, familyMembers: string[] = []) {
	try {
		const memberName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");

		// Check if member type should receive password setup email (Active, Executive, Advisor)
		if (isLoginEligibleType(member.membershipType)) {
			// Generate password setup token (valid for 24 hours)
			const { token: setupToken, expiry: tokenExpiry } = createPasswordSetupToken(24);

			// Update member with token and set status to approved
			await Membership.findByIdAndUpdate(member._id, {
				passwordSetupToken: setupToken,
				passwordSetupTokenExpiry: tokenExpiry,
				membershipStatus: "approved",
			});

			// Send password setup email
			await sendWelcomeEmail({
				name: memberName,
				email: member.email,
				setupToken,
				familyMembers,
			});

			console.log(`Password setup email sent to ${member.membershipType} member: ${member.email}`);
		} else if (member.membershipType === "Children") {
			// Send Children welcome email (no login/password setup)
			await sendChildrenMemberWelcomeEmail({
				name: memberName,
				email: member.email,
				membershipId: member.membershipId,
			});

			console.log(`Children welcome email sent to: ${member.email}`);
		} else {
			// Send general welcome email
			await sendGeneralMemberWelcomeEmailNepali({
				name: memberName,
				email: member.email,
				membershipId: member.membershipId,
				familyMembers,
			});

			console.log(`General welcome email sent to ${member.membershipType} member: ${member.email}`);
		}
	} catch (error) {
		console.error(`Error sending welcome email to ${member.email}:`, error);
		// Don't fail the membership creation if email fails
	}
}

const SAFE_MEMBER_EXCLUDE =
	"-password -passwordSetupToken -passwordSetupTokenExpiry -passwordResetToken -emailVerificationToken -emailVerificationTokenExpiry";

const PUBLIC_BOARD_FIELDS =
	"_id firstName middleName lastName membershipType position displayOrder";

const PUBLIC_BOARD_TYPES = new Set(["Executive", "Advisor"]);

const RESTRICTED_SIGNUP_FIELDS = [
	"_id",
	"membershipId",
	"membershipType",
	"membershipStatus",
	"password",
	"passwordSetupToken",
	"passwordSetupTokenExpiry",
	"passwordResetToken",
	"passwordResetTokenExpiry",
	"pendingEmail",
	"emailVerificationToken",
	"emailVerificationTokenExpiry",
	"osloVerificationStatus",
	"osloVerificationReason",
	"osloVerificationNote",
	"osloVerificationUpdatedAt",
	"lastBrregCheckedYear",
	"lastBrregVerifiedYear",
	"pendingApprovalEmail",
	"approvalEmailSentAt",
	"brregHistory",
	"displayOrder",
	"boardTermStart",
	"generalMemberSince",
	"activeMemberSince",
	"age16PromotionEmailSentAt",
	"lastBirthdayEmailYear",
	"lastBirthdayEmailSentAt",
];

function stripSensitiveMemberFields(doc: { toObject?: () => Record<string, unknown> } & Record<string, unknown>) {
	const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
	delete obj.password;
	delete obj.passwordSetupToken;
	delete obj.passwordSetupTokenExpiry;
	delete obj.passwordResetToken;
	delete obj.passwordResetTokenExpiry;
	delete obj.emailVerificationToken;
	delete obj.emailVerificationTokenExpiry;
	return obj;
}

export async function GET(req: NextRequest) {
	await connectDB();
	const session = await getServerSession(authOptions);
	const isAdmin = canAccessMemberships(session?.user?.role);
	const sessionEmail = session?.user?.email?.trim().toLowerCase() || "";

	const { searchParams } = new URL(req.url);
	const email = searchParams.get("email");
	const personalNumber = searchParams.get("personalNumber");
	const type = searchParams.get("type");
	const portal = searchParams.get("portal") === "1";

	if (email) {
		const normalizedEmail = email.trim().toLowerCase();
		const isOwner = Boolean(sessionEmail && sessionEmail === normalizedEmail);

		if (!isAdmin && !isOwner) {
			// Public signup form only needs to know whether the email is already registered
			const existing = await Membership.findOne({ email: normalizedEmail }).select("_id").lean();
			return NextResponse.json(existing ? [{ exists: true }] : []);
		}

		// For logged-in portal requests, exclude Children records so shared parent emails never collide
		if (portal) {
			const approvedAdult = await Membership.findOne({
				email: normalizedEmail,
				membershipType: { $ne: "Children" },
				membershipStatus: "approved",
			}).select(SAFE_MEMBER_EXCLUDE);
			if (approvedAdult) {
				return NextResponse.json([approvedAdult]);
			}
			const anyAdult = await Membership.findOne({
				email: normalizedEmail,
				membershipType: { $ne: "Children" },
			}).select(SAFE_MEMBER_EXCLUDE);
			return NextResponse.json(anyAdult ? [anyAdult] : []);
		}

		// Return own/admin-requested membership without password or secret tokens
		const membership = await Membership.findOne({ email: normalizedEmail }).select(SAFE_MEMBER_EXCLUDE);
		return NextResponse.json(membership ? [membership] : []);
	}

	if (personalNumber) {
		const normalizedPN = normalizePersonalNumber(personalNumber);
		if (!isAdmin) {
			// Public signup form only needs existence check, never PII
			const existing = await Membership.findOne({ personalNumber: normalizedPN }).select("_id").lean();
			return NextResponse.json({ membership: existing ? { exists: true } : null });
		}

		const membership = await Membership.findOne({ personalNumber: normalizedPN }).select(SAFE_MEMBER_EXCLUDE);
		if (membership) {
			return NextResponse.json({ membership });
		} else {
			return NextResponse.json({ membership: null });
		}
	}

	const query: { membershipType?: { $in: string[] }; membershipStatus?: string } = {};
	let requestedTypes: string[] = [];
	if (type) {
		// Support comma-separated types (e.g., "Executive,Advisor")
		requestedTypes = type.split(",").map((t) => t.trim()).filter(Boolean);
		query.membershipType = { $in: requestedTypes };
	}

	const isPublicBoardQuery =
		requestedTypes.length > 0 && requestedTypes.every((t) => PUBLIC_BOARD_TYPES.has(t));

	if (!isAdmin && !isPublicBoardQuery) {
		return NextResponse.json({ error: "Unauthorized. Admin access required." }, { status: 401 });
	}

	// Return filtered memberships if type filter provided, otherwise all memberships
	// For executive members, sort by displayOrder first
	let sortOptions: Record<string, 1 | -1> = { createdAt: -1 };
	if (type && (type.includes("Executive") || type.includes("Advisor"))) {
		sortOptions = {
			membershipType: 1, // Executive first, then Advisor
			displayOrder: 1, // Then by display order
			lastName: 1, // Then by last name
			firstName: 1, // Then by first name
		};
	}

	if (!isAdmin && isPublicBoardQuery) {
		query.membershipStatus = "approved";
		const boardMembers = await Membership.find(query).select(PUBLIC_BOARD_FIELDS).sort(sortOptions);
		return NextResponse.json(boardMembers);
	}

	const memberships = await Membership.find(query).select(SAFE_MEMBER_EXCLUDE).sort(sortOptions);
	return NextResponse.json(memberships);
}

export async function POST(req: NextRequest) {
	await connectDB();
	const data = await req.json();

	try {
		const session = await getServerSession(authOptions);
		const isAdmin = canAccessMemberships(session?.user?.role);

		// Extract family members from the main application data
		const { familyMembers = [], ...rawApplicantData } = data;
		const mainApplicantData = { ...rawApplicantData };

		if (!isAdmin) {
			for (const field of RESTRICTED_SIGNUP_FIELDS) {
				delete mainApplicantData[field];
			}
		}

		// Validate main applicant phone number (8 digits)
		if (!mainApplicantData.phone) {
			throw new Error("Phone number is required");
		}

		if (!/^\d{8}$/.test(String(mainApplicantData.phone).replace(/\D/g, ""))) {
			throw new Error("Phone number must be exactly 8 digits");
		}

		const normalizedMainPN = mainApplicantData.personalNumber
			? normalizePersonalNumber(String(mainApplicantData.personalNumber))
			: "";

		if (!normalizedMainPN || !/^\d{11}$/.test(normalizedMainPN)) {
			throw new Error("Personal number must be exactly 11 digits");
		}

		const initialResolution = resolveInitialMembership({
			personalNumber: normalizedMainPN,
			requestedType: mainApplicantData.membershipType,
			requestedStatus: mainApplicantData.membershipStatus,
			isAdmin,
		});

		if (!initialResolution.ok) {
			throw new Error(initialResolution.error);
		}

		if (familyMembers !== undefined && !Array.isArray(familyMembers)) {
			throw new Error("Invalid familyMembers format");
		}

		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		const validatedFamilyMembers: Array<{
			raw: FamilyMember;
			normalizedPN: string;
			membershipType: string;
			membershipStatus: string;
		}> = [];

		if (Array.isArray(familyMembers) && familyMembers.length > 0) {
			for (const familyMember of familyMembers) {
				if (!familyMember.firstName || !familyMember.lastName || !familyMember.personalNumber || !familyMember.email) {
					throw new Error(`Family member missing required fields: ${JSON.stringify(familyMember)}`);
				}

				const normalizedChildPN = normalizePersonalNumber(String(familyMember.personalNumber));
				if (!/^\d{11}$/.test(normalizedChildPN)) {
					throw new Error(`Family member personal number must be exactly 11 digits: ${familyMember.personalNumber}`);
				}

				const childAge = calculateAgeFromPersonalNumber(normalizedChildPN);
				if (!isChildAge(childAge)) {
					throw new Error(`Family member ${familyMember.firstName} ${familyMember.lastName} must be under ${ADULT_MINIMUM_AGE} years old. Adults (${ADULT_MINIMUM_AGE}+) must submit their own application.`);
				}

				if (!emailRegex.test(String(familyMember.email).trim())) {
					throw new Error(`Family member email address is not valid: ${familyMember.email}`);
				}

				if (familyMember.phone && !/^\d{8}$/.test(String(familyMember.phone).replace(/\D/g, ""))) {
					throw new Error(`Family member ${familyMember.firstName} ${familyMember.lastName} phone number must be exactly 8 digits: ${familyMember.phone}`);
				}

				const childResolution = resolveInitialMembership({
					personalNumber: normalizedChildPN,
					isAdmin: false,
				});
				if (!childResolution.ok) {
					throw new Error(childResolution.error);
				}

				validatedFamilyMembers.push({
					raw: familyMember,
					normalizedPN: normalizedChildPN,
					membershipType: childResolution.membershipType,
					membershipStatus: childResolution.membershipStatus,
				});
			}
		}

		// Check uniqueness across the submission and existing database records before any insert
		const candidatePNs = Array.from(
			new Set([normalizedMainPN, ...validatedFamilyMembers.map((fm) => fm.normalizedPN)].filter(Boolean)),
		);
		const existingWithSamePN = await Membership.find({ personalNumber: { $in: candidatePNs } })
			.select("personalNumber")
			.lean();

		const uniquenessCheck = validatePersonalNumberUniqueness(
			normalizedMainPN,
			validatedFamilyMembers.map((fm) => ({
				firstName: fm.raw.firstName,
				middleName: fm.raw.middleName,
				lastName: fm.raw.lastName,
				personalNumber: fm.normalizedPN,
			})),
			existingWithSamePN.map((doc) => String(doc.personalNumber || "")),
		);

		if (!uniquenessCheck.ok) {
			return NextResponse.json(
				{
					error: uniquenessCheck.error,
					conflictScope: uniquenessCheck.conflictScope,
					...(uniquenessCheck.familyIndex !== undefined ? { familyIndex: uniquenessCheck.familyIndex } : {}),
				},
				{ status: 409 },
			);
		}

		// Generate membership ID for main applicant
		const mainMembershipId = await generateMembershipId();
		const nowIso = new Date().toISOString();

		// Create membership for main applicant with single-source-of-truth type & status
		const mainMembershipData: Record<string, unknown> = {
			...mainApplicantData,
			personalNumber: normalizedMainPN,
			membershipId: mainMembershipId,
			membershipType: initialResolution.membershipType,
			membershipStatus: initialResolution.membershipStatus,
		};

		if (initialResolution.setGeneralMemberSince) {
			mainMembershipData.generalMemberSince = nowIso;
		}
		if (initialResolution.setActiveMemberSince) {
			mainMembershipData.activeMemberSince = nowIso;
		}
		if (initialResolution.setBoardTermStart) {
			mainMembershipData.boardTermStart = nowIso;
		}

		if (mainApplicantData.createdAt) {
			const parsedCreatedAt = new Date(mainApplicantData.createdAt);
			if (!isNaN(parsedCreatedAt.getTime())) {
				mainMembershipData.createdAt = parsedCreatedAt;
			}
		}
		const mainMembership = await Membership.create(mainMembershipData);

		// Add main applicant as subscriber
		await addSubscriberIfNotExists(mainApplicantData.email);

		// Create separate membership records for each family member (children under 15)
		const familyMemberships = [];

		for (const validatedChild of validatedFamilyMembers) {
			const familyMember = validatedChild.raw;
			const familyMembershipId = await generateMembershipId();

			// Create child membership record (Children + approved, sharing parent's address)
			const familyMemberData = {
				...mainApplicantData,
				membershipId: familyMembershipId,
				firstName: familyMember.firstName,
				middleName: familyMember.middleName || "",
				lastName: familyMember.lastName,
				personalNumber: validatedChild.normalizedPN,
				email: familyMember.email,
				phone: familyMember.phone || mainApplicantData.phone,
				membershipType: validatedChild.membershipType,
				membershipStatus: validatedChild.membershipStatus,
				familyMembers: [], // Don't include nested family members
			};

			const familyMembership = await Membership.create(familyMemberData);
			familyMemberships.push(familyMembership);

			// Add family member email as subscriber
			await addSubscriberIfNotExists(familyMember.email);
		}

		// Send welcome emails to all new members based on their member type
		try {
			// Send to main applicant
			const mainFamilyMemberNames = Array.isArray(familyMembers)
				? familyMembers.map((fm: FamilyMember) => [fm.firstName, fm.middleName, fm.lastName].filter(Boolean).join(" "))
				: [];
			await sendMemberWelcomeEmail(mainMembership, mainFamilyMemberNames);

			// Send to children only if they have a distinct email from the main applicant
			// (avoids duplicate inbox spam when parent's email is shared)
			const mainEmailLower = String(mainApplicantData.email || "").trim().toLowerCase();
			for (const familyMembership of familyMemberships) {
				const childEmailLower = String(familyMembership.email || "").trim().toLowerCase();
				if (childEmailLower && childEmailLower !== mainEmailLower) {
					await sendMemberWelcomeEmail(familyMembership, []);
				}
			}

			console.log(`Welcome emails processed for ${1 + familyMemberships.length} members based on their member types`);
		} catch (emailError) {
			console.error("Error sending welcome emails:", emailError);
			// Don't fail the membership creation if email fails
		}

		return NextResponse.json(
			{
				mainMembership: stripSensitiveMemberFields(mainMembership),
				familyMemberships: familyMemberships.map(stripSensitiveMemberFields),
				totalMembers: 1 + familyMemberships.length,
			},
			{ status: 201 },
		);
	} catch (error) {
		console.error("Membership creation error:", error);
		if (typeof error === "object" && error !== null && "code" in error && (error as { code?: number }).code === 11000) {
			return NextResponse.json({ error: "A membership with this personal number already exists." }, { status: 409 });
		}
		const errorMessage = error instanceof Error ? error.message : "Failed to create membership";
		return NextResponse.json({ error: errorMessage }, { status: 400 });
	}
}
