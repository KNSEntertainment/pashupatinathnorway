import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Notice from "@/models/Notice.Model";

export async function GET(request) {
	try {
		await connectDB();
		const { searchParams } = new URL(request.url);
		const limitParam = searchParams.get("limit");
		const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 0;

		const query = Notice.find().sort({ noticedate: -1, createdAt: -1 });
		if (Number.isInteger(parsedLimit) && parsedLimit > 0) {
			query.limit(parsedLimit);
		}

		const notices = await query.lean();
		return NextResponse.json({ success: true, notices }, { status: 200 });
	} catch (error) {
		console.error("Error fetching notices:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}
