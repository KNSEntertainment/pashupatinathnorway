import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Membership from '@/models/Membership.Model';
import AuditLog from '@/models/AuditLog.Model';
import { requireMembershipAdmin } from '@/lib/apiAuth';
import { DEFAULT_BRREG_REJECTION_NOTE, normalizePersonalNumber } from '@/lib/membership';

interface FlaggedMemberInput {
	personalNumber: string;
	reason?: string;
	reasonCode?: string;
}

export async function POST(request: NextRequest) {
	try {
		const auth = await requireMembershipAdmin();
		if (auth.response) return auth.response;

		await connectDB();

		const body = await request.json();
		const flaggedMembers: FlaggedMemberInput[] = Array.isArray(body?.flaggedMembers)
			? body.flaggedMembers
			: [];
		const targetStatus =
			body?.targetStatus === 'follow_up_needed' ? 'follow_up_needed' : 'rejected';
		const reportingYear = Number.isInteger(Number(body?.reportingYear))
			? Number(body.reportingYear)
			: new Date().getFullYear();

		if (flaggedMembers.length === 0) {
			return NextResponse.json(
				{ error: 'flaggedMembers array is required' },
				{ status: 400 },
			);
		}

		const now = new Date();
		const adminName = auth.session?.user?.fullName || auth.session?.user?.name || 'Admin';
		let updatedCount = 0;

		for (const item of flaggedMembers) {
			const normalizedPN = normalizePersonalNumber(String(item?.personalNumber ?? ''));
			if (!/^\d{11}$/.test(normalizedPN)) continue;

			const note = (item?.reason || '').trim() || DEFAULT_BRREG_REJECTION_NOTE;

			const res = await Membership.updateMany(
				{
					personalNumber: normalizedPN,
					membershipStatus: { $ne: 'blocked' },
				},
				{
					$set: {
						osloVerificationStatus: targetStatus,
						osloVerificationReason: item?.reasonCode || '',
						osloVerificationNote: note,
						osloVerificationUpdatedAt: now,
						lastBrregCheckedYear: reportingYear,
					},
					$push: {
						brregHistory: {
							year: reportingYear,
							status: targetStatus,
							reasonCode: item?.reasonCode || '',
							remark: note,
							checkedAt: now,
							checkedBy: adminName,
						},
					},
				},
			);
			updatedCount += res.modifiedCount;
		}

		await AuditLog.create({
			action: 'flag_brreg_rejected_members',
			user: {
				id: auth.session?.user?.id,
				name: auth.session?.user?.fullName || auth.session?.user?.name || 'Admin',
				email: auth.session?.user?.email,
				role: auth.session?.user?.role || 'admin',
			},
			details: {
				targetStatus,
				requestedCount: flaggedMembers.length,
				updatedCount,
			},
			status: 'completed',
		});

		return NextResponse.json({
			success: true,
			results: {
				updatedCount,
				targetStatus,
				message: `Marked ${updatedCount} member(s) as "${targetStatus}" with BRREG remarks without altering their membership status.`,
			},
		});
	} catch (error) {
		console.error('Flag unverified members error:', error);
		return NextResponse.json(
			{ error: 'Internal server error while flagging BRREG rejected members' },
			{ status: 500 },
		);
	}
}
