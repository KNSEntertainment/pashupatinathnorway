import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import { requireAdmin } from '@/lib/apiAuth';
import { normalizePersonalNumber, toCsv } from '@/lib/membership';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    await connectDB();

    const { unverifiedPersonalNumbers } = await request.json();

    if (!unverifiedPersonalNumbers || !Array.isArray(unverifiedPersonalNumbers)) {
      return NextResponse.json(
        { error: 'unverifiedPersonalNumbers array is required' },
        { status: 400 }
      );
    }

    const normalizedPNs = unverifiedPersonalNumbers
      .map((pn: unknown) => normalizePersonalNumber(String(pn ?? '')))
      .filter((pn: string) => /^\d{11}$/.test(pn));

    // Get unverified non-blocked members details for export (all types including Children)
    const unverifiedMembers = await Membership.find({
      personalNumber: { $in: normalizedPNs },
      membershipStatus: { $ne: 'blocked' },
    }).select('firstName lastName email phone address city postalCode personalNumber membershipType osloVerificationStatus createdAt').lean();

    if (unverifiedMembers.length === 0) {
      return NextResponse.json(
        { error: 'No unverified members found' },
        { status: 404 }
      );
    }

    const csvRows = unverifiedMembers.map((member) => ({
      FirstName: member.firstName,
      LastName: member.lastName,
      Email: member.email,
      Phone: member.phone,
      Address: member.address,
      City: member.city,
      PostalCode: member.postalCode,
      PersonalNumber: member.personalNumber,
      MembershipType: member.membershipType,
      VerificationStatus: member.osloVerificationStatus,
      RegistrationDate: member.createdAt ? new Date(member.createdAt).toISOString().split('T')[0] : '',
    }));

    const csvContent = toCsv(csvRows);

    // Create buffer and return as CSV file
    const buffer = Buffer.from(csvContent, 'utf-8');
    
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="unverified-members-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });

  } catch (error) {
    console.error('Export unverified members error:', error);
    return NextResponse.json(
      { error: 'Internal server error while exporting unverified members' },
      { status: 500 }
    );
  }
}
