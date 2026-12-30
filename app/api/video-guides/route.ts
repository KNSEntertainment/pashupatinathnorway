import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import VideoGuide from "@/models/VideoGuide.Model";
import User from "@/models/User.Model";
import { requireWebContentAccess } from "@/lib/apiAuth";
import {
	extractYouTubeVideoId,
	getYouTubeWatchUrl,
	isValidDuration,
	isValidVideoGuideCategory,
	normalizeLocalizedText,
	serializeVideoGuideAdmin,
	serializeVideoGuidePublic,
} from "@/lib/videoGuides";

export async function GET(request: NextRequest) {
	try {
		await connectDB();

		const { searchParams } = new URL(request.url);
		const locale = searchParams.get("locale") || "en";
		const category = searchParams.get("category");
		const isEdit = searchParams.get("edit") === "true";

		if (isEdit) {
			const auth = await requireWebContentAccess();
			if (auth.response) return auth.response;

			const docs = await VideoGuide.find({})
				.sort({ order: 1, createdAt: -1 })
				.lean();

			return NextResponse.json({
				videos: docs.map((doc) => serializeVideoGuideAdmin(doc)),
			});
		}

		const query: Record<string, unknown> = { isActive: true };
		if (category && category !== "all" && isValidVideoGuideCategory(category)) {
			query.category = category;
		}

		const docs = await VideoGuide.find(query)
			.sort({ order: 1, createdAt: -1 })
			.lean();

		return NextResponse.json({
			videos: docs.map((doc) => serializeVideoGuidePublic(doc, locale)),
		});
	} catch (error) {
		console.error("Error fetching video guides:", error);
		return NextResponse.json(
			{ error: "Failed to fetch video guides" },
			{ status: 500 },
		);
	}
}

export async function POST(request: NextRequest) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		await connectDB();

		const body = await request.json();
		const title = normalizeLocalizedText(body.title);
		const description = normalizeLocalizedText(body.description);
		const rawUrl = typeof body.youtubeUrl === "string" ? body.youtubeUrl.trim() : "";
		const videoId = extractYouTubeVideoId(rawUrl);

		if (!title.en) {
			return NextResponse.json(
				{ error: "English title is required" },
				{ status: 400 },
			);
		}

		if (!videoId) {
			return NextResponse.json(
				{ error: "Please provide a valid YouTube URL or 11-character video ID" },
				{ status: 400 },
			);
		}

		const category = isValidVideoGuideCategory(body.category) ? body.category : "general";
		const duration = typeof body.duration === "string" ? body.duration.trim() : "";
		if (!isValidDuration(duration)) {
			return NextResponse.json(
				{ error: "Duration must be formatted like 3:45 or 1:02:30" },
				{ status: 400 },
			);
		}

		const isActive = body.isActive !== false;
		const isFeatured = Boolean(body.isFeatured);

		let order = typeof body.order === "number" && Number.isFinite(body.order)
			? body.order
			: null;
		if (order === null) {
			const last = await VideoGuide.findOne({})
				.sort({ order: -1 })
				.select("order")
				.lean<{ order?: number } | null>();
			order = (last?.order ?? -1) + 1;
		}

		if (isFeatured) {
			await VideoGuide.updateMany({ isFeatured: true }, { $set: { isFeatured: false } });
		}

		let createdById = undefined;
		if (auth.session?.user?.email) {
			const user = await User.findOne({ email: auth.session.user.email })
				.select("_id")
				.lean<{ _id?: unknown } | null>();
			if (user?._id) {
				createdById = user._id;
			}
		}

		const created = await VideoGuide.create({
			title,
			description,
			youtubeUrl: getYouTubeWatchUrl(videoId),
			youtubeVideoId: videoId,
			category,
			duration,
			order,
			isActive,
			isFeatured,
			...(createdById ? { createdBy: createdById } : {}),
		});

		return NextResponse.json(
			{
				message: "Video guide created successfully",
				video: serializeVideoGuideAdmin(created.toObject()),
			},
			{ status: 201 },
		);
	} catch (error) {
		console.error("Error creating video guide:", error);
		return NextResponse.json(
			{ error: "Failed to create video guide" },
			{ status: 500 },
		);
	}
}
