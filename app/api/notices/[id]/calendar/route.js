import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Notice from "@/models/Notice.Model";
import { buildNoticeIcs } from "@/lib/calendar";

export async function GET(request, { params }) {
	try {
		await connectDB();
		const { id } = await params;

		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ success: false, error: "Invalid notice ID" }, { status: 400 });
		}

		const notice = await Notice.findById(id).lean();
		if (!notice) {
			return NextResponse.json({ success: false, error: "Notice not found" }, { status: 404 });
		}

		const { searchParams, origin } = new URL(request.url);
		const locale = searchParams.get("locale") || "en";
		const forceDownload = searchParams.get("download") === "1";
		const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || origin;
		const noticeUrl = `${baseUrl}/${locale}/notices?noticeId=${notice._id.toString()}`;

		const icsContent = buildNoticeIcs({
			id: notice._id.toString(),
			title: notice.noticetitle,
			description: notice.notice,
			date: notice.noticedate,
			time: notice.noticetime,
			url: noticeUrl,
		});

		const safeId = notice._id.toString().replace(/[^a-zA-Z0-9_-]/g, "");
		const userAgent = request.headers.get("user-agent") || "";
		const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
		const dispositionType = isIOS && !forceDownload ? "inline" : "attachment";

		return new NextResponse(icsContent, {
			status: 200,
			headers: {
				"Content-Type": "text/calendar; charset=utf-8",
				"Content-Disposition": `${dispositionType}; filename="pashupatinath-notice-${safeId}.ics"`,
				"Cache-Control": "no-store, max-age=0",
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch (error) {
		console.error("Error generating notice calendar file:", error);
		return NextResponse.json({ success: false, error: "Failed to generate calendar file" }, { status: 500 });
	}
}
