"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, Play, Youtube } from "lucide-react";
import {
	VIDEO_GUIDE_CATEGORY_LABELS,
	getYouTubeEmbedUrl,
	getYouTubeThumbnailUrl,
	getYouTubeWatchUrl,
	pickInitialFeaturedIndex,
	type VideoGuideCategory,
	type VideoGuidePublicItem,
} from "@/lib/videoGuides";
import { resolveYouTubeChannelUrl, type SocialSettingsInput } from "@/lib/socialLinks";

function YouTubeThumbnail({
	videoId,
	alt,
	className,
	preferHighRes = false,
}: {
	videoId: string;
	alt: string;
	className?: string;
	preferHighRes?: boolean;
}) {
	const [src, setSrc] = useState(() =>
		getYouTubeThumbnailUrl(videoId, preferHighRes ? "maxresdefault" : "hqdefault"),
	);

	useEffect(() => {
		setSrc(getYouTubeThumbnailUrl(videoId, preferHighRes ? "maxresdefault" : "hqdefault"));
	}, [videoId, preferHighRes]);

	const fallbackToHq = () => {
		const hq = getYouTubeThumbnailUrl(videoId, "hqdefault");
		if (src !== hq) {
			setSrc(hq);
		}
	};

	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={src}
			alt={alt}
			loading="lazy"
			className={className}
			onError={fallbackToHq}
			onLoad={(e) => {
				// YouTube serves a 120x90 grey placeholder when maxresdefault does not exist
				if (preferHighRes && e.currentTarget.naturalWidth <= 120) {
					fallbackToHq();
				}
			}}
		/>
	);
}

interface VideoGuidesSectionProps {
	youtubeChannelUrl?: string;
}

export default function VideoGuidesSection({ youtubeChannelUrl }: VideoGuidesSectionProps = {}) {
	const locale = useLocale();
	const t = useTranslations("videoGuides");

	const [videos, setVideos] = useState<VideoGuidePublicItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [activeCategory, setActiveCategory] = useState<"all" | VideoGuideCategory>("all");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [isPlaying, setIsPlaying] = useState(false);
	const [channelUrl, setChannelUrl] = useState(() =>
		resolveYouTubeChannelUrl(youtubeChannelUrl ? { youtube: youtubeChannelUrl } : null),
	);

	useEffect(() => {
		setChannelUrl(
			resolveYouTubeChannelUrl(youtubeChannelUrl ? { youtube: youtubeChannelUrl } : null),
		);
	}, [youtubeChannelUrl]);

	useEffect(() => {
		const handleSettingsUpdated = (event: Event) => {
			const updated = (event as CustomEvent<SocialSettingsInput>).detail;
			if (updated) {
				setChannelUrl(resolveYouTubeChannelUrl(updated));
			}
		};
		window.addEventListener("settings-updated", handleSettingsUpdated);
		return () => window.removeEventListener("settings-updated", handleSettingsUpdated);
	}, []);

	useEffect(() => {
		let active = true;

		const fetchGuides = async () => {
			try {
				const res = await fetch(`/api/video-guides?locale=${encodeURIComponent(locale)}`, {
					cache: "no-store",
				});
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const data = await res.json();
				const list = Array.isArray(data?.videos)
					? (data.videos as VideoGuidePublicItem[])
					: [];

				if (active) {
					setVideos(list);
					if (list.length > 0) {
						const initialIndex = pickInitialFeaturedIndex(list);
						setSelectedId(list[initialIndex].id);
					}
				}
			} catch (error) {
				console.error("Failed to fetch video guides:", error);
			} finally {
				if (active) setLoading(false);
			}
		};

		fetchGuides();
		return () => {
			active = false;
		};
	}, [locale]);

	const availableCategories = useMemo(() => {
		const seen = new Set<VideoGuideCategory>();
		for (const video of videos) {
			seen.add(video.category);
		}
		return Array.from(seen);
	}, [videos]);

	const filteredVideos = useMemo(() => {
		if (activeCategory === "all") return videos;
		return videos.filter((v) => v.category === activeCategory);
	}, [videos, activeCategory]);

	const activeVideo = useMemo(() => {
		if (filteredVideos.length === 0) return null;
		return filteredVideos.find((v) => v.id === selectedId) ?? filteredVideos[0];
	}, [filteredVideos, selectedId]);

	const getCategoryLabel = (category: VideoGuideCategory) => {
		const key = `categories.${category}`;
		return t.has(key) ? t(key) : VIDEO_GUIDE_CATEGORY_LABELS[category];
	};

	const handleSelectCategory = (category: "all" | VideoGuideCategory) => {
		setActiveCategory(category);
		setIsPlaying(false);
		const nextList =
			category === "all" ? videos : videos.filter((v) => v.category === category);
		if (nextList.length > 0 && !nextList.some((v) => v.id === selectedId)) {
			const idx = pickInitialFeaturedIndex(nextList);
			setSelectedId(nextList[idx].id);
		}
	};

	const handleSelectVideo = (videoId: string) => {
		if (activeVideo?.id === videoId) {
			setIsPlaying(true);
			return;
		}
		setSelectedId(videoId);
		// Auto-play the new video immediately if user selects from the playlist
		setIsPlaying(true);
	};

	if (loading) {
		return (
			<section className="w-full py-16 sm:py-20 lg:py-24 bg-stone-50/70 border-y border-stone-200/80">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
					<div className="h-0.5 w-10 bg-stone-300 mb-4" />
					<div className="h-9 w-64 bg-stone-200 rounded mb-3" />
					<div className="h-5 w-96 max-w-full bg-stone-200/70 rounded mb-10" />
					<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
						<div className="lg:col-span-7 xl:col-span-8 bg-white border border-stone-200 rounded-2xl overflow-hidden">
							<div className="aspect-video bg-stone-200/80" />
							<div className="p-6 space-y-3">
								<div className="h-4 w-32 bg-stone-200 rounded" />
								<div className="h-6 w-3/4 bg-stone-200 rounded" />
								<div className="h-4 w-full bg-stone-100 rounded" />
							</div>
						</div>
						<div className="lg:col-span-5 xl:col-span-4 bg-white border border-stone-200 rounded-2xl overflow-hidden">
							<div className="h-12 bg-stone-100/80 border-b border-stone-200" />
							<div className="divide-y divide-stone-100">
								{[0, 1, 2, 3].map((idx) => (
									<div key={idx} className="p-4 flex gap-3.5">
										<div className="w-28 aspect-video rounded-lg bg-stone-200/80 shrink-0" />
										<div className="flex-1 space-y-2 py-1">
											<div className="h-4 w-full bg-stone-200 rounded" />
											<div className="h-3.5 w-2/3 bg-stone-100 rounded" />
										</div>
									</div>
								))}
							</div>
						</div>
					</div>
				</div>
			</section>
		);
	}

	if (!activeVideo || videos.length === 0) {
		return null;
	}

	const isSingleVideo = filteredVideos.length === 1;

	return (
		<section
			id="video-guides"
			className="scroll-mt-36 w-full py-16 sm:py-20 lg:py-24 bg-stone-50/70 border-y border-stone-200/80"
			aria-labelledby="video-guides-heading"
		>
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Restrained Header */}
				<div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 sm:mb-10">
					<div className="max-w-2xl">
						<div className="h-0.5 w-10 bg-amber-500/80 mb-4" aria-hidden="true" />
						<h2
							id="video-guides-heading"
							className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900"
						>
							{t("heading")}
						</h2>
						<p className="mt-3 text-base text-stone-600 leading-relaxed">
							{t("subtitle")}
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-4 shrink-0">
						<p className="text-sm text-stone-500 tabular-nums">
							{t("video_count", { count: videos.length })}
						</p>
						<a
							href={channelUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 shadow-sm hover:border-stone-300 hover:text-brand_secondary transition-colors"
						>
							<Youtube className="w-4 h-4 text-brand_secondary shrink-0" />
							<span>{t("visit_channel")}</span>
						</a>
					</div>
				</div>

				{/* Clean Underline Category Tabs */}
				{availableCategories.length > 1 && (
					<div
						role="tablist"
						aria-label={t("filter_aria")}
						className="flex items-center gap-6 overflow-x-auto border-b border-stone-200 mb-8 pb-px"
					>
						<button
							type="button"
							role="tab"
							aria-selected={activeCategory === "all"}
							onClick={() => handleSelectCategory("all")}
							className={`whitespace-nowrap pb-3 text-sm sm:text-base transition-colors border-b-2 -mb-px ${
								activeCategory === "all"
									? "border-brand_secondary text-stone-900 font-semibold"
									: "border-transparent text-stone-600 hover:text-stone-900"
							}`}
						>
							{t("all_topics")}
						</button>
						{availableCategories.map((category) => {
							const active = activeCategory === category;
							return (
								<button
									key={category}
									type="button"
									role="tab"
									aria-selected={active}
									onClick={() => handleSelectCategory(category)}
									className={`whitespace-nowrap pb-3 text-sm sm:text-base transition-colors border-b-2 -mb-px ${
										active
											? "border-brand_secondary text-stone-900 font-semibold"
											: "border-transparent text-stone-600 hover:text-stone-900"
									}`}
								>
									{getCategoryLabel(category)}
								</button>
							);
						})}
					</div>
				)}

				{/* Main Showcase: Theater Player + Minimal Playlist */}
				<div
					className={
						isSingleVideo
							? "max-w-4xl mx-auto"
							: "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
					}
				>
					{/* Featured / Active Player */}
					<div
						className={`${
							isSingleVideo ? "" : "lg:col-span-7 xl:col-span-8"
						} bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm`}
					>
						<div className="relative aspect-video bg-stone-900">
							{isPlaying ? (
								<iframe
									key={activeVideo.youtubeVideoId}
									src={getYouTubeEmbedUrl(activeVideo.youtubeVideoId, true)}
									title={activeVideo.title}
									className="w-full h-full border-0"
									allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
									allowFullScreen
									referrerPolicy="strict-origin-when-cross-origin"
								/>
							) : (
								<button
									type="button"
									onClick={() => setIsPlaying(true)}
									className="group relative w-full h-full block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand_secondary"
									aria-label={t("play_video", { title: activeVideo.title })}
								>
									<YouTubeThumbnail
										videoId={activeVideo.youtubeVideoId}
										alt={activeVideo.title}
										preferHighRes
										className="w-full h-full object-cover"
									/>
									<span className="absolute inset-0 bg-gradient-to-t from-stone-950/55 via-stone-950/15 to-transparent group-hover:from-stone-950/65 group-hover:via-stone-950/25 transition-colors flex items-center justify-center">
										<span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-white/95 text-stone-900 group-hover:bg-brand_secondary group-hover:text-white flex items-center justify-center shadow-sm transition-all duration-200 group-hover:scale-105">
											<Play className="w-7 h-7 fill-current ml-1" />
										</span>
									</span>
									{activeVideo.duration && (
										<span className="absolute bottom-3.5 right-3.5 rounded-md bg-stone-900/85 px-2.5 py-1 text-sm font-medium text-white tabular-nums">
											{activeVideo.duration}
										</span>
									)}
								</button>
							)}
						</div>

						<div className="p-6 sm:p-7">
							<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-stone-500 tabular-nums mb-3">
								<span className="inline-flex items-center rounded-md border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-sm font-medium text-amber-900">
									{getCategoryLabel(activeVideo.category)}
								</span>
								{activeVideo.duration && (
									<>
										<span aria-hidden="true">·</span>
										<span>{activeVideo.duration}</span>
									</>
								)}
							</div>

							<h3 className="text-lg sm:text-xl font-semibold text-stone-900 leading-snug">
								{activeVideo.title}
							</h3>

							{activeVideo.description && (
								<p className="mt-2.5 text-sm sm:text-base text-stone-600 leading-relaxed">
									{activeVideo.description}
								</p>
							)}

							<div className="mt-5 pt-4 border-t border-stone-200/80 flex items-center justify-between gap-4">
								<span className="text-sm text-stone-500">
								</span>
								<a
									href={
										activeVideo.youtubeUrl ||
										getYouTubeWatchUrl(activeVideo.youtubeVideoId)
									}
									target="_blank"
									rel="noopener noreferrer"
									className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 hover:text-brand_secondary transition-colors"
								>
									<span>{t("watch_on_youtube")}</span>
									<ExternalLink className="w-4 h-4" />
								</a>
							</div>
						</div>
					</div>

					{/* Playlist Sidebar */}
					{!isSingleVideo && (
						<div className="lg:col-span-5 xl:col-span-4 bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
							<div className="px-5 py-3.5 bg-stone-100/70 border-b border-stone-200 flex items-center justify-between">
								<h3 className="text-sm font-semibold text-stone-800 tracking-wide uppercase">
									{t("playlist_title")}
								</h3>
								<span className="text-sm text-stone-500 tabular-nums">
									{filteredVideos.length}
								</span>
							</div>

							<ul
								className="divide-y divide-stone-200/80 max-h-[540px] overflow-y-auto"
								aria-label={t("playlist_title")}
							>
								{filteredVideos.map((video, idx) => {
									const isSelected = video.id === activeVideo.id;
									return (
										<li key={video.id}>
											<button
												type="button"
												onClick={() => handleSelectVideo(video.id)}
												aria-current={isSelected ? "true" : undefined}
												className={`w-full text-left p-4 flex items-start gap-3.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand_secondary ${
													isSelected
														? "bg-amber-50/45 border-l-2 border-l-brand_secondary"
														: "hover:bg-stone-50/90 border-l-2 border-l-transparent"
												}`}
											>
												<div className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden border border-stone-200/80 bg-stone-200 shrink-0">
													<YouTubeThumbnail
														videoId={video.youtubeVideoId}
														alt={video.title}
														className="w-full h-full object-cover"
													/>
													<span
														className={`absolute inset-0 flex items-center justify-center transition-colors ${
															isSelected
																? "bg-stone-950/30"
																: "bg-stone-950/10 group-hover:bg-stone-950/25"
														}`}
													>
														<span
															className={`w-7 h-7 rounded-full flex items-center justify-center ${
																isSelected
																	? "bg-brand_secondary text-white"
																	: "bg-white/90 text-stone-900"
															}`}
														>
															<Play className="w-3.5 h-3.5 fill-current ml-0.5" />
														</span>
													</span>
													{video.duration && (
														<span className="absolute bottom-1 right-1 rounded bg-stone-900/85 px-1.5 py-0.5 text-[11px] leading-none font-medium text-white tabular-nums">
															{video.duration}
														</span>
													)}
												</div>

												<div className="min-w-0 flex-1 pt-0.5">
													<p
														className={`text-base leading-snug line-clamp-2 ${
															isSelected
																? "font-semibold text-stone-900"
																: "font-medium text-stone-800"
														}`}
													>
														{video.title}
													</p>
													<p className="mt-1.5 text-sm text-stone-500 tabular-nums truncate">
														<span className="font-medium text-stone-600">
															{String(idx + 1).padStart(2, "0")}
														</span>
														<span className="mx-1.5" aria-hidden="true">
															·
														</span>
														<span>
															{isSelected && isPlaying
																? t("now_playing")
																: getCategoryLabel(video.category)}
														</span>
													</p>
												</div>
											</button>
										</li>
									);
								})}
							</ul>
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
