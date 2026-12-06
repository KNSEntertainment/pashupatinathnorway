import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import Membership from '@/models/Membership.Model';
import AuditLog from '@/models/AuditLog.Model';
import connectDB from '@/lib/mongodb';
import { parseBrregExceptionCsv, partitionBrregCrosscheckMembers } from '@/lib/membership';

export async function POST(request: NextRequest) {
  let auditLog = null;

  try {
    await connectDB();

    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json(
        { error: "Unauthorized. Admin access required." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const rawScope = formData.get('scope');
    const scope = rawScope === 'unverified_only' ? 'unverified_only' : 'all_non_blocked';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      return NextResponse.json({ error: 'Only CSV files are allowed' }, { status: 400 });
    }

    const userAgent = request.headers.get('user-agent') || 'Unknown';
    const ipAddress =
      request.headers.get('x-forwarded-for') ||
      request.headers.get('x-real-ip') ||
      'Unknown';

    auditLog = new AuditLog({
      action: 'crosscheck_personal_numbers',
      user: {
        id: session.user.id,
        name: session.user.fullName,
        email: session.user.email,
        role: session.user.role,
      },
      details: {
        fileName: file.name,
        fileSize: file.size,
        scope,
      },
      ipAddress,
      userAgent,
      status: 'initiated',
    });

    await auditLog.save();

    const text = await file.text();
    const parsed = parseBrregExceptionCsv(text);

    if (parsed.entries.length === 0 && parsed.malformedEntries.length === 0) {
      await AuditLog.findByIdAndUpdate(auditLog._id, {
        status: 'failed',
        errorMessage: 'CSV file is empty or contains no personal numbers',
      });

      return NextResponse.json(
        { error: 'CSV file is empty or contains no personal numbers' },
        { status: 400 }
      );
    }

    const query: Record<string, unknown> = {
      membershipStatus: { $ne: 'blocked' },
    };

    if (scope === 'unverified_only') {
      query.$or = [
        { osloVerificationStatus: { $ne: 'verified' } },
        { membershipStatus: 'pending' },
      ];
    }

    const scopedMembers = await Membership.find(query)
      .select('firstName lastName personalNumber email membershipType membershipStatus osloVerificationStatus osloVerificationNote')
      .lean();

    if (scopedMembers.length === 0) {
      await AuditLog.findByIdAndUpdate(auditLog._id, {
        status: 'failed',
        errorMessage: 'No members found in the selected scope',
      });

      return NextResponse.json(
        { error: 'No members found in the selected scope' },
        { status: 404 }
      );
    }

    const partition = partitionBrregCrosscheckMembers(
      scopedMembers.map((m) => ({
        _id: m._id,
        firstName: m.firstName,
        lastName: m.lastName,
        personalNumber: m.personalNumber,
        email: m.email,
        membershipType: m.membershipType,
        membershipStatus: m.membershipStatus,
        osloVerificationStatus: m.osloVerificationStatus,
        osloVerificationNote: m.osloVerificationNote,
      })),
      parsed.entries,
    );

    const results = {
      ...partition,
      malformedCsvEntries: parsed.malformedEntries,
      scope,
    };

    await AuditLog.findByIdAndUpdate(auditLog._id, {
      status: 'completed',
      'details.totalRows': partition.totalScopedMembers,
      'details.validRows': partition.cleanCount,
      'details.flaggedCount': partition.flaggedCount,
      'details.unmatchedCsvCount': partition.unmatchedCsvEntries.length,
      'details.malformedCsvCount': parsed.malformedEntries.length,
      'details.verificationFileRows': parsed.entries.length + parsed.malformedEntries.length,
    });

    return NextResponse.json({
      success: true,
      results,
      message: `Crosscheck completed. Found ${partition.flaggedCount} BRREG-rejected members and ${partition.cleanCount} clean members out of ${partition.totalScopedMembers} checked.`,
    });
  } catch (error) {
    console.error('Verification crosscheck error:', error);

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
      { error: 'Internal server error during verification crosscheck' },
      { status: 500 }
    );
  }
}
