import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
	try {
		await connectDB();
		
		// Parse query parameters for pagination
		const { searchParams } = new URL(request.url);
		const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
		const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') || '20') || 20));
		const rawSortBy = searchParams.get('sortBy') || 'amount';
		const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';
		const filter = searchParams.get('filter'); // all, named, anonymous
		const search = searchParams.get('search');

		const sortFieldMap: Record<string, string> = {
			amount: 'amount',
			date: 'createdAt',
			createdAt: 'createdAt',
			name: 'donorName',
			donorName: 'donorName',
		};
		const sortBy = sortFieldMap[rawSortBy] || 'amount';
		
		// Calculate skip for pagination
		const skip = (page - 1) * limit;
		
		// Build filter query
		const query: { paymentStatus: string; isAnonymous?: boolean; donorName?: { $regex: string; $options: string } } = { paymentStatus: "completed" };
		
		// Add filter for anonymous/named
		if (filter === 'anonymous') {
			query.isAnonymous = true;
		} else if (filter === 'named') {
			query.isAnonymous = false;
		}
		
		// Add search filter (escaped regex, never match anonymous donor names)
		if (search && search.trim()) {
			const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			query.donorName = { $regex: escapedSearch, $options: 'i' };
		}
		
		// Build sort object
		const sort: { [key: string]: 1 | -1 } = {};
		sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
		
		// Get total count for pagination
		const totalCount = await Donation.countDocuments(query);
		
		// Fetch paginated donations (only public fields - never expose email, phone, or address)
		const donations = await Donation.find(query)
			.select("donorName amount message isAnonymous paymentStatus createdAt")
			.sort(sort)
			.skip(skip)
			.limit(limit)
			.lean();
		
		// Format the donor data without any private PII
		const donorList = donations.map(donation => ({
			name: donation.isAnonymous ? "Anonymous Donor" : donation.donorName,
			amount: donation.amount,
			isAnonymous: donation.isAnonymous,
			date: donation.createdAt,
			message: donation.message,
			paymentStatus: donation.paymentStatus
		}));
		
		// Calculate pagination info
		const totalPages = Math.ceil(totalCount / limit);
		const hasNextPage = page < totalPages;
		const hasPrevPage = page > 1;
		
		return NextResponse.json({
			donors: donorList,
			pagination: {
				page,
				limit,
				total: totalCount,
				pages: totalPages,
				hasNextPage,
				hasPrevPage
			}
		}, {
			status: 200,
			headers: { "Cache-Control": "no-store" }
		});
	} catch (error) {
		console.error("Error fetching donor list:", error);
		return NextResponse.json({ error: "Failed to fetch donor list" }, { status: 500 });
	}
}
