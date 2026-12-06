"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Bell, Calendar, Clock, Maximize2, Search, X } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import AddToCalendarButton from "@/components/AddToCalendarButton";
import NoticePhotoLightbox, { type LightboxImage } from "@/components/NoticePhotoLightbox";
import {
	formatNoticeDate,
	formatNoticeDateBadge,
	getNoticeExcerpt,
	sortNoticesNewestFirst,
	type NoticeItem,
} from "@/lib/noticeUtils";

interface NoticesClientProps {
	notices: NoticeItem[];
	initialNoticeId?: string;
}

const URL_REGEX = /(https?:\/\/[^\s<>"')]+)/g;

function renderNoticeTextWithLinks(text: string) {
	const parts = text.split(URL_REGEX);
	return parts.map((part, index) => {
		if (/^https?:\/\//.test(part)) {
			const cleanUrl = part.replace(/[.,;!?]+$/, "");
			const trailing = part.slice(cleanUrl.length);
			return (
				<Fragment key={index}>
					<a
						href={cleanUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="text-brand_secondary hover:text-red-800 underline underline-offset-4 break-all font-medium transition-colors"
					>
						{cleanUrl}
					</a>
					{trailing}
				</Fragment>
			);
		}
		return <Fragment key={index}>{part}</Fragment>;
	});
}

export default function NoticesClient({ notices, initialNoticeId }: NoticesClientProps) {
	const locale = useLocale();
	const t = useTranslations("notices");
	const router = useRouter();
	const pathname = usePathname();

	const sortedNotices = useMemo(() => sortNoticesNewestFirst(notices), [notices]);

	const [selectedNotice, setSelectedNotice] = useState<NoticeItem | null>(() => {
		if (!initialNoticeId) return null;
		return sortedNotices.find((n) => n._id === initialNoticeId) ?? null;
	});
	const [searchQuery, setSearchQuery] = useState("");
	const [lightboxOpen, setLightboxOpen] = useState(false);
	const [lightboxIndex, setLightboxIndex] = useState(0);

	useEffect(() => {
		if (!initialNoticeId) {
			setSelectedNotice(null);
			return;
		}
		setSelectedNotice(sortedNotices.find((n) => n._id === initialNoticeId) ?? null);
	}, [initialNoticeId, sortedNotices]);

	const filteredNotices = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return sortedNotices;
		return sortedNotices.filter(
			(n) => n.noticetitle.toLowerCase().includes(q) || n.notice.toLowerCase().includes(q),
		);
	}, [sortedNotices, searchQuery]);

	const lightboxImages: LightboxImage[] = useMemo(() => {
		const source = selectedNotice ? [selectedNotice] : sortedNotices;
		return source
			.filter((n) => Boolean(n.noticeimage))
			.map((n) => ({
				src: n.noticeimage!,
				title: n.noticetitle,
				date: formatNoticeDate(n.noticedate, locale),
			}));
	}, [selectedNotice, sortedNotices, locale]);

	const openLightboxForNotice = (notice: NoticeItem) => {
		if (!notice.noticeimage) return;
		const idx = lightboxImages.findIndex((img) => img.src === notice.noticeimage && img.title === notice.noticetitle);
		setLightboxIndex(idx >= 0 ? idx : 0);
		setLightboxOpen(true);
	};

	const selectNotice = (notice: NoticeItem) => {
		setSelectedNotice(notice);
		router.replace(`${pathname}?noticeId=${notice._id}`, { scroll: true });
		if (typeof window !== "undefined") {
			window.scrollTo({ top: 0, behavior: "smooth" });
		}
	};

	const clearSelection = () => {
		setSelectedNotice(null);
		router.replace(pathname, { scroll: true });
	};

	// ── Detail View ──────────────────────────────────────────────────────────
	if (selectedNotice) {
		const otherNotices = sortedNotices.filter((n) => n._id !== selectedNotice._id).slice(0, 4);

		return (
			<div className="min-h-screen bg-gray-50/70 pb-16">
				<div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
					{/* Top Bar */}
					<div className="flex flex-wrap items-center justify-between gap-3 mb-6">
						<button
							type="button"
							onClick={clearSelection}
							className="group inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 hover:text-gray-900 rounded-lg border border-gray-200 shadow-sm transition-colors font-medium text-sm"
						>
							<ArrowLeft className="w-4 h-4 text-gray-500 transition-transform group-hover:-translate-x-0.5" />
							<span>{t("back")}</span>
						</button>

						<AddToCalendarButton
							notice={selectedNotice}
							variant="default"
							dropdownPosition="bottom"
							dropdownAlign="right"
						/>
					</div>

					<div className="grid lg:grid-cols-12 gap-8">
						{/* Main Editorial Article */}
						<div className="lg:col-span-8">
							<article className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-10">
								{/* Clean Header */}
								<header className="border-b border-gray-100 pb-6 mb-7">
									<div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-gray-500 mb-3">
										<span className="inline-flex items-center gap-1.5 font-medium">
											<Calendar className="w-4 h-4 text-gray-400" />
											{formatNoticeDate(selectedNotice.noticedate, locale)}
										</span>
										{selectedNotice.noticetime && (
											<span className="inline-flex items-center gap-1.5">
												<Clock className="w-4 h-4 text-gray-400" />
												{selectedNotice.noticetime}
											</span>
										)}
									</div>

									<h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight leading-snug">
										{selectedNotice.noticetitle}
									</h1>
								</header>

								{/* Clickable Full-Page Photo */}
								{selectedNotice.noticeimage && (
									<div className="mb-8">
										<button
											type="button"
											onClick={() => openLightboxForNotice(selectedNotice)}
											className="relative w-full rounded-xl overflow-hidden bg-gray-50 border border-gray-200 group cursor-zoom-in block focus:outline-none focus:ring-2 focus:ring-gray-900"
											aria-label={t("view_full_photo")}
										>
											<div className="relative w-full p-2 sm:p-3 flex items-center justify-center">
												{/* eslint-disable-next-line @next/next/no-img-element */}
												<img
													src={selectedNotice.noticeimage}
													alt={selectedNotice.noticetitle}
													className="max-h-[520px] w-auto max-w-full object-contain rounded-lg"
												/>
											</div>
											<span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 text-gray-800 border border-gray-200 text-xs font-medium shadow-sm transition-transform group-hover:scale-105">
												<Maximize2 className="w-3.5 h-3.5 text-gray-600" />
												<span>{t("click_to_enlarge")}</span>
											</span>
										</button>
									</div>
								)}

								{/* Clean Body Copy */}
								{selectedNotice.notice && selectedNotice.notice.trim() !== "" ? (
									<div className="text-gray-700 leading-[1.75] whitespace-pre-wrap text-base sm:text-[17px]">
										{renderNoticeTextWithLinks(selectedNotice.notice)}
									</div>
								) : (
									<div className="bg-gray-50 border border-gray-200 rounded-xl p-6 text-center">
										<h3 className="text-gray-900 font-semibold mb-1">{t("coming_soon")}</h3>
										<p className="text-gray-600 text-sm">{t("coming_soon_desc")}</p>
									</div>
								)}
							</article>
						</div>

						{/* Clean Sidebar */}
						<aside className="lg:col-span-4 space-y-6">
							<div className="sticky top-28 space-y-6">
								{/* Add to Phone Calendar */}
								<div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
									<h3 className="text-sm font-semibold text-gray-900 mb-1">{t("save_to_calendar_title")}</h3>
									<p className="text-xs text-gray-500 mb-4 leading-relaxed">{t("save_to_calendar_desc")}</p>
									<AddToCalendarButton notice={selectedNotice} variant="inline" />
								</div>

								{/* Other Notices */}
								{otherNotices.length > 0 && (
									<div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
										<h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 pb-3 border-b border-gray-100">
											{t("other_notices")}
										</h3>
										<div className="divide-y divide-gray-100">
											{otherNotices.map((notice) => {
												const b = formatNoticeDateBadge(notice.noticedate, locale);
												return (
													<button
														key={notice._id}
														type="button"
														onClick={() => selectNotice(notice)}
														className="w-full text-left flex items-start gap-3 py-3.5 first:pt-3 last:pb-1 group"
													>
														{notice.noticeimage ? (
															<div className="relative w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 border border-gray-200 bg-gray-100">
																<Image
																	src={notice.noticeimage}
																	alt={notice.noticetitle}
																	fill
																	className="object-cover"
																	sizes="48px"
																/>
															</div>
														) : (
															<div className="w-12 h-12 rounded-lg bg-gray-50 border border-gray-200 flex flex-col items-center justify-center flex-shrink-0">
																<span className="text-sm font-bold text-gray-900 leading-none">{b.day}</span>
																<span className="text-[10px] font-medium uppercase text-gray-500 mt-0.5">
																	{b.month}
																</span>
															</div>
														)}
														<div className="min-w-0 flex-1">
															<p className="text-xs text-gray-500 mb-0.5">
																{formatNoticeDate(notice.noticedate, locale)}
															</p>
															<h4 className="text-sm font-medium text-gray-900 line-clamp-2 group-hover:text-brand_secondary transition-colors">
																{notice.noticetitle}
															</h4>
														</div>
													</button>
												);
											})}
										</div>
									</div>
								)}
							</div>
						</aside>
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
			</div>
		);
	}

	// ── List View ────────────────────────────────────────────────────────────
	const showFeatured = !searchQuery.trim() && filteredNotices.length > 0;
	const featuredNotice = showFeatured ? filteredNotices[0] : null;
	const gridNotices = showFeatured ? filteredNotices.slice(1) : filteredNotices;

	return (
		<div className="min-h-screen bg-gray-50/70 pb-16">
			{/* Clean Minimal Header */}
			<div className="bg-white border-b border-gray-200">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
					<div className="max-w-2xl mx-auto text-center">
						<p className="text-xs font-semibold uppercase tracking-widest text-brand_secondary mb-2">
							{t("latest_notices_badge")}
						</p>
						<h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-2.5">
							{t("notices_tab")}
						</h1>
						<p className="text-sm sm:text-base text-gray-500 leading-relaxed mb-6">
							{t("notices_subtitle")}
						</p>

						{sortedNotices.length > 0 && (
							<div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-lg mx-auto">
								<div className="relative w-full">
									<Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
									<input
										type="search"
										value={searchQuery}
										onChange={(e) => setSearchQuery(e.target.value)}
										placeholder={t("search_placeholder")}
										className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-gray-50 border border-gray-200 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gray-900/15 focus:border-gray-400 transition-all"
									/>
									{searchQuery && (
										<button
											type="button"
											onClick={() => setSearchQuery("")}
											className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
											aria-label={t("clear_search")}
										>
											<X className="w-4 h-4" />
										</button>
									)}
								</div>
								<span className="text-xs font-medium text-gray-500 whitespace-nowrap">
									{t("total_notices", { count: filteredNotices.length })}
								</span>
							</div>
						)}
					</div>
				</div>
			</div>

			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
				{sortedNotices.length === 0 ? (
					<div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm max-w-lg mx-auto px-6">
						<Bell className="w-10 h-10 text-gray-300 mx-auto mb-3" />
						<h3 className="text-lg font-semibold text-gray-900 mb-1.5">{t("no_notices")}</h3>
						<p className="text-gray-500 text-sm">{t("no_notices_desc")}</p>
					</div>
				) : filteredNotices.length === 0 ? (
					<div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm max-w-lg mx-auto px-6">
						<Search className="w-9 h-9 text-gray-300 mx-auto mb-3" />
						<h3 className="text-lg font-semibold text-gray-900 mb-2">{t("no_search_results")}</h3>
						<button
							type="button"
							onClick={() => setSearchQuery("")}
							className="mt-2 inline-flex items-center px-4 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
						>
							{t("clear_search")}
						</button>
					</div>
				) : (
					<div className="space-y-8">
						{/* Featured Latest Notice */}
						{featuredNotice && (
							<article className="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow grid lg:grid-cols-12">
								<div className="lg:col-span-5 relative min-h-[240px] sm:min-h-[280px] bg-gray-100 rounded-t-2xl lg:rounded-l-2xl lg:rounded-tr-none overflow-hidden">
									{featuredNotice.noticeimage ? (
										<button
											type="button"
											onClick={() => openLightboxForNotice(featuredNotice)}
											className="relative w-full h-full min-h-[240px] sm:min-h-[280px] block group/photo cursor-zoom-in focus:outline-none"
											aria-label={`${t("view_full_photo")}: ${featuredNotice.noticetitle}`}
										>
											<Image
												src={featuredNotice.noticeimage}
												alt={featuredNotice.noticetitle}
												fill
												className="object-cover transition-transform duration-300 group-hover/photo:scale-[1.03]"
												sizes="(max-width: 1024px) 100vw, 42vw"
												priority
											/>
											<span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 text-gray-800 border border-gray-200 text-xs font-medium shadow-sm">
												<Maximize2 className="w-3 h-3 text-gray-600" />
												<span>{t("click_to_enlarge")}</span>
											</span>
										</button>
									) : (
										<div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center bg-gray-50">
											<Bell className="w-8 h-8 text-gray-300 mb-2" />
											<span className="text-sm font-medium text-gray-500">
												{formatNoticeDate(featuredNotice.noticedate, locale)}
											</span>
										</div>
									)}
								</div>

								<div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
									<div>
										<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-500 mb-3">
											<span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold uppercase tracking-wider text-[11px]">
												{t("latest_badge")}
											</span>
											<span className="inline-flex items-center gap-1.5 font-medium">
												<Calendar className="w-3.5 h-3.5 text-gray-400" />
												{formatNoticeDate(featuredNotice.noticedate, locale)}
											</span>
											{featuredNotice.noticetime && (
												<span className="inline-flex items-center gap-1.5">
													<Clock className="w-3.5 h-3.5 text-gray-400" />
													{featuredNotice.noticetime}
												</span>
											)}
										</div>

										<button
											type="button"
											onClick={() => selectNotice(featuredNotice)}
											className="text-left block w-full"
										>
											<h2 className="text-xl sm:text-2xl font-bold text-gray-900 hover:text-brand_secondary transition-colors leading-snug mb-3">
												{featuredNotice.noticetitle}
											</h2>
										</button>

										<p className="text-gray-600 text-sm sm:text-base leading-relaxed line-clamp-4">
											{getNoticeExcerpt(featuredNotice.notice)}
										</p>
									</div>

									<div className="mt-6 pt-5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
										<button
											type="button"
											onClick={() => selectNotice(featuredNotice)}
											className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-900 hover:bg-brand_secondary text-white text-sm font-medium transition-colors"
										>
											<span>{t("view_detail")}</span>
											<ArrowRight className="w-4 h-4" />
										</button>

										<AddToCalendarButton
											notice={featuredNotice}
											variant="default"
											dropdownPosition="top"
											dropdownAlign="left"
										/>
									</div>
								</div>
							</article>
						)}

						{/* Notice Cards Grid */}
						{gridNotices.length > 0 && (
							<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
								{gridNotices.map((notice) => {
									const badge = formatNoticeDateBadge(notice.noticedate, locale);
									return (
										<article
											key={notice._id}
											className="group bg-white rounded-xl border border-gray-200 hover:border-gray-300 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col h-full"
										>
											{/* Clickable Photo Header */}
											<div className="relative h-48 rounded-t-xl overflow-hidden bg-gray-100 border-b border-gray-100">
												{notice.noticeimage ? (
													<button
														type="button"
														onClick={() => openLightboxForNotice(notice)}
														className="relative w-full h-full block group/photo cursor-zoom-in focus:outline-none"
														aria-label={`${t("view_full_photo")}: ${notice.noticetitle}`}
													>
														<Image
															src={notice.noticeimage}
															alt={notice.noticetitle}
															fill
															className="object-cover transition-transform duration-300 group-hover/photo:scale-[1.03]"
															sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
														/>
														<span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-gray-800 border border-gray-200 text-xs font-medium shadow-sm opacity-90 group-hover/photo:opacity-100">
															<Maximize2 className="w-3 h-3 text-gray-600" />
															<span>{t("click_to_enlarge")}</span>
														</span>
													</button>
												) : (
													<button
														type="button"
														onClick={() => selectNotice(notice)}
														className="w-full h-full flex flex-col items-center justify-center p-6 bg-gray-50"
													>
														<span className="text-2xl font-bold text-gray-900 leading-none">{badge.day}</span>
														<span className="text-xs font-medium uppercase tracking-wider text-gray-500 mt-1">
															{badge.month} {badge.year}
														</span>
													</button>
												)}
											</div>

											{/* Card Body */}
											<div className="p-5 flex flex-col flex-1 justify-between">
												<div>
													<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 mb-2">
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

													<button
														type="button"
														onClick={() => selectNotice(notice)}
														className="text-left block w-full"
													>
														<h3 className="font-semibold text-base sm:text-lg text-gray-900 mb-2 line-clamp-2 group-hover:text-brand_secondary transition-colors">
															{notice.noticetitle}
														</h3>
													</button>

													<p className="text-gray-600 text-sm line-clamp-3 leading-relaxed">
														{getNoticeExcerpt(notice.notice)}
													</p>
												</div>

												<div className="mt-5 pt-3.5 border-t border-gray-100 flex items-center justify-between gap-2">
													<button
														type="button"
														onClick={() => selectNotice(notice)}
														className="inline-flex items-center gap-1 text-gray-900 hover:text-brand_secondary font-medium text-sm group/btn"
													>
														<span>{t("view_detail")}</span>
														<ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-0.5" />
													</button>

													<AddToCalendarButton notice={notice} variant="compact" dropdownPosition="top" />
												</div>
											</div>
										</article>
									);
								})}
							</div>
						)}
					</div>
				)}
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
		</div>
	);
}
