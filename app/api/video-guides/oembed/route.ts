import { NextRequest, NextResponse } from "next/server";
import { requireWebContentAccess } from "@/lib/apiAuth";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/videoGuides";

export async function GET(request: NextRequest) {
	const auth = await requireWebContentAccess();
	if (auth.response) return auth.response;

	const { searchParams } = new URL(request.url);
	const rawUrl = searchParams.get("url") || "";
	const videoId = extractYouTubeVideoId(rawUrl);

	if (!videoId) {
		return NextResponse.json(
			{ error: "Invalid YouTube URL" },
			{ status: 400 },
		);
	}

	try {
		const watchUrl = getYouTubeWatchUrl(videoId);
		const oembedEndpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 5000);

		const res = await fetch(oembedEndpoint, {
			signal: controller.signal,
			cache: "no-store",
		});
		clearTimeout(timeout);

		if (!res.ok) {
			return NextResponse.json(
				{ error: "Could not fetch video details from YouTube" },
				{ status: 502 },
			);
		}

		const data = (await res.json()) as { title?: string; author_name?: string };
		return NextResponse.json({
			videoId,
			title: typeof data.title === "string" ? data.title.trim() : "",
			authorName: typeof data.author_name === "string" ? data.author_name.trim() : "",
		});
	} catch (error) {
		console.error("Error fetching YouTube oEmbed metadata:", error);
		return NextResponse.json(
			{ error: "Could not reach YouTube to fetch video details" },
			{ status: 502 },
		);
	}
}
