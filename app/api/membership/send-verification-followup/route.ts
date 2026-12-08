import { NextRequest, NextResponse } from 'next/server';
import Membership from '@/models/Membership.Model';
import connectDB from '@/lib/mongodb';
import { sendVerificationFollowupEmail } from '@/lib/email';
import { requireMembershipAdmin } from '@/lib/apiAuth';
import { DEFAULT_BRREG_REJECTION_NOTE, normalizePersonalNumber } from '@/lib/membership';

interface FlaggedPayloadItem {
  personalNumber: string;
  reason?: string;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireMembershipAdmin();
    if (auth.response) return auth.response;

    await connectDB();

    const body = await request.json();
    const flaggedMembersPayload: FlaggedPayloadItem[] = Array.isArray(body?.flaggedMembers)
      ? body.flaggedMembers
      : Array.isArray(body?.unverifiedPersonalNumbers)
        ? body.unverifiedPersonalNumbers.map((pn: unknown) => ({ personalNumber: String(pn ?? '') }))
        : [];

    if (flaggedMembersPayload.length === 0) {
      return NextResponse.json(
        { error: 'flaggedMembers array is required' },
        { status: 400 }
      );
    }

    const reasonByPN = new Map<string, string>();
    const normalizedPNs: string[] = [];

    for (const item of flaggedMembersPayload) {
      const pn = normalizePersonalNumber(String(item?.personalNumber ?? ''));
      if (/^\d{11}$/.test(pn)) {
        normalizedPNs.push(pn);
        if (item?.reason?.trim()) {
          reasonByPN.set(pn, item.reason.trim());
        }
      }
    }

    const flaggedMembers = await Membership.find({
      personalNumber: { $in: normalizedPNs },
      membershipStatus: { $ne: 'blocked' },
    }).select('firstName lastName email personalNumber membershipType osloVerificationStatus osloVerificationNote');

    if (flaggedMembers.length === 0) {
      return NextResponse.json(
        { error: 'No matching flagged members found' },
        { status: 404 }
      );
    }

    // Group by lowercase email so shared family emails (parent + child) receive one combined follow-up email
    const membersByEmail = new Map<
      string,
      {
        recipientEmail: string;
        affectedMembers: Array<{ name: string; personalNumber: string; reason: string; membershipType?: string }>;
      }
    >();

    for (const member of flaggedMembers) {
      const emailKey = String(member.email || '').trim().toLowerCase();
      if (!emailKey) continue;

      const reason =
        reasonByPN.get(member.personalNumber) ||
        member.osloVerificationNote ||
        DEFAULT_BRREG_REJECTION_NOTE;

      const entry: {
        recipientEmail: string;
        affectedMembers: Array<{ name: string; personalNumber: string; reason: string; membershipType?: string }>;
      } = membersByEmail.get(emailKey) || {
        recipientEmail: member.email.trim(),
        affectedMembers: [],
      };
      entry.affectedMembers.push({
        name: `${member.firstName} ${member.lastName}`,
        personalNumber: member.personalNumber,
        reason,
        membershipType: member.membershipType,
      });
      membersByEmail.set(emailKey, entry);
    }

    const emailResults: Array<{ email: string; status: 'sent' | 'failed'; error?: string }> = [];

    for (const group of membersByEmail.values()) {
      const primary = group.affectedMembers[0];
      try {
        await sendVerificationFollowupEmail({
          name: primary.name,
          email: group.recipientEmail,
          personalNumber: primary.personalNumber,
          reason: primary.reason,
          affectedMembers: group.affectedMembers,
        });
        emailResults.push({ email: group.recipientEmail, status: 'sent' });
      } catch (emailError) {
        console.error(`Failed to send follow-up email to ${group.recipientEmail}:`, emailError);
        emailResults.push({
          email: group.recipientEmail,
          status: 'failed',
          error: emailError instanceof Error ? emailError.message : 'Unknown error',
        });
      }
    }

    // Preserve "rejected" if already rejected; otherwise set "follow_up_needed"
    const now = new Date();
    for (const member of flaggedMembers) {
      const nextStatus =
        member.osloVerificationStatus === 'rejected' ? 'rejected' : 'follow_up_needed';
      const nextNote =
        reasonByPN.get(member.personalNumber) ||
        member.osloVerificationNote ||
        DEFAULT_BRREG_REJECTION_NOTE;

      await Membership.updateOne(
        { _id: member._id },
        {
          $set: {
            osloVerificationStatus: nextStatus,
            osloVerificationNote: nextNote,
            osloVerificationUpdatedAt: now,
          },
        }
      );
    }

    const successfulEmails = emailResults.filter((r) => r.status === 'sent').length;
    const failedEmails = emailResults.filter((r) => r.status === 'failed').length;

    return NextResponse.json({
      success: true,
      results: {
        totalMembers: flaggedMembers.length,
        uniqueEmailsCount: membersByEmail.size,
        emailsSent: successfulEmails,
        emailsFailed: failedEmails,
        emailResults,
        message: `Sent ${successfulEmails} follow-up email(s) covering ${flaggedMembers.length} flagged member(s). ${failedEmails} failed.`,
      },
    });
  } catch (error) {
    console.error('Send verification followup error:', error);
    return NextResponse.json(
      { error: 'Internal server error while sending follow-up emails' },
      { status: 500 }
    );
  }
}
