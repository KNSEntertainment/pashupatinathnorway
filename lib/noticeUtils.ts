export interface NoticeItem {
	_id: string;
	noticetitle: string;
	noticedate: string;
	noticetime?: string;
	notice: string;
	noticeimage?: string;
	createdBy?: string;
	createdAt?: string;
	[key: string]: unknown;
}

function getIntlLocale(locale: string): string {
	if (locale === "no") return "nb-NO";
	if (locale === "ne") return "ne-NP";
	return "en-US";
}

export function formatNoticeDate(dateString: string, locale = "en"): string {
	try {
		const date = new Date(dateString);
		if (Number.isNaN(date.getTime())) return dateString;
		return new Intl.DateTimeFormat(getIntlLocale(locale), {
			year: "numeric",
			month: "long",
			day: "numeric",
			timeZone: "UTC",
		}).format(date);
	} catch {
		return dateString;
	}
}

export function formatNoticeDateBadge(dateString: string, locale = "en"): { day: string; month: string; year: string } {
	try {
		const date = new Date(dateString);
		if (Number.isNaN(date.getTime())) {
			return { day: "—", month: "—", year: "" };
		}
		const intlLocale = getIntlLocale(locale);
		return {
			day: new Intl.DateTimeFormat(intlLocale, { day: "numeric", timeZone: "UTC" }).format(date),
			month: new Intl.DateTimeFormat(intlLocale, { month: "short", timeZone: "UTC" }).format(date),
			year: new Intl.DateTimeFormat(intlLocale, { year: "numeric", timeZone: "UTC" }).format(date),
		};
	} catch {
		return { day: "—", month: "—", year: "" };
	}
}

export function getNoticeExcerpt(text: string): string {
	if (!text) return "";
	return text.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
}

export function sortNoticesNewestFirst<T extends { noticedate: string; createdAt?: string }>(items: T[]): T[] {
	return [...(items || [])].sort((a, b) => {
		const dateDiff = new Date(b.noticedate).getTime() - new Date(a.noticedate).getTime();
		if (dateDiff !== 0) return dateDiff;
		const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : 0;
		const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : 0;
		return bCreated - aCreated;
	});
}
