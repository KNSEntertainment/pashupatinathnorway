"use client";

import { useEffect, useMemo, useState } from "react";
import {
	AlertCircle,
	ArrowLeft,
	Check,
	Download,
	ExternalLink,
	Loader2,
	Play,
	Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
	VIDEO_GUIDE_CATEGORIES,
	VIDEO_GUIDE_CATEGORY_LABELS,
	extractYouTubeVideoId,
	getYouTubeEmbedUrl,
	getYouTubeThumbnailUrl,
	getYouTubeWatchUrl,
	isValidDuration,
	type LocalizedText,
	type VideoGuideAdminItem,
	type VideoGuideCategory,
} from "@/lib/videoGuides";

interface VideoGuideFormProps {
	video?: VideoGuideAdminItem | null;
	onSuccess: () => void;
	onCancel: () => void;
}

const LANG_TABS: Array<{ key: keyof LocalizedText; label: string; required?: boolean }> = [
	{ key: "en", label: "English", required: true },
	{ key: "no", label: "Norsk" },
	{ key: "ne", label: "नेपाली" },
];

export default function VideoGuideForm({ video, onSuccess, onCancel }: VideoGuideFormProps) {
	const { toast } = useToast();
	const isEditing = Boolean(video?.id);

	const [youtubeUrl, setYoutubeUrl] = useState(video?.youtubeUrl || "");
	const [category, setCategory] = useState<VideoGuideCategory>(video?.category || "general");
	const [duration, setDuration] = useState(video?.duration || "");
	const [title, setTitle] = useState<LocalizedText>({
		en: video?.title?.en || "",
		no: video?.title?.no || "",
		ne: video?.title?.ne || "",
	});
	const [description, setDescription] = useState<LocalizedText>({
		en: video?.description?.en || "",
		no: video?.description?.no || "",
		ne: video?.description?.ne || "",
	});
	const [activeLang, setActiveLang] = useState<keyof LocalizedText>("en");
	const [isActive, setIsActive] = useState(video?.isActive ?? true);
	const [isFeatured, setIsFeatured] = useState(video?.isFeatured ?? false);

	const [showEmbedPreview, setShowEmbedPreview] = useState(false);
	const [fetchingTitle, setFetchingTitle] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState("");

	const videoId = useMemo(() => extractYouTubeVideoId(youtubeUrl), [youtubeUrl]);

	useEffect(() => {
		setShowEmbedPreview(false);
	}, [videoId]);

	const handleFetchMetadata = async () => {
		if (!videoId) {
			setErrorMsg("Enter a valid YouTube link first before fetching details.");
			return;
		}
		setErrorMsg("");
		setFetchingTitle(true);
		try {
			const res = await fetch(
				`/api/video-guides/oembed?url=${encodeURIComponent(getYouTubeWatchUrl(videoId))}`,
			);
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data?.error || "Could not fetch video title");
			}
			if (data?.title) {
				setTitle((prev) => ({
					...prev,
					en: prev.en.trim() ? prev.en : data.title,
				}));
				toast({
					title: "Title fetched",
					description: data.title,
				});
			}
		} catch (err) {
			toast({
				title: "Could not fetch details",
				description: err instanceof Error ? err.message : "Enter the title manually.",
				variant: "destructive",
			});
		} finally {
			setFetchingTitle(false);
		}
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg("");

		if (!videoId) {
			setErrorMsg("Please enter a valid YouTube URL (watch, youtu.be, shorts, or embed link).");
			return;
		}
		if (!title.en.trim()) {
			setActiveLang("en");
			setErrorMsg("English title is required.");
			return;
		}
		if (!isValidDuration(duration)) {
			setErrorMsg("Duration must look like 3:45 or 1:02:30 (or leave it empty).");
			return;
		}

		setSubmitting(true);
		try {
			const payload = {
				youtubeUrl: getYouTubeWatchUrl(videoId),
				category,
				duration: duration.trim(),
				title,
				description,
				isActive,
				isFeatured,
			};

			const endpoint = isEditing ? `/api/video-guides/${video!.id}` : "/api/video-guides";
			const method = isEditing ? "PUT" : "POST";

			const res = await fetch(endpoint, {
				method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data?.error || "Failed to save video guide");
			}

			toast({
				title: isEditing ? "Video guide updated" : "Video guide added",
				description: isActive
					? "It is now live in the homepage Video Guides section."
					: "Saved as hidden draft.",
			});
			onSuccess();
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Failed to save video guide");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="max-w-5xl mx-auto">
			<div className="mb-6 flex items-center justify-between gap-4">
				<button
					type="button"
					onClick={onCancel}
					className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors"
				>
					<ArrowLeft className="w-4 h-4" />
					Back to Video Guides
				</button>
			</div>

			<form
				onSubmit={handleSubmit}
				className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden"
			>
				<div className="px-6 py-5 border-b border-stone-200 bg-stone-50/70">
					<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
						{isEditing ? "Edit Video Guide" : "Add Video Guide"}
					</h2>
					<p className="text-sm text-stone-600 mt-1">
						Paste a YouTube link to display on the homepage FAQ &amp; tutorials section.
					</p>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-12">
					{/* Left: Form fields */}
					<div className="lg:col-span-7 p-6 sm:p-8 space-y-6">
						{errorMsg && (
							<div
								role="alert"
								className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
							>
								<AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
								<span>{errorMsg}</span>
							</div>
						)}

						{/* YouTube URL */}
						<div className="space-y-2">
							<Label htmlFor="vg-youtube-url" className="text-sm font-medium text-stone-800">
								YouTube URL <span className="text-brand_secondary">*</span>
							</Label>
							<div className="flex flex-col sm:flex-row gap-2">
								<Input
									id="vg-youtube-url"
									type="text"
									value={youtubeUrl}
									onChange={(e) => setYoutubeUrl(e.target.value)}
									placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
									className="h-11 text-base border-stone-300 focus-visible:ring-stone-400"
									required
								/>
								<Button
									type="button"
									variant="outline"
									onClick={handleFetchMetadata}
									disabled={!videoId || fetchingTitle}
									className="h-11 shrink-0 border-stone-300 text-stone-700 hover:bg-stone-100"
								>
									{fetchingTitle ? (
										<Loader2 className="w-4 h-4 mr-2 animate-spin" />
									) : (
										<Download className="w-4 h-4 mr-2" />
									)}
									Fetch title
								</Button>
							</div>
							<p className="text-sm text-stone-500">
								Supports watch, youtu.be, Shorts, Live, and embed links.
								{videoId && (
									<span className="ml-2 inline-flex items-center gap-1 text-emerald-700 font-medium tabular-nums">
										<Check className="w-3.5 h-3.5" />
										ID: {videoId}
									</span>
								)}
							</p>
						</div>

						{/* Category & Duration */}
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
							<div className="space-y-2">
								<Label htmlFor="vg-category" className="text-sm font-medium text-stone-800">
									Category <span className="text-brand_secondary">*</span>
								</Label>
								<Select
									value={category}
									onValueChange={(value) => setCategory(value as VideoGuideCategory)}
								>
									<SelectTrigger id="vg-category" className="h-11 text-base border-stone-300">
										<SelectValue placeholder="Select category" />
									</SelectTrigger>
									<SelectContent>
										{VIDEO_GUIDE_CATEGORIES.map((cat) => (
											<SelectItem key={cat} value={cat} className="text-base">
												{VIDEO_GUIDE_CATEGORY_LABELS[cat]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>

							<div className="space-y-2">
								<Label htmlFor="vg-duration" className="text-sm font-medium text-stone-800">
									Duration (optional)
								</Label>
								<Input
									id="vg-duration"
									type="text"
									value={duration}
									onChange={(e) => setDuration(e.target.value)}
									placeholder="e.g. 3:45"
									className="h-11 text-base tabular-nums border-stone-300 focus-visible:ring-stone-400"
								/>
							</div>
						</div>

						{/* Multilingual Title & Description */}
						<div className="space-y-4 pt-2 border-t border-stone-200">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-sm font-medium text-stone-800">
									Title &amp; Description
								</span>
								<div className="inline-flex border-b border-stone-200 gap-4">
									{LANG_TABS.map((tab) => {
										const hasContent = Boolean(title[tab.key].trim());
										const active = activeLang === tab.key;
										return (
											<button
												key={tab.key}
												type="button"
												onClick={() => setActiveLang(tab.key)}
												className={`pb-2 text-sm transition-colors border-b-2 -mb-px ${
													active
														? "border-brand_secondary text-stone-900 font-semibold"
														: "border-transparent text-stone-500 hover:text-stone-800"
												}`}
											>
												{tab.label}
												{tab.required && (
													<span className="text-brand_secondary ml-0.5">*</span>
												)}
												{!tab.required && hasContent && (
													<span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-amber-500 align-middle" />
												)}
											</button>
										);
									})}
								</div>
							</div>

							<div className="space-y-2">
								<Label htmlFor={`vg-title-${activeLang}`} className="text-sm font-medium text-stone-800">
									Title ({LANG_TABS.find((t) => t.key === activeLang)?.label})
									{activeLang === "en" && <span className="text-brand_secondary"> *</span>}
								</Label>
								<Input
									id={`vg-title-${activeLang}`}
									type="text"
									value={title[activeLang]}
									onChange={(e) =>
										setTitle((prev) => ({ ...prev, [activeLang]: e.target.value }))
									}
									placeholder={
										activeLang === "en"
											? "e.g. How to become a temple member"
											: `Optional — defaults to English title if left empty`
									}
									className="h-11 text-base border-stone-300 focus-visible:ring-stone-400"
								/>
							</div>

							<div className="space-y-2">
								<Label htmlFor={`vg-desc-${activeLang}`} className="text-sm font-medium text-stone-800">
									Short Description ({LANG_TABS.find((t) => t.key === activeLang)?.label})
								</Label>
								<Textarea
									id={`vg-desc-${activeLang}`}
									value={description[activeLang]}
									onChange={(e) =>
										setDescription((prev) => ({ ...prev, [activeLang]: e.target.value }))
									}
									rows={4}
									placeholder={
										activeLang === "en"
											? "Briefly explain what viewers will learn in this video..."
											: "Optional — defaults to English description if left empty"
									}
									className="text-base border-stone-300 focus-visible:ring-stone-400 resize-y"
								/>
							</div>
						</div>

						{/* Visibility & Featured Toggles */}
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
							<label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 cursor-pointer">
								<div>
									<p className="text-sm font-medium text-stone-900">Published</p>
									<p className="text-sm text-stone-500">Show on homepage</p>
								</div>
								<Switch checked={isActive} onCheckedChange={setIsActive} />
							</label>

							<label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 cursor-pointer">
								<div>
									<p className="text-sm font-medium text-stone-900 flex items-center gap-1.5">
										<Star className="w-3.5 h-3.5 text-amber-600" />
										Featured first
									</p>
									<p className="text-sm text-stone-500">Default player video</p>
								</div>
								<Switch checked={isFeatured} onCheckedChange={setIsFeatured} />
							</label>
						</div>
					</div>

					{/* Right: Live Preview Sidebar */}
					<div className="lg:col-span-5 bg-stone-100/70 border-t lg:border-t-0 lg:border-l border-stone-200 p-6 sm:p-8 flex flex-col justify-between gap-6">
						<div className="space-y-4">
							<div className="flex items-center justify-between">
								<h3 className="text-sm font-semibold uppercase tracking-wider text-stone-600">
									Live Preview
								</h3>
								{videoId && (
									<a
										href={getYouTubeWatchUrl(videoId)}
										target="_blank"
										rel="noopener noreferrer"
										className="inline-flex items-center gap-1 text-sm font-medium text-stone-600 hover:text-brand_secondary transition-colors"
									>
										YouTube
										<ExternalLink className="w-3.5 h-3.5" />
									</a>
								)}
							</div>

							<div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-sm">
								<div className="relative aspect-video bg-stone-200 flex items-center justify-center">
									{videoId ? (
										showEmbedPreview ? (
											<iframe
												src={getYouTubeEmbedUrl(videoId, true)}
												title={title.en || "YouTube video preview"}
												className="w-full h-full"
												allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
												allowFullScreen
											/>
										) : (
											<button
												type="button"
												onClick={() => setShowEmbedPreview(true)}
												className="group relative w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand_secondary"
												aria-label="Play video preview"
											>
												{/* eslint-disable-next-line @next/next/no-img-element */}
												<img
													src={getYouTubeThumbnailUrl(videoId, "hqdefault")}
													alt={title.en || "YouTube thumbnail preview"}
													className="w-full h-full object-cover"
												/>
												<span className="absolute inset-0 bg-stone-900/25 group-hover:bg-stone-900/35 transition-colors flex items-center justify-center">
													<span className="w-12 h-12 rounded-full bg-white/95 text-stone-900 group-hover:bg-brand_secondary group-hover:text-white flex items-center justify-center shadow-sm transition-colors">
														<Play className="w-5 h-5 fill-current ml-0.5" />
													</span>
												</span>
												{duration.trim() && (
													<span className="absolute bottom-2.5 right-2.5 rounded-md bg-stone-900/85 px-2 py-0.5 text-sm font-medium text-white tabular-nums">
														{duration.trim()}
													</span>
												)}
											</button>
										)
									) : (
										<div className="text-center px-6 py-8">
											<Play className="w-8 h-8 text-stone-400 mx-auto mb-2" />
											<p className="text-sm text-stone-500">
												Paste a YouTube link to preview its thumbnail and playback.
											</p>
										</div>
									)}
								</div>

								<div className="p-4 space-y-1.5">
									<div className="flex items-center gap-2 text-sm text-stone-500 tabular-nums">
										<span className="inline-flex items-center rounded-md border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-sm font-medium text-amber-900">
											{VIDEO_GUIDE_CATEGORY_LABELS[category]}
										</span>
										{duration.trim() && (
											<>
												<span aria-hidden="true">·</span>
												<span>{duration.trim()}</span>
											</>
										)}
									</div>
									<p className="text-base font-semibold text-stone-900 line-clamp-2">
										{title[activeLang].trim() || title.en.trim() || "Video guide title"}
									</p>
									<p className="text-sm text-stone-600 line-clamp-3">
										{description[activeLang].trim() ||
											description.en.trim() ||
											"Short explanation of what this guide covers will appear here."}
									</p>
								</div>
							</div>
						</div>

						<div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-stone-200">
							<Button
								type="button"
								variant="outline"
								onClick={onCancel}
								disabled={submitting}
								className="h-12 flex-1 border-stone-300 text-stone-700 hover:bg-stone-200/60"
							>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={submitting}
								className="h-12 flex-1 bg-brand_secondary hover:bg-brand_secondary/90 text-white text-base font-medium"
							>
								{submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
								{isEditing ? "Save Changes" : "Add Video Guide"}
							</Button>
						</div>
					</div>
				</div>
			</form>
		</div>
	);
}
