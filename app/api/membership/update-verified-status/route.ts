import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import { sendBRREGVerificationApprovalEmail } from '@/lib/email';
import { requireMembershipAdmin } from '@/lib/apiAuth';
import {
  calculateAgeFromPersonalNumber,
  createPasswordSetupToken,
  isAdultAge,
  isChildAge,
  normalizePersonalNumber,
  resolveMembershipUpdate,
} from '@/lib/membership';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireMembershipAdmin();
    if (auth.response) return auth.response;

    await connectDB();

    const body = await request.json();
    const rawNumbers = Array.isArray(body?.cleanPersonalNumbers)
      ? body.cleanPersonalNumbers
      : body?.verifiedPersonalNumbers;

    const reportingYear = Number.isInteger(Number(body?.reportingYear))
      ? Number(body.reportingYear)
      : new Date().getFullYear();
    const remarks = typeof body?.remarks === 'string' ? body.remarks.trim() : '';
    const adminName = auth.session?.user?.fullName || auth.session?.user?.name || 'Admin';

    if (!rawNumbers || !Array.isArray(rawNumbers)) {
      return NextResponse.json(
        { error: 'cleanPersonalNumbers array is required' },
        { status: 400 }
      );
    }

    const normalizedVerifiedPNs = rawNumbers
      .map((pn: unknown) => normalizePersonalNumber(String(pn ?? '')))
      .filter((pn: string) => /^\d{11}$/.test(pn));

    if (normalizedVerifiedPNs.length === 0) {
      return NextResponse.json(
        { error: 'No valid 11-digit personal numbers provided' },
        { status: 400 }
      );
    }

    // Fetch all matched clean non-blocked members (Children, General, Active, Executive, Advisor)
    const verifiedMembers = await Membership.find({
      personalNumber: { $in: normalizedVerifiedPNs },
      membershipStatus: { $ne: 'blocked' },
    }).select(
      'membershipId firstName lastName email personalNumber membershipType membershipStatus osloVerificationStatus activeMemberSince generalMemberSince boardTermStart',
    );

    const emailResults: Array<{ email: string; status: 'sent' | 'failed'; error?: string }> = [];
    let promotedToActiveCount = 0;
    let childrenVerifiedCount = 0;
    let alreadyApprovedVerifiedCount = 0;

    for (const member of verifiedMembers) {
      const age = calculateAgeFromPersonalNumber(member.personalNumber);
      const isChild = isChildAge(age);
      const isAdult = isAdultAge(age);
      const keepAsChild = isChild || (member.membershipType === 'Children' && !isAdult);

      // Determine target transition via Single Source of Truth:
      // - Under 15 (or Children not yet 15): keep as Children + approved, mark osloVerificationStatus = 'verified' (never Active, no login/setup email)
      // - 15+ General (or aged-out Children who turned 15): promote to Active + approved + setup email
      // - Already Active/Executive/Advisor: mark osloVerificationStatus = 'verified' without re-sending setup email
      const patch = keepAsChild
        ? { membershipType: 'Children', membershipStatus: 'approved' }
        : member.membershipType === 'General' || (member.membershipType === 'Children' && isAdult)
          ? { membershipType: 'Active', membershipStatus: 'approved' }
          : { membershipStatus: 'approved' };

      const transition = resolveMembershipUpdate(member, patch);
      if (!transition.ok) {
        console.warn(`Skipping verification update for ${member.membershipId || member._id}: ${transition.error}`);
        continue;
      }

      const now = new Date();
      const updateFields: Record<string, unknown> = {
        membershipType: transition.membershipType,
        membershipStatus: transition.membershipStatus,
        osloVerificationStatus: 'verified',
        osloVerificationReason: '',
        osloVerificationNote: remarks,
        osloVerificationUpdatedAt: now,
        lastBrregCheckedYear: reportingYear,
        lastBrregVerifiedYear: reportingYear,
      };

      if (transition.setActiveMemberSince) {
        updateFields.activeMemberSince = now;
      }
      if (transition.setGeneralMemberSince) {
        updateFields.generalMemberSince = now;
      }
      if (transition.setBoardTermStart) {
        updateFields.boardTermStart = now;
      }

      let setupToken: string | null = null;
      if (transition.shouldIssueSetupToken) {
        const created = createPasswordSetupToken(24);
        setupToken = created.token;
        updateFields.passwordSetupToken = created.token;
        updateFields.passwordSetupTokenExpiry = created.expiry;
      }

      await Membership.updateOne(
        { _id: member._id },
        {
          $set: updateFields,
          $push: {
            brregHistory: {
              year: reportingYear,
              status: 'verified',
              reasonCode: '',
              rawReason: 'GYLDIG',
              remark: remarks || `Verified in ${reportingYear} BRREG check`,
              checkedAt: now,
              checkedBy: adminName,
            },
          },
        },
      );

      if (transition.membershipType === 'Children') {
        childrenVerifiedCount++;
      } else if (transition.shouldSendApprovalEmail && setupToken) {
        promotedToActiveCount++;
        try {
          await sendBRREGVerificationApprovalEmail({
            name: `${member.firstName} ${member.lastName}`,
            email: member.email,
            setupToken,
            preferredLanguage: member.preferredLanguage,
          });
          emailResults.push({ email: member.email, status: 'sent' });
        } catch (error) {
          console.error(`Failed to send email to ${member.email}:`, error);
          emailResults.push({
            email: member.email,
            status: 'failed',
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      } else {
        alreadyApprovedVerifiedCount++;
      }
    }

    const successfulEmails = emailResults.filter((r) => r.status === 'sent').length;
    const failedEmails = emailResults.filter((r) => r.status === 'failed').length;

    return NextResponse.json({
      success: true,
      results: {
        verifiedUpdated: verifiedMembers.length,
        promotedToActiveCount,
        childrenVerifiedCount,
        alreadyApprovedVerifiedCount,
        emailsSent: successfulEmails,
        emailsFailed: failedEmails,
        message: `Verified ${verifiedMembers.length} clean members (${promotedToActiveCount} General → Active with ${successfulEmails} approval emails, ${childrenVerifiedCount} Children verified, ${alreadyApprovedVerifiedCount} already-active verified). ${failedEmails} emails failed.`,
      },
    });
  } catch (error) {
    console.error('Update verified status error:', error);
    return NextResponse.json(
      { error: 'Internal server error while updating verification status' },
      { status: 500 },
    );
  }
}
