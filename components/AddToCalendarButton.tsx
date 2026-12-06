"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, Download, ExternalLink, Smartphone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import type { NoticeItem } from "@/lib/noticeUtils";

interface AddToCalendarButtonProps {
	notice: NoticeItem;
	variant?: "icon" | "compact" | "default" | "inline";
	dropdownPosition?: "top" | "bottom";
	dropdownAlign?: "left" | "right";
	className?: string;
}

export default function AddToCalendarButton({
	notice,
	variant = "default",
	dropdownPosition = "top",
	dropdownAlign = "right",
	className = "",
}: AddToCalendarButtonProps) {
	const locale = useLocale();
	const t = useTranslations("notices");
	const [open, setOpen] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);

	const { googleUrl, icsUrl, icsDownloadUrl } = useMemo(() => {
		const origin = typeof window !== "undefined" ? window.location.origin : "https://nepalihindu.no";
		const noticeUrl = `${origin}/${locale}/notices?noticeId=${notice._id}`;
		const baseIcs = `/api/notices/${notice._id}/calendar?locale=${encodeURIComponent(locale)}`;

		return {
			googleUrl: buildGoogleCalendarUrl({
				id: notice._id,
				title: notice.noticetitle,
				description: notice.notice,
				date: notice.noticedate,
				time: notice.noticetime,
				url: noticeUrl,
			}),
			icsUrl: baseIcs,
			icsDownloadUrl: `${baseIcs}&download=1`,
		};
	}, [locale, notice._id, notice.notice, notice.noticedate, notice.noticetime, notice.noticetitle]);

	useEffect(() => {
		if (!open) return;

		const handleOutsideClick = (event: MouseEvent) => {
			if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
				setOpen(false);
			}
		};

		const handleEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpen(false);
			}
		};

		document.addEventListener("mousedown", handleOutsideClick);
		window.addEventListener("keydown", handleEscape);
		return () => {
			document.removeEventListener("mousedown", handleOutsideClick);
			window.removeEventListener("keydown", handleEscape);
		};
	}, [open]);

	if (variant === "inline") {
		return (
			<div className={`space-y-2 ${className}`} onClick={(e) => e.stopPropagation()}>
				<a
					href={icsUrl}
					className="flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white transition-colors"
				>
					<span className="flex items-center gap-3 min-w-0">
						<Smartphone className="w-4 h-4 text-gray-300 flex-shrink-0" />
						<span className="text-left min-w-0">
							<span className="block text-sm font-medium truncate">{t("apple_calendar")}</span>
							<span className="block text-xs text-gray-400 truncate">{t("apple_calendar_desc")}</span>
						</span>
					</span>
					<Download className="w-4 h-4 text-gray-400 flex-shrink-0" />
				</a>

				<a
					href={googleUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 transition-colors"
				>
					<span className="flex items-center gap-3 min-w-0">
						<CalendarPlus className="w-4 h-4 text-gray-600 flex-shrink-0" />
						<span className="text-left min-w-0">
							<span className="block text-sm font-medium truncate">{t("google_calendar")}</span>
							<span className="block text-xs text-gray-500 truncate">{t("google_calendar_desc")}</span>
						</span>
					</span>
					<ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
				</a>
			</div>
		);
	}

	const isIconOnly = variant === "icon";
	const isCompact = variant === "compact";

	return (
		<div ref={containerRef} className={`relative inline-block ${className}`} onClick={(e) => e.stopPropagation()}>
			<button
				type="button"
				onClick={() => setOpen((prev) => !prev)}
				aria-expanded={open}
				aria-haspopup="menu"
				aria-label={t("add_to_calendar")}
				title={t("add_to_calendar")}
				className={
					isIconOnly
						? "inline-flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 transition-colors"
						: isCompact
							? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 transition-colors"
							: "inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 shadow-sm transition-colors"
				}
			>
				<CalendarPlus className={isIconOnly ? "w-4 h-4" : isCompact ? "w-3.5 h-3.5 text-gray-500" : "w-4 h-4 text-gray-500"} />
				{!isIconOnly && (
					<>
						<span>{t("add_to_calendar")}</span>
						<ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
					</>
				)}
			</button>

			{open && (
				<div
					role="menu"
					className={`absolute z-40 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-white border border-gray-200 shadow-lg p-1.5 animate-fadeIn ${
						dropdownAlign === "left" ? "left-0 sm:right-0 sm:left-auto" : "right-0"
					} ${
						dropdownPosition === "top" ? "bottom-full mb-2" : "top-full mt-2"
					}`}
				>
					<a
						role="menuitem"
						href={icsUrl}
						onClick={() => setOpen(false)}
						className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
					>
						<div className="w-8 h-8 rounded-md bg-gray-900 text-white flex items-center justify-center flex-shrink-0">
							<Smartphone className="w-4 h-4" />
						</div>
						<div className="min-w-0 flex-1">
							<p className="text-sm font-medium text-gray-900">{t("apple_calendar")}</p>
							<p className="text-xs text-gray-500 truncate">{t("apple_calendar_desc")}</p>
						</div>
					</a>

					<a
						role="menuitem"
						href={googleUrl}
						target="_blank"
						rel="noopener noreferrer"
						onClick={() => setOpen(false)}
						className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors mt-0.5"
					>
						<div className="w-8 h-8 rounded-md bg-gray-100 text-gray-700 flex items-center justify-center flex-shrink-0">
							<CalendarPlus className="w-4 h-4" />
						</div>
						<div className="min-w-0 flex-1">
							<p className="text-sm font-medium text-gray-900">{t("google_calendar")}</p>
							<p className="text-xs text-gray-500 truncate">{t("google_calendar_desc")}</p>
						</div>
						<ExternalLink className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
					</a>

					<a
						role="menuitem"
						href={icsDownloadUrl}
						download
						onClick={() => setOpen(false)}
						className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors mt-1 border-t border-gray-100 pt-2"
					>
						<div className="w-8 h-8 rounded-md bg-gray-100 text-gray-600 flex items-center justify-center flex-shrink-0">
							<Download className="w-4 h-4" />
						</div>
						<div className="min-w-0 flex-1">
							<p className="text-sm font-medium text-gray-900">{t("download_ics")}</p>
							<p className="text-xs text-gray-500 truncate">{t("download_ics_desc")}</p>
						</div>
					</a>
				</div>
			)}
		</div>
	);
}
