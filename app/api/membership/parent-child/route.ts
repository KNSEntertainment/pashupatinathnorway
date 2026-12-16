import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { normalizePersonalNumber, validatePersonalNumberUniqueness } from "@/lib/membership";
import {
	validateParentEligibilityForAddChild,
	verifyParentAddChildToken,
} from "@/lib/membership/parentVerification";
import {
	createChildMembershipsForParent,
	sendMemberWelcomeEmail,
	stripSensitiveMemberFields,
	validateChildFamilyMembers,
} from "@/lib/membership/serverHelpers";

export async function POST(req: NextRequest) {
	await connectDB();

	try {
		const data = await req.json();
		const parentVerificationToken =
			typeof data?.parentVerificationToken === "string" ? data.parentVerificationToken.trim() : "";
		const agreeTerms = Boolean(data?.agreeTerms);
		const familyMembers = data?.familyMembers;

		if (!parentVerificationToken) {
			return NextResponse.json(
				{ error: "Parent phone verification is required before adding a child." },
				{ status: 401 },
			);
		}

		const tokenPayload = await verifyParentAddChildToken(parentVerificationToken);
		if (!tokenPayload) {
			return NextResponse.json(
				{ error: "Your verification session expired. Please verify your phone number again." },
				{ status: 401 },
			);
		}

		if (!agreeTerms) {
			return NextResponse.json(
				{ error: "You must agree to the terms and conditions." },
				{ status: 400 },
			);
		}

		const parent = await Membership.findById(tokenPayload.parentId).lean<{
			_id: unknown;
			membershipId?: string;
			membershipType?: string;
			membershipStatus?: string;
			personalNumber?: string;
			phone?: string;
			address?: string;
			city?: string;
			postalCode?: string;
			bydel?: string;
			kommune?: string;
			fylke?: string;
			familyMembers?: Array<{ personalNumber?: string }>;
		} | null>();

		const eligibility = validateParentEligibilityForAddChild(parent, tokenPayload.parentPhone);
		if (!eligibility.ok || eligibility.parentPersonalNumber !== tokenPayload.parentPersonalNumber) {
			return NextResponse.json(
				{ error: "Parent verification could not be confirmed. Please try again." },
				{ status: 403 },
			);
		}

		const validatedChildren = validateChildFamilyMembers(familyMembers);
		if (validatedChildren.length === 0) {
			return NextResponse.json(
				{ error: "Please add at least one child under 15 years old." },
				{ status: 400 },
			);
		}

		const candidatePNs = Array.from(
			new Set(validatedChildren.map((child) => child.normalizedPN).filter(Boolean)),
		);
		const existingWithSamePN = await Membership.find({ personalNumber: { $in: candidatePNs } })
			.select("personalNumber")
			.lean();

		const uniquenessCheck = validatePersonalNumberUniqueness(
			eligibility.parentPersonalNumber,
			validatedChildren.map((child) => ({
				firstName: child.raw.firstName,
				middleName: child.raw.middleName,
				lastName: child.raw.lastName,
				personalNumber: child.normalizedPN,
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

		// Inherit verified household fields directly from the parent's DB record
		const baseApplicantData: Record<string, unknown> = {
			phone: eligibility.parentPhoneDigits,
			address: parent!.address,
			city: parent!.city,
			postalCode: parent!.postalCode,
			bydel: parent!.bydel || "",
			kommune: parent!.kommune || "",
			fylke: parent!.fylke || "",
			agreeTerms: true,
		};

		const createdChildren = await createChildMembershipsForParent({
			baseApplicantData,
			validatedChildren,
		});

		// Append newly registered children to the parent's familyMembers reference list
		const existingParentFamilyPNs = new Set(
			(parent!.familyMembers || []).map((fm) => normalizePersonalNumber(String(fm?.personalNumber || ""))),
		);
		const newFamilyEntries = validatedChildren
			.filter((child) => !existingParentFamilyPNs.has(child.normalizedPN))
			.map((child) => ({
				firstName: child.raw.firstName,
				middleName: child.raw.middleName || "",
				lastName: child.raw.lastName,
				personalNumber: child.normalizedPN,
				email: child.raw.email,
				phone: child.raw.phone || eligibility.parentPhoneDigits,
			}));

		if (newFamilyEntries.length > 0) {
			await Membership.findByIdAndUpdate(parent!._id, {
				$push: { familyMembers: { $each: newFamilyEntries } },
			});
		}

		// Send Children welcome email with each child's Membership ID
		try {
			for (const childDoc of createdChildren) {
				await sendMemberWelcomeEmail(childDoc, []);
			}
		} catch (emailError) {
			console.error("Error sending child welcome emails:", emailError);
		}

		return NextResponse.json(
			{
				parentMembershipId: parent!.membershipId || "",
				familyMemberships: createdChildren.map(stripSensitiveMemberFields),
				totalMembers: createdChildren.length,
			},
			{ status: 201 },
		);
	} catch (error) {
		console.error("[POST /api/membership/parent-child] Error:", error);
		if (typeof error === "object" && error !== null && "code" in error && (error as { code?: number }).code === 11000) {
			return NextResponse.json({ error: "A membership with this personal number already exists." }, { status: 409 });
		}
		const errorMessage = error instanceof Error ? error.message : "Failed to register child membership";
		return NextResponse.json({ error: errorMessage }, { status: 400 });
	}
}
