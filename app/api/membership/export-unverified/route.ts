import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import { requireMembershipAdmin } from '@/lib/apiAuth';
import { DEFAULT_BRREG_REJECTION_NOTE, normalizePersonalNumber, toCsv } from '@/lib/membership';

interface ExportFlaggedItem {
  personalNumber: string;
  reason?: string;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireMembershipAdmin();
    if (auth.response) return auth.response;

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

    const flaggedMembers = await Membership.find({
      personalNumber: { $in: normalizedPNs },
      membershipStatus: { $ne: 'blocked' },
    })
      .select('membershipId firstName lastName email phone address city postalCode personalNumber membershipType membershipStatus osloVerificationStatus osloVerificationReason osloVerificationNote lastBrregCheckedYear createdAt')
      .lean();

    if (flaggedMembers.length === 0) {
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

    const csvContent = toCsv(csvRows);
    const buffer = Buffer.from(csvContent, 'utf-8');

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="brreg-rejected-members-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error('Export flagged members error:', error);
    return NextResponse.json(
      { error: 'Internal server error while exporting flagged members' },
      { status: 500 }
    );
  }
}
