import Membership from "@/models/Membership.Model";
import Subscriber from "@/models/Subscriber.Model";
import generateMembershipId from "@/lib/membershipIdGenerator";
import {
	sendChildrenMemberWelcomeEmail,
	sendGeneralMemberWelcomeEmailNepali,
	sendWelcomeEmail,
} from "@/lib/email";
import {
	ADULT_MINIMUM_AGE,
	calculateAgeFromPersonalNumber,
	createPasswordSetupToken,
	isChildAge,
	isLoginEligibleType,
	normalizePersonalNumber,
	resolveInitialMembership,
} from "./index";
import {
	buildExistingChildrenSummaries,
	type ExistingChildSummary,
} from "./parentVerification";

export type { ExistingChildSummary };

export interface FamilyMemberPayload {
	firstName: string;
	middleName?: string;
	lastName: string;
	personalNumber: string;
	email: string;
	phone?: string;
}

export interface ValidatedChildMember {
	raw: FamilyMemberPayload;
	normalizedPN: string;
	membershipType: string;
	membershipStatus: string;
}

export interface MemberDocumentForEmail {
	_id: string;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	membershipId: string;
	membershipType: string;
	preferredLanguage?: "en" | "ne";
}

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findExistingChildrenForParent(parent: {
	personalNumber?: string;
	email?: string;
	familyMembers?: Array<{ personalNumber?: string }>;
}): Promise<ExistingChildSummary[]> {
	const familyPNs = (parent.familyMembers || [])
		.map((fm) => normalizePersonalNumber(String(fm?.personalNumber || "")))
		.filter((pn) => /^\d{11}$/.test(pn));
	const parentEmail = String(parent.email || "").trim();

	const orConditions: Array<Record<string, unknown>> = [];
	if (familyPNs.length > 0) {
		orConditions.push({ personalNumber: { $in: familyPNs } });
	}
	if (parentEmail) {
		orConditions.push({
			email: { $regex: new RegExp(`^${escapeRegex(parentEmail)}$`, "i") },
			membershipType: "Children",
		});
	}

	if (orConditions.length === 0) {
		return [];
	}

	const matchedDocs = await Membership.find({
		$or: orConditions,
		membershipStatus: { $ne: "blocked" },
	})
		.select("membershipId firstName middleName lastName personalNumber membershipType membershipStatus")
		.sort({ createdAt: 1 })
		.lean<
			Array<{
				membershipId?: string;
				firstName?: string;
				middleName?: string;
				lastName?: string;
				personalNumber?: string;
				membershipType?: string;
				membershipStatus?: string;
			}>
		>();

	return buildExistingChildrenSummaries(matchedDocs, parent.personalNumber);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function stripSensitiveMemberFields(
	doc: { toObject?: () => Record<string, unknown> } & Record<string, unknown>,
) {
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

export async function addSubscriberIfNotExists(email: string): Promise<void> {
	try {
		const trimmedEmail = String(email || "").trim();
		if (!trimmedEmail) return;
		const existingSubscriber = await Subscriber.findOne({ subscriber: trimmedEmail });
		if (!existingSubscriber) {
			await Subscriber.create({ subscriber: trimmedEmail });
			console.log(`New subscriber added: ${trimmedEmail}`);
		}
	} catch (error) {
		console.error(`Error adding subscriber ${email}:`, error);
	}
}

export async function sendMemberWelcomeEmail(
	member: MemberDocumentForEmail,
	familyMembers: string[] = [],
): Promise<void> {
	try {
		const memberName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");

		if (isLoginEligibleType(member.membershipType)) {
			const { token: setupToken, expiry: tokenExpiry } = createPasswordSetupToken(24);
			await Membership.findByIdAndUpdate(member._id, {
				passwordSetupToken: setupToken,
				passwordSetupTokenExpiry: tokenExpiry,
				membershipStatus: "approved",
			});

			await sendWelcomeEmail({
				name: memberName,
				email: member.email,
				setupToken,
				familyMembers,
				preferredLanguage: member.preferredLanguage,
			});

			console.log(`Password setup email sent to ${member.membershipType} member: ${member.email}`);
		} else if (member.membershipType === "Children") {
			await sendChildrenMemberWelcomeEmail({
				name: memberName,
				email: member.email,
				membershipId: member.membershipId,
				preferredLanguage: member.preferredLanguage,
			});

			console.log(`Children welcome email sent to: ${member.email}`);
		} else {
			await sendGeneralMemberWelcomeEmailNepali({
				name: memberName,
				email: member.email,
				membershipId: member.membershipId,
				familyMembers,
				preferredLanguage: member.preferredLanguage,
			});

			console.log(`General welcome email sent to ${member.membershipType} member: ${member.email}`);
		}
	} catch (error) {
		console.error(`Error sending welcome email to ${member.email}:`, error);
	}
}

export function validateChildFamilyMembers(familyMembers: unknown): ValidatedChildMember[] {
	if (familyMembers === undefined) return [];
	if (!Array.isArray(familyMembers)) {
		throw new Error("Invalid familyMembers format");
	}

	const validated: ValidatedChildMember[] = [];
	for (const familyMember of familyMembers as FamilyMemberPayload[]) {
		if (
			!familyMember?.firstName?.trim() ||
			!familyMember?.lastName?.trim() ||
			!familyMember?.personalNumber ||
			!familyMember?.email?.trim()
		) {
			throw new Error(`Family member missing required fields: ${JSON.stringify(familyMember)}`);
		}

		const normalizedChildPN = normalizePersonalNumber(String(familyMember.personalNumber));
		if (!/^\d{11}$/.test(normalizedChildPN)) {
			throw new Error(`Family member personal number must be exactly 11 digits: ${familyMember.personalNumber}`);
		}

		const childAge = calculateAgeFromPersonalNumber(normalizedChildPN);
		if (!isChildAge(childAge)) {
			throw new Error(
				`Family member ${familyMember.firstName} ${familyMember.lastName} must be under ${ADULT_MINIMUM_AGE} years old. Adults (${ADULT_MINIMUM_AGE}+) must submit their own application.`,
			);
		}

		const trimmedEmail = String(familyMember.email).trim();
		if (!EMAIL_REGEX.test(trimmedEmail)) {
			throw new Error(`Family member email address is not valid: ${familyMember.email}`);
		}

		const cleanedPhone = familyMember.phone ? String(familyMember.phone).replace(/\D/g, "") : "";
		if (familyMember.phone && !/^\d{8}$/.test(cleanedPhone)) {
			throw new Error(
				`Family member ${familyMember.firstName} ${familyMember.lastName} phone number must be exactly 8 digits: ${familyMember.phone}`,
			);
		}

		const childResolution = resolveInitialMembership({
			personalNumber: normalizedChildPN,
			isAdmin: false,
		});
		if (!childResolution.ok) {
			throw new Error(childResolution.error);
		}

		validated.push({
			raw: {
				firstName: familyMember.firstName.trim(),
				middleName: familyMember.middleName?.trim() || "",
				lastName: familyMember.lastName.trim(),
				personalNumber: normalizedChildPN,
				email: trimmedEmail,
				phone: cleanedPhone,
			},
			normalizedPN: normalizedChildPN,
			membershipType: childResolution.membershipType,
			membershipStatus: childResolution.membershipStatus,
		});
	}

	return validated;
}

export async function createChildMembershipsForParent(options: {
	baseApplicantData: Record<string, unknown>;
	validatedChildren: ValidatedChildMember[];
}) {
	const { baseApplicantData, validatedChildren } = options;
	const familyMemberships = [];

	for (const validatedChild of validatedChildren) {
		const familyMember = validatedChild.raw;
		const familyMembershipId = await generateMembershipId();

		const familyMemberData = {
			...baseApplicantData,
			membershipId: familyMembershipId,
			firstName: familyMember.firstName,
			middleName: familyMember.middleName || "",
			lastName: familyMember.lastName,
			personalNumber: validatedChild.normalizedPN,
			email: familyMember.email,
			phone: familyMember.phone || baseApplicantData.phone,
			membershipType: validatedChild.membershipType,
			membershipStatus: validatedChild.membershipStatus,
			familyMembers: [],
		};

		const familyMembership = await Membership.create(familyMemberData);
		familyMemberships.push(familyMembership);

		await addSubscriberIfNotExists(familyMember.email);
	}

	return familyMemberships;
}
