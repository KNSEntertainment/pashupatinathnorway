"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowRight, Calendar, Clock, Maximize2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import AddToCalendarButton from "@/components/AddToCalendarButton";
import NoticePhotoLightbox, { type LightboxImage } from "@/components/NoticePhotoLightbox";
import LinkifiedText from "@/components/ui/LinkifiedText";
import {
	formatNoticeDate,
	formatNoticeDateBadge,
	getNoticeExcerpt,
	sortNoticesNewestFirst,
	type NoticeItem,
} from "@/lib/noticeUtils";

export default function NoticesPreview() {
	const locale = useLocale();
	const t = useTranslations("notices");
	const [notices, setNotices] = useState<NoticeItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [lightboxOpen, setLightboxOpen] = useState(false);
	const [lightboxIndex, setLightboxIndex] = useState(0);

	useEffect(() => {
		let active = true;

		const fetchLatestNotices = async () => {
			try {
				const res = await fetch("/api/notices?limit=3", { cache: "no-store" });
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const data = await res.json();
				if (active && Array.isArray(data?.notices)) {
					setNotices(sortNoticesNewestFirst(data.notices as NoticeItem[]).slice(0, 3));
				}
			} catch (error) {
				console.error("Failed to fetch latest notices:", error);
			} finally {
				if (active) setLoading(false);
			}
		};

		fetchLatestNotices();
		return () => {
			active = false;
		};
	}, []);

	const lightboxImages: LightboxImage[] = useMemo(
		() =>
			notices
				.filter((n) => Boolean(n.noticeimage))
				.map((n) => ({
					src: n.noticeimage!,
					title: n.noticetitle,
					date: formatNoticeDate(n.noticedate, locale),
				})),
		[notices, locale],
	);

	const openPhotoLightbox = (noticeId: string) => {
		const target = notices.find((n) => n._id === noticeId);
		if (!target?.noticeimage) return;
		const idx = lightboxImages.findIndex((img) => img.src === target.noticeimage && img.title === target.noticetitle);
		setLightboxIndex(idx >= 0 ? idx : 0);
		setLightboxOpen(true);
	};

	if (loading) {
		return (
			<section className="w-full py-14 sm:py-16 bg-gray-50/70 border-b border-gray-100">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="text-center mb-10">
						<div className="h-4 w-28 bg-gray-200 rounded mx-auto mb-3 animate-pulse" />
						<div className="h-8 w-56 bg-gray-200 rounded mx-auto mb-2 animate-pulse" />
						<div className="h-4 w-72 max-w-full bg-gray-100 rounded mx-auto animate-pulse" />
					</div>
					<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
						{[0, 1, 2].map((idx) => (
							<div key={idx} className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse">
								<div className="flex items-start gap-4">
									<div className="w-20 h-20 rounded-xl bg-gray-100 flex-shrink-0" />
									<div className="flex-1 space-y-2 pt-1">
										<div className="h-3.5 w-24 bg-gray-100 rounded" />
										<div className="h-4 w-full bg-gray-200 rounded" />
										<div className="h-4 w-3/4 bg-gray-200 rounded" />
									</div>
								</div>
								<div className="space-y-2 mt-4">
									<div className="h-3 w-full bg-gray-100 rounded" />
									<div className="h-3 w-5/6 bg-gray-100 rounded" />
									<div className="h-3 w-2/3 bg-gray-100 rounded" />
								</div>
							</div>
						))}
					</div>
				</div>
			</section>
		);
	}

	if (notices.length === 0) {
		return null;
	}

	return (
		<section
			className="w-full py-14 sm:py-16 bg-gray-50/70 border-b border-gray-100"
			aria-labelledby="home-notices-heading"
		>
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Clean Minimal Header */}
				<div className="text-center max-w-2xl mx-auto mb-10">
					<p className="text-xs font-semibold uppercase tracking-widest text-brand_secondary mb-2">
						{t("latest_notices_badge")}
					</p>
					<h2
						id="home-notices-heading"
						className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2"
					>
						{t("latest_notices")}
					</h2>
					<p className="text-sm sm:text-base text-gray-500">
						{t("latest_notices_subtitle")}
					</p>
				</div>

				{/* 3 Latest Notices */}
				<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
					{notices.map((notice) => {
						const badge = formatNoticeDateBadge(notice.noticedate, locale);
						const excerpt = getNoticeExcerpt(notice.notice);

						return (
							<article
								key={notice._id}
								className="group bg-white rounded-xl border border-gray-200/90 hover:border-gray-300 shadow-sm hover:shadow-md transition-all duration-200 p-5 flex flex-col justify-between"
							>
								<div>
									{/* Small & Cute Photo + Title */}
									<div className="flex items-start gap-4">
										{notice.noticeimage ? (
											<button
												type="button"
												onClick={() => openPhotoLightbox(notice._id)}
												className="relative w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden border border-gray-200 bg-gray-100 group/photo cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-gray-900"
												title={t("view_full_photo")}
												aria-label={`${t("view_full_photo")}: ${notice.noticetitle}`}
											>
												<Image
													src={notice.noticeimage}
													alt={notice.noticetitle}
													fill
													className="object-cover transition-transform duration-300 group-hover/photo:scale-105"
													sizes="80px"
												/>
												<span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity">
													<Maximize2 className="w-2.5 h-2.5" />
												</span>
											</button>
										) : (
											<Link
												href={`/notices?noticeId=${notice._id}`}
												className="w-20 h-20 flex-shrink-0 rounded-xl bg-gray-50 border border-gray-200 flex flex-col items-center justify-center text-center hover:bg-gray-100 transition-colors"
												aria-label={notice.noticetitle}
											>
												<span className="text-xl font-bold text-gray-900 leading-none">{badge.day}</span>
												<span className="text-[11px] font-medium uppercase tracking-wider text-gray-500 mt-1">
													{badge.month}
												</span>
											</Link>
										)}

										<div className="min-w-0 flex-1">
											<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 mb-1.5">
												<span className="inline-flex items-center gap-1 font-medium">
													<Calendar className="w-3.5 h-3.5 text-gray-400" />
													{formatNoticeDate(notice.noticedate, locale)}
												</span>
												{notice.noticetime && (
													<span className="inline-flex items-center gap-1">
														<Clock className="w-3.5 h-3.5 text-gray-400" />
														{notice.noticetime}
													</span>
												)}
											</div>

											<Link href={`/notices?noticeId=${notice._id}`} className="block">
												<h3 className="text-base font-semibold text-gray-900 leading-snug line-clamp-2 group-hover:text-brand_secondary transition-colors">
													{notice.noticetitle}
												</h3>
											</Link>
										</div>
									</div>

									{/* Excerpt */}
									<p className="mt-3.5 text-sm text-gray-600 leading-relaxed line-clamp-3">
										<LinkifiedText text={excerpt} />
									</p>
								</div>

								{/* Footer */}
								<div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between gap-2">
									<Link
										href={`/notices?noticeId=${notice._id}`}
										className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:text-brand_secondary transition-colors group/link"
									>
										<span>{t("view_detail")}</span>
										<ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/link:translate-x-0.5" />
									</Link>

									<AddToCalendarButton notice={notice} variant="icon" dropdownPosition="top" />
								</div>
							</article>
						);
					})}
				</div>

				{/* See All Notices Button */}
				<div className="mt-9 text-center">
					<Link
						href="/notices"
						className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gray-900 hover:bg-brand_secondary text-white text-sm font-medium shadow-sm transition-colors"
					>
						<span>{t("see_all_notices")}</span>
						<ArrowRight className="w-4 h-4" />
					</Link>
				</div>
			</div>

			<NoticePhotoLightbox
				isOpen={lightboxOpen}
				onClose={() => setLightboxOpen(false)}
				images={lightboxImages}
				initialIndex={lightboxIndex}
				labels={{
					close: t("close"),
					zoomIn: t("zoom_in"),
					zoomOut: t("zoom_out"),
					download: t("download_photo"),
				}}
			/>
		</section>
	);
}
