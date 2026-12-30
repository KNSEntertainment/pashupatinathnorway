import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import VideoGuide from "@/models/VideoGuide.Model";
import { requireWebContentAccess } from "@/lib/apiAuth";
import {
	extractYouTubeVideoId,
	getYouTubeWatchUrl,
	isValidDuration,
	isValidVideoGuideCategory,
	normalizeLocalizedText,
	serializeVideoGuideAdmin,
	serializeVideoGuidePublic,
	type RawVideoGuideDoc,
} from "@/lib/videoGuides";

export async function GET(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	try {
		const { id } = await params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid video guide ID" }, { status: 400 });
		}

		await connectDB();
		const { searchParams } = new URL(request.url);
		const isEdit = searchParams.get("edit") === "true";
		const locale = searchParams.get("locale") || "en";

		const doc = await VideoGuide.findById(id).lean<RawVideoGuideDoc | null>();
		if (!doc) {
			return NextResponse.json({ error: "Video guide not found" }, { status: 404 });
		}

		const isActive = doc.isActive !== false;
		if (isEdit || !isActive) {
			const auth = await requireWebContentAccess();
			if (auth.response) return auth.response;
			return NextResponse.json({ video: serializeVideoGuideAdmin(doc) });
		}

		return NextResponse.json({ video: serializeVideoGuidePublic(doc, locale) });
	} catch (error) {
		console.error("Error fetching video guide:", error);
		return NextResponse.json(
			{ error: "Failed to fetch video guide" },
			{ status: 500 },
		);
	}
}

export async function PUT(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		const { id } = await params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid video guide ID" }, { status: 400 });
		}

		await connectDB();
		const existing = await VideoGuide.findById(id);
		if (!existing) {
			return NextResponse.json({ error: "Video guide not found" }, { status: 404 });
		}

		const body = await request.json();

		if (body.title !== undefined) {
			const title = normalizeLocalizedText(body.title);
			if (!title.en) {
				return NextResponse.json(
					{ error: "English title is required" },
					{ status: 400 },
				);
			}
			existing.title = title;
		}

		if (body.description !== undefined) {
			existing.description = normalizeLocalizedText(body.description);
		}

		if (body.youtubeUrl !== undefined) {
			const rawUrl = typeof body.youtubeUrl === "string" ? body.youtubeUrl.trim() : "";
			const videoId = extractYouTubeVideoId(rawUrl);
			if (!videoId) {
				return NextResponse.json(
					{ error: "Please provide a valid YouTube URL or 11-character video ID" },
					{ status: 400 },
				);
			}
			existing.youtubeUrl = getYouTubeWatchUrl(videoId);
			existing.youtubeVideoId = videoId;
		}

		if (body.category !== undefined) {
			if (!isValidVideoGuideCategory(body.category)) {
				return NextResponse.json(
					{ error: "Invalid category" },
					{ status: 400 },
				);
			}
			existing.category = body.category;
		}

		if (body.duration !== undefined) {
			const duration = typeof body.duration === "string" ? body.duration.trim() : "";
			if (!isValidDuration(duration)) {
				return NextResponse.json(
					{ error: "Duration must be formatted like 3:45 or 1:02:30" },
					{ status: 400 },
				);
			}
			existing.duration = duration;
		}

		if (typeof body.order === "number" && Number.isFinite(body.order)) {
			existing.order = body.order;
		}

		if (typeof body.isActive === "boolean") {
			existing.isActive = body.isActive;
		}

		if (typeof body.isFeatured === "boolean") {
			if (body.isFeatured) {
				await VideoGuide.updateMany(
					{ _id: { $ne: existing._id }, isFeatured: true },
					{ $set: { isFeatured: false } },
				);
			}
			existing.isFeatured = body.isFeatured;
		}

		await existing.save();

		return NextResponse.json({
			message: "Video guide updated successfully",
			video: serializeVideoGuideAdmin(existing.toObject()),
		});
	} catch (error) {
		console.error("Error updating video guide:", error);
		return NextResponse.json(
			{ error: "Failed to update video guide" },
			{ status: 500 },
		);
	}
}

export async function DELETE(
	_request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		const { id } = await params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Invalid video guide ID" }, { status: 400 });
		}

		await connectDB();
		const deleted = await VideoGuide.findByIdAndDelete(id).lean();
		if (!deleted) {
			return NextResponse.json({ error: "Video guide not found" }, { status: 404 });
		}

		return NextResponse.json({ message: "Video guide deleted successfully" });
	} catch (error) {
		console.error("Error deleting video guide:", error);
		return NextResponse.json(
			{ error: "Failed to delete video guide" },
			{ status: 500 },
		);
	}
}
