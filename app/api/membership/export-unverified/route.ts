import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import AuditLog from '@/models/AuditLog.Model';
import { requireMembershipAdmin } from '@/lib/apiAuth';
import { verifySameOriginMutation } from '@/lib/requestSecurity';
import { DEFAULT_BRREG_REJECTION_NOTE, normalizePersonalNumber, toCsv } from '@/lib/membership';
import {
  EXPORT_VERIFICATION_HEADER,
  consumeExportGrant,
  getRequestMetadata,
  recordExportAuditEvent,
  resolveAdminVerificationActor,
} from '@/lib/membership/exportVerification';

interface ExportFlaggedItem {
  personalNumber: string;
  reason?: string;
}

export async function POST(request: NextRequest) {
  let auditLog = null;

  try {
    const csrfError = verifySameOriginMutation(request);
    if (csrfError) return csrfError;

    const auth = await requireMembershipAdmin();
    if (auth.response) return auth.response;

    const actor = await resolveAdminVerificationActor(auth.session!.user);
    if (!actor) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 404 });
    }

    const { ipAddress, userAgent } = getRequestMetadata(request);
    const verificationToken = request.headers.get(EXPORT_VERIFICATION_HEADER);

    const grant = await consumeExportGrant({
      token: verificationToken,
      userId: actor.id,
      allowedTypes: ['export_flagged_members'],
    });

    if (!grant) {
      await recordExportAuditEvent({
        action: 'export_flagged_members',
        actor,
        status: 'failed',
        ipAddress,
        userAgent,
        details: {
          summary: 'Blocked BRREG flagged members export without valid OTP verification grant',
        },
        errorMessage: 'Missing, expired, or already-used OTP verification token',
      });
      return NextResponse.json(
        {
          error: 'Reason and mobile OTP verification are required before exporting member data.',
          requiresVerification: true,
        },
        { status: 403 },
      );
    }

    await connectDB();

    const body = await request.json();
    const rawItems: ExportFlaggedItem[] = Array.isArray(body?.flaggedMembers)
      ? body.flaggedMembers
      : Array.isArray(body?.unverifiedPersonalNumbers)
        ? body.unverifiedPersonalNumbers.map((pn: unknown) => ({ personalNumber: String(pn ?? '') }))
        : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: 'flaggedMembers array is required' },
        { status: 400 }
      );
    }

    const reasonByPN = new Map<string, string>();
    const normalizedPNs: string[] = [];

    for (const item of rawItems) {
      const pn = normalizePersonalNumber(String(item?.personalNumber ?? ''));
      if (/^\d{11}$/.test(pn)) {
        normalizedPNs.push(pn);
        if (item?.reason?.trim()) {
          reasonByPN.set(pn, item.reason.trim());
        }
      }
    }

    auditLog = new AuditLog({
      action: 'export_flagged_members',
      user: {
        id: actor.id,
        name: actor.name,
        email: actor.email,
        role: actor.role,
      },
      details: {
        reason: grant.reason,
        verifiedPhoneMasked: grant.verifiedPhoneMasked,
        otpVerifiedAt: grant.otpVerifiedAt,
        exportGrantId: grant._id,
        exportType: grant.exportType,
        summary: `Requested ${normalizedPNs.length} flagged member(s)`,
      },
      ipAddress,
      userAgent,
      status: 'initiated',
    });
    await auditLog.save();

    const flaggedMembers = await Membership.find({
      personalNumber: { $in: normalizedPNs },
      membershipStatus: { $ne: 'blocked' },
    })
      .select('membershipId firstName lastName email phone address city postalCode personalNumber membershipType membershipStatus osloVerificationStatus osloVerificationReason osloVerificationNote lastBrregCheckedYear createdAt')
      .lean();

    if (flaggedMembers.length === 0) {
      await AuditLog.findByIdAndUpdate(auditLog._id, {
        status: 'failed',
        errorMessage: 'No flagged members found',
      });
      return NextResponse.json(
        { error: 'No flagged members found' },
        { status: 404 }
      );
    }

    const csvRows = flaggedMembers.map((member) => ({
      MembershipId: member.membershipId || '',
      FirstName: member.firstName,
      LastName: member.lastName,
      Email: member.email,
      Phone: member.phone,
      Address: member.address,
      City: member.city,
      PostalCode: member.postalCode,
      PersonalNumber: member.personalNumber,
      MembershipType: member.membershipType,
      MembershipStatus: member.membershipStatus,
      BRREGStatus: member.osloVerificationStatus,
      BRREGReason: member.osloVerificationReason || '',
      BRREGNote:
        reasonByPN.get(member.personalNumber) ||
        member.osloVerificationNote ||
        DEFAULT_BRREG_REJECTION_NOTE,
      LastCheckedYear: member.lastBrregCheckedYear || '',
      RegistrationDate: member.createdAt ? new Date(member.createdAt).toISOString().split('T')[0] : '',
    }));

    const filename = `brreg-rejected-members-${new Date().toISOString().split('T')[0]}.csv`;
    const csvContent = '\uFEFF' + toCsv(csvRows);
    const buffer = Buffer.from(csvContent, 'utf-8');

    await AuditLog.findByIdAndUpdate(auditLog._id, {
      status: 'completed',
      'details.totalRows': flaggedMembers.length,
      'details.fileName': filename,
      'details.fileSize': buffer.length,
    });

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        Pragma: 'no-cache',
      },
    });
  } catch (error) {
    console.error('Export flagged members error:', error);
    try {
      if (auditLog && auditLog._id) {
        await AuditLog.findByIdAndUpdate(auditLog._id, {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    } catch (auditError) {
      console.error('Failed to update audit log:', auditError);
    }
    return NextResponse.json(
      { error: 'Internal server error while exporting flagged members' },
      { status: 500 }
    );
  }
}
