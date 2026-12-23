import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { sendActiveMemberApprovalEmail, sendActiveMemberApprovalEmailEnglish } from "@/lib/email";
import { resolveRecipientLanguage } from "@/lib/communicationLanguage";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import { createPasswordSetupToken, normalizePersonalNumber, resolveMembershipUpdate } from "@/lib/membership";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
	const auth = await requireMembershipAdmin();
	if (auth.response) return auth.response;

	const { id } = await context.params;

	await connectDB();

	const membership = await Membership.findById(id).select(
		"-password -passwordSetupToken -passwordSetupTokenExpiry -passwordResetToken -emailVerificationToken -emailVerificationTokenExpiry",
	);

	if (!membership) {
		return NextResponse.json({ error: "Not found" }, { status: 404 });
	}

	return NextResponse.json(membership);
}

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
	const auth = await requireMembershipAdmin();
	if (auth.response) return auth.response;

	const { id } = await context.params;
	await connectDB();
	const data = await req.json();

	// Debug logging
	console.log("PUT /api/membership/[id] - Received data:", JSON.stringify(data, null, 2));
	console.log("Position field in request:", data.position);

	// Find the membership before update to check status change
	const existingMembership = await Membership.findById(id);
	if (!existingMembership) {
		return NextResponse.json({ error: "Not found" }, { status: 404 });
	}

	// Handle membership approval logic
	const updateData = { ...data };

	// If personal number contains asterisks (masked), remove it from update data
	// Personal number should not be changed during edit
	if (updateData.personalNumber && updateData.personalNumber.includes("*")) {
		delete updateData.personalNumber;
	} else if (updateData.personalNumber !== undefined) {
		const normalizedPN = normalizePersonalNumber(String(updateData.personalNumber));
		if (!/^\d{11}$/.test(normalizedPN)) {
			return NextResponse.json({ error: "Personal number must be exactly 11 digits." }, { status: 400 });
		}
		const duplicateMember = await Membership.findOne({
			personalNumber: normalizedPN,
			_id: { $ne: id },
		})
			.select("_id")
			.lean();
		if (duplicateMember) {
			return NextResponse.json({ error: "Another membership with this personal number already exists." }, { status: 409 });
		}
		updateData.personalNumber = normalizedPN;
	}

	// Handle createdAt / joined date update if supplied
	if (updateData.createdAt !== undefined) {
		if (updateData.createdAt) {
			const parsedCreatedAt = new Date(updateData.createdAt);
			if (isNaN(parsedCreatedAt.getTime())) {
				return NextResponse.json({ error: "Invalid joined date format" }, { status: 400 });
			}
			// Allow up to 24 hours in the future to account for time zones
			if (parsedCreatedAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
				return NextResponse.json({ error: "Joined date cannot be in the future" }, { status: 400 });
			}
			updateData.createdAt = parsedCreatedAt;
		} else {
			delete updateData.createdAt;
		}
	}

	// Single Source of Truth for membership type & status transitions
	const transition = resolveMembershipUpdate(existingMembership, {
		membershipType: data.membershipType,
		membershipStatus: data.membershipStatus,
	});

	if (!transition.ok) {
		return NextResponse.json({ error: transition.error }, { status: 400 });
	}

	updateData.membershipType = transition.membershipType;
	updateData.membershipStatus = transition.membershipStatus;

	if (
		(data.osloVerificationStatus !== undefined &&
			data.osloVerificationStatus !== existingMembership.osloVerificationStatus) ||
		(data.osloVerificationReason !== undefined &&
			data.osloVerificationReason !== existingMembership.osloVerificationReason) ||
		(data.osloVerificationNote !== undefined &&
			data.osloVerificationNote !== existingMembership.osloVerificationNote)
	) {
		updateData.osloVerificationUpdatedAt = new Date();
	}

	if (data.osloVerificationStatus === "verified" && data.osloVerificationReason === undefined) {
		updateData.osloVerificationReason = "";
	}

	const nowIso = new Date().toISOString();
	if (transition.setBoardTermStart) {
		updateData.boardTermStart = nowIso;
	}
	if (transition.setGeneralMemberSince) {
		updateData.generalMemberSince = nowIso;
	}
	if (transition.setActiveMemberSince) {
		updateData.activeMemberSince = nowIso;
	}

	if (transition.shouldIssueSetupToken) {
		const { token, expiry } = createPasswordSetupToken(24);
		updateData.passwordSetupToken = token;
		updateData.passwordSetupTokenExpiry = expiry;
	}

	console.log("Update data being sent to MongoDB:", JSON.stringify(updateData, null, 2));

	const membership = await Membership.findByIdAndUpdate(id, updateData, { new: true });

	// Debug logging after update
	console.log(
		"Updated membership data:",
		JSON.stringify(
			{
				_id: membership._id,
				name: `${membership.firstName} ${membership.lastName}`,
				position: membership.position,
				membershipType: membership.membershipType,
				membershipStatus: membership.membershipStatus,
			},
			null,
			2,
		),
	);

	let emailSent = false;
	let emailError: string | null = null;

	// If membership is being approved or upgraded to Active
	if (transition.shouldSendApprovalEmail && updateData.passwordSetupToken) {
		try {
			// Send Active Member approval email with password setup link
			const fullName = [membership.firstName, membership.middleName, membership.lastName].filter(Boolean).join(" ");

			// Resolve recipient's saved communication language preference (fallback to referer locale)
			const referer = req.headers.get("referer") || "";
			const preferredLanguage = await resolveRecipientLanguage({
				email: membership.email,
				explicitLanguage: (membership as { preferredLanguage?: string }).preferredLanguage,
				fallbackLocale: referer,
			});

			// Extract family member names if they exist
			const familyMemberNames = existingMembership.familyMembers && existingMembership.familyMembers.length > 0 ? existingMembership.familyMembers.map((fm: { firstName?: string; lastName?: string }) => [fm.firstName, fm.lastName].filter(Boolean).join(" ")) : [];

			// Use single-language approval email matching member preference
			if (preferredLanguage === "en") {
				await sendActiveMemberApprovalEmailEnglish({
					name: fullName,
					email: membership.email,
					setupToken: updateData.passwordSetupToken as string,
					familyMembers: familyMemberNames,
				});
			} else {
				await sendActiveMemberApprovalEmail({
					name: fullName,
					email: membership.email,
					setupToken: updateData.passwordSetupToken as string,
					familyMembers: familyMemberNames,
				});
			}

			emailSent = true;
			console.log(`Welcome approval email successfully sent to ${membership.email}`);
		} catch (error: unknown) {
			console.error("Error sending welcome email:", error);
			emailSent = false;
			emailError = error instanceof Error ? error.message : "Failed to send welcome email";
		}
	}

	return NextResponse.json({
		...membership.toObject(),
		emailSent,
		emailError,
	});
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
	const auth = await requireMembershipAdmin();
	if (auth.response) return auth.response;

	const { id } = await context.params;
	await connectDB();
	const membership = await Membership.findByIdAndDelete(id);
	if (!membership) return NextResponse.json({ error: "Not found" }, { status: 404 });
	return NextResponse.json({ message: "Deleted successfully" });
}
