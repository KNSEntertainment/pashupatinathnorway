import { NextRequest, NextResponse } from 'next/server';
import Membership from '@/models/Membership.Model';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import connectDB from '@/lib/mongodb';
import { normalizeCommunicationLanguage, updateEmailLanguagePreference } from '@/lib/communicationLanguage';

export async function PATCH(request: NextRequest) {
	try {
		const session = await getServerSession(authOptions);
		
		if (!session?.user?.email) {
			return NextResponse.json(
				{ error: 'Unauthorized' },
				{ status: 401 }
			);
		}

		const updateData = await request.json();
		
		// Define which fields are allowed to be updated
		const allowedFields = [
			'firstName',
			'middleName',
			'lastName',
			'phone',
			'address', 
			'city',
			'postalCode',
			'kommune',
			'fylke',
			
			'profilePhoto'
		];

		// Filter the update data to only include allowed fields
		const filteredData: Record<string, unknown> = {};
		for (const field of allowedFields) {
			if (updateData[field] !== undefined) {
				filteredData[field] = updateData[field];
			}
		}

		const normalizedPreferredLanguage =
			updateData.preferredLanguage !== undefined
				? normalizeCommunicationLanguage(updateData.preferredLanguage)
				: null;
		if (normalizedPreferredLanguage) {
			filteredData.preferredLanguage = normalizedPreferredLanguage;
		}

		if (Object.keys(filteredData).length === 0) {
			return NextResponse.json(
				{ error: 'No valid fields to update' },
				{ status: 400 }
			);
		}

		await connectDB();

		const member = await Membership.findOneAndUpdate(
			{
				email: session.user.email.toLowerCase(),
				membershipType: { $ne: 'Children' },
			},
			filteredData,
			{ new: true }
		);

		if (!member) {
			return NextResponse.json(
				{ error: 'Member not found' },
				{ status: 404 }
			);
		}

		if (normalizedPreferredLanguage) {
			await updateEmailLanguagePreference(session.user.email, normalizedPreferredLanguage);
		}

		// Return the updated member data (excluding sensitive fields)
		const updatedMember = {
			firstName: member.firstName,
			middleName: member.middleName,
			lastName: member.lastName,
			email: member.email,
			phone: member.phone,
			address: member.address,
			city: member.city,
			postalCode: member.postalCode,
			kommune: member.kommune,
			fylke: member.fylke,
			personalNumber: member.personalNumber,
			preferredLanguage: member.preferredLanguage || 'en',
			
			profilePhoto: member.profilePhoto,
			membershipStatus: member.membershipStatus,
		};

		return NextResponse.json({
			message: 'Profile updated successfully',
			member: updatedMember
		});
	} catch (error) {
		console.error('Error updating profile:', error);
		return NextResponse.json(
			{ error: 'Internal server error' },
			{ status: 500 }
		);
	}
}
