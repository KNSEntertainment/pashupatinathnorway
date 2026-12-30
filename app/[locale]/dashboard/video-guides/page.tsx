"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
	ArrowDown,
	ArrowUp,
	Edit,
	ExternalLink,
	Eye,
	EyeOff,
	PlayCircle,
	Plus,
	Search,
	Star,
	Trash2,
} from "lucide-react";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import VideoGuideForm from "@/components/dashboard/VideoGuideForm";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
	VIDEO_GUIDE_CATEGORIES,
	VIDEO_GUIDE_CATEGORY_LABELS,
	getYouTubeWatchUrl,
	type VideoGuideAdminItem,
} from "@/lib/videoGuides";

export default function VideoGuidesDashboardPage() {
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { toast } = useToast();

	const [videos, setVideos] = useState<VideoGuideAdminItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [showForm, setShowForm] = useState(false);
	const [editingVideo, setEditingVideo] = useState<VideoGuideAdminItem | null>(null);
	const [deletingVideo, setDeletingVideo] = useState<VideoGuideAdminItem | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [reordering, setReordering] = useState(false);

	const [searchTerm, setSearchTerm] = useState("");
	const [categoryFilter, setCategoryFilter] = useState<string>("all");
	const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");

	const fetchVideos = useCallback(async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/video-guides?edit=true", { cache: "no-store" });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			setVideos(Array.isArray(data?.videos) ? data.videos : []);
		} catch (error) {
			console.error("Failed to fetch video guides:", error);
			toast({
				title: "Could not load video guides",
				description: "Please refresh the page and try again.",
				variant: "destructive",
			});
		} finally {
			setLoading(false);
		}
	}, [toast]);

	useEffect(() => {
		fetchVideos();
	}, [fetchVideos]);

	const filteredVideos = useMemo(() => {
		const term = searchTerm.trim().toLowerCase();
		return videos.filter((video) => {
			if (categoryFilter !== "all" && video.category !== categoryFilter) return false;
			if (statusFilter === "active" && !video.isActive) return false;
			if (statusFilter === "hidden" && video.isActive) return false;
			if (term) {
				const haystack = [
					video.title.en,
					video.title.no,
					video.title.ne,
					video.description.en,
					VIDEO_GUIDE_CATEGORY_LABELS[video.category],
				]
					.join(" ")
					.toLowerCase();
				if (!haystack.includes(term)) return false;
			}
			return true;
		});
	}, [videos, searchTerm, categoryFilter, statusFilter]);

	const counts = useMemo(() => {
		const active = videos.filter((v) => v.isActive).length;
		return {
			total: videos.length,
			active,
			hidden: videos.length - active,
		};
	}, [videos]);

	const canReorder =
		searchTerm.trim() === "" && categoryFilter === "all" && statusFilter === "all";

	const handleToggleActive = async (video: VideoGuideAdminItem) => {
		setBusyId(video.id);
		try {
			const res = await fetch(`/api/video-guides/${video.id}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ isActive: !video.isActive }),
			});
			if (!res.ok) throw new Error("Failed to update visibility");
			setVideos((prev) =>
				prev.map((item) =>
					item.id === video.id ? { ...item, isActive: !video.isActive } : item,
				),
			);
			toast({
				title: video.isActive ? "Video hidden" : "Video published",
				description: video.isActive
					? "Removed from the homepage section."
					: "Now visible on the homepage.",
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Update failed",
				description: "Could not change visibility.",
				variant: "destructive",
			});
		} finally {
			setBusyId(null);
		}
	};

	const handleSetFeatured = async (video: VideoGuideAdminItem) => {
		if (video.isFeatured) return;
		setBusyId(video.id);
		try {
			const res = await fetch(`/api/video-guides/${video.id}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ isFeatured: true }),
			});
			if (!res.ok) throw new Error("Failed to update featured video");
			setVideos((prev) =>
				prev.map((item) => ({ ...item, isFeatured: item.id === video.id })),
			);
			toast({
				title: "Featured video updated",
				description: `"${video.title.en}" will play first on the homepage.`,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Update failed",
				description: "Could not set featured video.",
				variant: "destructive",
			});
		} finally {
			setBusyId(null);
		}
	};

	const handleMove = async (index: number, direction: -1 | 1) => {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= videos.length) return;

		const previous = videos;
		const reordered = [...videos];
		const [moved] = reordered.splice(index, 1);
		reordered.splice(targetIndex, 0, moved);

		setVideos(reordered.map((item, idx) => ({ ...item, order: idx })));
		setReordering(true);

		try {
			const res = await fetch("/api/video-guides/reorder", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ orderedIds: reordered.map((v) => v.id) }),
			});
			if (!res.ok) throw new Error("Failed to save order");
		} catch (error) {
			console.error(error);
			setVideos(previous);
			toast({
				title: "Reorder failed",
				description: "Could not save the new order.",
				variant: "destructive",
			});
		} finally {
			setReordering(false);
		}
	};

	const handleConfirmDelete = async () => {
		if (!deletingVideo) return;
		setBusyId(deletingVideo.id);
		try {
			const res = await fetch(`/api/video-guides/${deletingVideo.id}`, {
				method: "DELETE",
			});
			if (!res.ok) throw new Error("Failed to delete video guide");
			setVideos((prev) => prev.filter((item) => item.id !== deletingVideo.id));
			toast({
				title: "Video guide deleted",
				description: `"${deletingVideo.title.en}" was removed.`,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Delete failed",
				description: "Could not delete this video guide.",
				variant: "destructive",
			});
		} finally {
			setBusyId(null);
			setDeletingVideo(null);
		}
	};

	if (showForm) {
		return (
			<DashboardPageLayout
				title="Video Guides"
				description="Manage YouTube FAQ and walkthrough videos shown on the homepage"
				icon="PlayCircle"
			>
				<VideoGuideForm
					video={editingVideo}
					onSuccess={() => {
						setShowForm(false);
						setEditingVideo(null);
						fetchVideos();
					}}
					onCancel={() => {
						setShowForm(false);
						setEditingVideo(null);
					}}
				/>
			</DashboardPageLayout>
		);
	}

	return (
		<DashboardPageLayout
			title="Video Guides"
			description="Manage YouTube FAQ and walkthrough videos shown on the homepage"
			icon="PlayCircle"
			actions={
				<div className="flex flex-wrap items-center gap-3">
					<Link
						href={`/${locale}#video-guides`}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors"
					>
						<ExternalLink className="w-4 h-4" />
						View on site
					</Link>
					<Button
						onClick={() => {
							setEditingVideo(null);
							setShowForm(true);
						}}
						className="h-11 px-5 bg-brand_secondary hover:bg-brand_secondary/90 text-white text-sm font-medium"
					>
						<Plus className="w-4 h-4 mr-2" />
						Add Video Guide
					</Button>
				</div>
			}
		>
			{/* Summary Row */}
			<div className="grid grid-cols-3 gap-3 sm:gap-4">
				<div className="bg-white border border-stone-200 rounded-xl px-4 py-3.5 shadow-sm">
					<p className="text-sm text-stone-500">Total guides</p>
					<p className="text-2xl font-semibold text-stone-900 tabular-nums mt-0.5">
						{counts.total}
					</p>
				</div>
				<div className="bg-white border border-stone-200 rounded-xl px-4 py-3.5 shadow-sm">
					<p className="text-sm text-stone-500">Published</p>
					<p className="text-2xl font-semibold text-emerald-700 tabular-nums mt-0.5">
						{counts.active}
					</p>
				</div>
				<div className="bg-white border border-stone-200 rounded-xl px-4 py-3.5 shadow-sm">
					<p className="text-sm text-stone-500">Hidden</p>
					<p className="text-2xl font-semibold text-stone-600 tabular-nums mt-0.5">
						{counts.hidden}
					</p>
				</div>
			</div>

			{/* Filter Bar */}
			<div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
				<div className="grid grid-cols-1 md:grid-cols-12 gap-3">
					<div className="md:col-span-6 relative">
						<Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
						<Input
							type="text"
							value={searchTerm}
							onChange={(e) => setSearchTerm(e.target.value)}
							placeholder="Search by title, description, or category..."
							className="h-11 pl-10 text-base border-stone-300"
						/>
					</div>
					<div className="md:col-span-3">
						<Select value={categoryFilter} onValueChange={setCategoryFilter}>
							<SelectTrigger className="h-11 text-base border-stone-300">
								<SelectValue placeholder="Category" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all" className="text-base">
									All categories
								</SelectItem>
								{VIDEO_GUIDE_CATEGORIES.map((cat) => (
									<SelectItem key={cat} value={cat} className="text-base">
										{VIDEO_GUIDE_CATEGORY_LABELS[cat]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="md:col-span-3">
						<Select
							value={statusFilter}
							onValueChange={(v) => setStatusFilter(v as "all" | "active" | "hidden")}
						>
							<SelectTrigger className="h-11 text-base border-stone-300">
								<SelectValue placeholder="Status" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all" className="text-base">
									All statuses
								</SelectItem>
								<SelectItem value="active" className="text-base">
									Published
								</SelectItem>
								<SelectItem value="hidden" className="text-base">
									Hidden
								</SelectItem>
							</SelectContent>
						</Select>
					</div>
				</div>
				{!canReorder && videos.length > 1 && (
					<p className="text-sm text-stone-500 mt-3">
						Clear search and filters to reorder video guides.
					</p>
				)}
			</div>

			{/* Video List */}
			{loading ? (
				<div className="bg-white border border-stone-200 rounded-xl py-16 flex justify-center shadow-sm">
					<UniversalLoader text="Loading video guides..." />
				</div>
			) : filteredVideos.length === 0 ? (
				<div className="bg-white border border-stone-200 rounded-xl px-6 py-16 text-center shadow-sm">
					<PlayCircle className="w-10 h-10 text-stone-300 mx-auto mb-3" />
					<h3 className="text-lg font-semibold text-stone-900">
						{videos.length === 0 ? "No video guides yet" : "No matching video guides"}
					</h3>
					<p className="text-sm text-stone-600 mt-1 max-w-md mx-auto">
						{videos.length === 0
							? "Add your first YouTube FAQ video—like how to become a member, navigate the dashboard, or donate transparently."
							: "Try adjusting your search or filter selections."}
					</p>
					{videos.length === 0 && (
						<Button
							onClick={() => {
								setEditingVideo(null);
								setShowForm(true);
							}}
							className="mt-5 h-11 px-5 bg-brand_secondary hover:bg-brand_secondary/90 text-white"
						>
							<Plus className="w-4 h-4 mr-2" />
							Add First Video Guide
						</Button>
					)}
				</div>
			) : (
				<div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-200 shadow-sm overflow-hidden">
					{filteredVideos.map((video, index) => {
						const isBusy = busyId === video.id;
						const langCount = [video.title.en, video.title.no, video.title.ne].filter(
							(v) => v.trim().length > 0,
						).length;

						return (
							<div
								key={video.id}
								className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 transition-colors ${
									!video.isActive ? "bg-stone-50/70" : "hover:bg-stone-50/40"
								}`}
							>
								{/* Thumbnail */}
								<a
									href={video.youtubeUrl || getYouTubeWatchUrl(video.youtubeVideoId)}
									target="_blank"
									rel="noopener noreferrer"
									className="relative w-full sm:w-44 aspect-video rounded-lg overflow-hidden border border-stone-200 bg-stone-200 shrink-0 group"
								>
									{/* eslint-disable-next-line @next/next/no-img-element */}
									<img
										src={video.thumbnailUrl}
										alt={video.title.en}
										className={`w-full h-full object-cover transition-opacity ${
											!video.isActive ? "opacity-65" : ""
										}`}
									/>
									{video.duration && (
										<span className="absolute bottom-1.5 right-1.5 rounded bg-stone-900/85 px-1.5 py-0.5 text-sm leading-none font-medium text-white tabular-nums">
											{video.duration}
										</span>
									)}
								</a>

								{/* Content */}
								<div className="flex-1 min-w-0 space-y-1.5">
									<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-stone-500 tabular-nums">
										<span className="font-medium text-stone-700">
											{VIDEO_GUIDE_CATEGORY_LABELS[video.category]}
										</span>
										<span aria-hidden="true">·</span>
										<span className={video.isActive ? "text-emerald-700 font-medium" : "text-stone-500"}>
											{video.isActive ? "Published" : "Hidden"}
										</span>
										<span aria-hidden="true">·</span>
										<span>{langCount}/3 languages</span>
										{video.isFeatured && (
											<span className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-sm font-medium text-amber-900">
												<Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
												Featured
											</span>
										)}
									</div>

									<h3 className="text-base font-semibold text-stone-900 line-clamp-1">
										{video.title.en}
									</h3>

									{video.description.en && (
										<p className="text-sm text-stone-600 line-clamp-2">
											{video.description.en}
										</p>
									)}
								</div>

								{/* Actions */}
								<div className="flex flex-wrap items-center gap-1.5 lg:justify-end shrink-0">
									{canReorder && videos.length > 1 && (
										<div className="inline-flex items-center border border-stone-200 rounded-lg overflow-hidden mr-1">
											<button
												type="button"
												onClick={() => handleMove(index, -1)}
												disabled={index === 0 || reordering}
												className="p-2 text-stone-600 hover:bg-stone-100 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
												title="Move up"
												aria-label="Move video up"
											>
												<ArrowUp className="w-4 h-4" />
											</button>
											<button
												type="button"
												onClick={() => handleMove(index, 1)}
												disabled={index === videos.length - 1 || reordering}
												className="p-2 text-stone-600 hover:bg-stone-100 border-l border-stone-200 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
												title="Move down"
												aria-label="Move video down"
											>
												<ArrowDown className="w-4 h-4" />
											</button>
										</div>
									)}

									<button
										type="button"
										onClick={() => handleSetFeatured(video)}
										disabled={video.isFeatured || isBusy}
										className={`p-2 rounded-lg border transition-colors ${
											video.isFeatured
												? "border-amber-200/80 bg-amber-50 text-amber-700 cursor-default"
												: "border-stone-200 text-stone-500 hover:text-amber-700 hover:bg-stone-100"
										}`}
										title={video.isFeatured ? "Featured video" : "Set as featured first video"}
										aria-label={video.isFeatured ? "Featured video" : "Set as featured"}
									>
										<Star className={`w-4 h-4 ${video.isFeatured ? "fill-amber-500" : ""}`} />
									</button>

									<button
										type="button"
										onClick={() => handleToggleActive(video)}
										disabled={isBusy}
										className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 transition-colors"
										title={video.isActive ? "Hide from homepage" : "Publish to homepage"}
										aria-label={video.isActive ? "Hide video" : "Publish video"}
									>
										{video.isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
									</button>

									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => {
											setEditingVideo(video);
											setShowForm(true);
										}}
										disabled={isBusy}
										className="h-9 border-stone-200 text-stone-700 hover:bg-stone-100"
									>
										<Edit className="w-4 h-4 mr-1.5" />
										Edit
									</Button>

									<button
										type="button"
										onClick={() => setDeletingVideo(video)}
										disabled={isBusy}
										className="p-2 rounded-lg border border-stone-200 text-stone-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors"
										title="Delete video guide"
										aria-label="Delete video guide"
									>
										<Trash2 className="w-4 h-4" />
									</button>
								</div>
							</div>
						);
					})}
				</div>
			)}

			<AlertDialog
				open={Boolean(deletingVideo)}
				onOpenChange={(open) => {
					if (!open) setDeletingVideo(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete video guide?</AlertDialogTitle>
						<AlertDialogDescription>
							This will remove &ldquo;{deletingVideo?.title.en}&rdquo; from the homepage.
							The original video on YouTube will not be affected.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={handleConfirmDelete}
							className="bg-red-600 hover:bg-red-700 text-white"
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</DashboardPageLayout>
	);
}
