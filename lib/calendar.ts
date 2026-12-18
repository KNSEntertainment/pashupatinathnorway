export interface NoticeCalendarInput {
	id: string;
	title: string;
	description?: string;
	date: string | Date;
	time?: string;
	location?: string;
	url?: string;
}

export interface EventCalendarInput {
	id: string;
	title: string;
	description?: string;
	date: string | Date;
	time?: string;
	eventMode?: "physical" | "online" | "hybrid";
	venue?: string;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
	eventUrl?: string;
	registrationId?: string;
}

interface ParsedTime {
	hours: number;
	minutes: number;
}

const DEFAULT_LOCATION = "Pashupatinath Norway Temple, Oslo, Norway";
const OSLO_TZ = "Europe/Oslo";
const MAX_GOOGLE_CALENDAR_URL_LENGTH = 1800;

/**
 * Extracts calendar YYYY, MM, DD from a Date or ISO date string using UTC
 * so date-only values stored at midnight UTC never shift by a day.
 */
function extractCalendarDate(dateInput: string | Date): { year: number; month: number; day: number } | null {
	if (typeof dateInput === "string") {
		const isoDateOnly = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
		if (isoDateOnly) {
			return {
				year: Number(isoDateOnly[1]),
				month: Number(isoDateOnly[2]),
				day: Number(isoDateOnly[3]),
			};
		}
	}

	const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
	if (Number.isNaN(parsed.getTime())) {
		return null;
	}

	return {
		year: parsed.getUTCFullYear(),
		month: parsed.getUTCMonth() + 1,
		day: parsed.getUTCDate(),
	};
}

/**
 * Parses an optional notice time string like "14:30", "9:00", or "2:30 PM".
 */
export function parseNoticeTime(timeInput?: string): ParsedTime | null {
	if (!timeInput || !timeInput.trim()) return null;
	const cleaned = timeInput.trim();

	const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
	if (!match) return null;

	let hours = Number(match[1]);
	const minutes = Number(match[2]);
	const meridiem = match[3]?.toUpperCase();

	if (minutes < 0 || minutes > 59) return null;

	if (meridiem === "PM" && hours < 12) {
		hours += 12;
	} else if (meridiem === "AM" && hours === 12) {
		hours = 0;
	}

	if (hours < 0 || hours > 23) return null;
	return { hours, minutes };
}

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

function formatDateCompact(year: number, month: number, day: number): string {
	return `${year}${pad2(month)}${pad2(day)}`;
}

function addDays(year: number, month: number, day: number, daysToAdd: number): { year: number; month: number; day: number } {
	const d = new Date(Date.UTC(year, month - 1, day + daysToAdd));
	return {
		year: d.getUTCFullYear(),
		month: d.getUTCMonth() + 1,
		day: d.getUTCDate(),
	};
}

function addHoursAndMinutes(
	year: number,
	month: number,
	day: number,
	hours: number,
	minutes: number,
	durationMinutes: number,
): { year: number; month: number; day: number; hours: number; minutes: number } {
	const totalMinutes = hours * 60 + minutes + durationMinutes;
	const extraDays = Math.floor(totalMinutes / (24 * 60));
	const remainder = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
	const nextDate = extraDays === 0 ? { year, month, day } : addDays(year, month, day, extraDays);
	return {
		...nextDate,
		hours: Math.floor(remainder / 60),
		minutes: remainder % 60,
	};
}

/**
 * Escapes text values according to RFC 5545 Section 3.3.11.
 */
function escapeIcsText(value: string): string {
	return value
		.replace(/\r\n|\r/g, "\n")
		.replace(/\\/g, "\\\\")
		.replace(/;/g, "\\;")
		.replace(/,/g, "\\,")
		.replace(/\n/g, "\\n");
}

/**
 * Folds an iCalendar line so no line exceeds 75 UTF-8 octets (RFC 5545 Section 3.1).
 */
function foldIcsLine(line: string): string {
	const encoder = new TextEncoder();
	if (encoder.encode(line).length <= 75) {
		return line;
	}

	const chunks: string[] = [];
	let current = "";
	let currentBytes = 0;

	for (const char of line) {
		const charBytes = encoder.encode(char).length;
		const maxBytes = 75;
		if (currentBytes + charBytes > maxBytes) {
			chunks.push(current);
			current = " " + char;
			currentBytes = 1 + charBytes;
		} else {
			current += char;
			currentBytes += charBytes;
		}
	}

	if (current) {
		chunks.push(current);
	}

	return chunks.join("\r\n");
}

function truncateClean(value: string, maxChars: number): string {
	const normalized = value.replace(/\r\n|\r/g, "\n").trim();
	const chars = Array.from(normalized);
	if (chars.length <= maxChars) return normalized;
	return chars.slice(0, Math.max(0, maxChars - 1)).join("").trimEnd() + "…";
}

function buildDescriptionText(input: NoticeCalendarInput, maxDescriptionChars?: number): string {
	const parts: string[] = [];
	if (input.description?.trim()) {
		const desc =
			typeof maxDescriptionChars === "number"
				? truncateClean(input.description, maxDescriptionChars)
				: input.description.trim();
		if (desc) parts.push(desc);
	}
	if (input.url?.trim()) {
		parts.push(`View notice: ${input.url.trim()}`);
	}
	return parts.join("\n\n");
}

/**
 * Builds a Google Calendar event creation URL (works natively on Android phones and web).
 * Keeps total encoded URL length under Google's URI limit even for long non-ASCII notices.
 */
export function buildGoogleCalendarUrl(input: NoticeCalendarInput): string {
	const fallbackNow = new Date();
	const dateParts = extractCalendarDate(input.date) ?? {
		year: fallbackNow.getUTCFullYear(),
		month: fallbackNow.getUTCMonth() + 1,
		day: fallbackNow.getUTCDate(),
	};

	const parsedTime = parseNoticeTime(input.time);
	let datesValue: string;
	let ctzValue: string | null = null;

	if (parsedTime) {
		const startStr = `${formatDateCompact(dateParts.year, dateParts.month, dateParts.day)}T${pad2(parsedTime.hours)}${pad2(parsedTime.minutes)}00`;
		const end = addHoursAndMinutes(dateParts.year, dateParts.month, dateParts.day, parsedTime.hours, parsedTime.minutes, 60);
		const endStr = `${formatDateCompact(end.year, end.month, end.day)}T${pad2(end.hours)}${pad2(end.minutes)}00`;
		datesValue = `${startStr}/${endStr}`;
		ctzValue = OSLO_TZ;
	} else {
		const startDate = formatDateCompact(dateParts.year, dateParts.month, dateParts.day);
		const nextDay = addDays(dateParts.year, dateParts.month, dateParts.day, 1);
		const endDate = formatDateCompact(nextDay.year, nextDay.month, nextDay.day);
		datesValue = `${startDate}/${endDate}`;
	}

	const buildWithLimits = (titleLimit: number, descLimit: number): string => {
		const params = new URLSearchParams({
			action: "TEMPLATE",
			text: truncateClean(input.title || "Temple Notice", titleLimit),
			dates: datesValue,
			location: input.location || DEFAULT_LOCATION,
		});

		if (ctzValue) {
			params.set("ctz", ctzValue);
		}

		const details =
			descLimit > 0
				? buildDescriptionText(input, descLimit)
				: input.url?.trim()
					? `View notice: ${input.url.trim()}`
					: "";

		if (details) {
			params.set("details", details);
		}

		return `https://calendar.google.com/calendar/render?${params.toString()}`;
	};

	// Progressively shrink description budget so UTF-8 percent-encoded URLs never trigger HTTP 400
	const descBudgets = [240, 140, 80, 40, 0];
	for (const budget of descBudgets) {
		const candidate = buildWithLimits(120, budget);
		if (candidate.length <= MAX_GOOGLE_CALENDAR_URL_LENGTH) {
			return candidate;
		}
	}

	return buildWithLimits(60, 0);
}

/**
 * Builds an RFC 5545 iCalendar (.ics) document compatible with Apple Calendar (iOS/macOS),
 * Android calendar apps, and Outlook.
 */
export function buildNoticeIcs(input: NoticeCalendarInput): string {
	const dateParts = extractCalendarDate(input.date) ?? {
		year: new Date().getUTCFullYear(),
		month: new Date().getUTCMonth() + 1,
		day: new Date().getUTCDate(),
	};

	const parsedTime = parseNoticeTime(input.time);
	const now = new Date();
	const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

	const lines: string[] = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Pashupatinath Norway Temple//Notices//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:Pashupatinath Norway Temple",
	];

	if (parsedTime) {
		lines.push(
			"BEGIN:VTIMEZONE",
			`TZID:${OSLO_TZ}`,
			"BEGIN:STANDARD",
			"DTSTART:19701025T030000",
			"RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
			"TZOFFSETFROM:+0200",
			"TZOFFSETTO:+0100",
			"TZNAME:CET",
			"END:STANDARD",
			"BEGIN:DAYLIGHT",
			"DTSTART:19700329T020000",
			"RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
			"TZOFFSETFROM:+0100",
			"TZOFFSETTO:+0200",
			"TZNAME:CEST",
			"END:DAYLIGHT",
			"END:VTIMEZONE",
		);
	}

	lines.push("BEGIN:VEVENT", `UID:notice-${input.id}@nepalihindu.no`, `DTSTAMP:${dtStamp}`);

	if (parsedTime) {
		const startStr = `${formatDateCompact(dateParts.year, dateParts.month, dateParts.day)}T${pad2(parsedTime.hours)}${pad2(parsedTime.minutes)}00`;
		const end = addHoursAndMinutes(dateParts.year, dateParts.month, dateParts.day, parsedTime.hours, parsedTime.minutes, 60);
		const endStr = `${formatDateCompact(end.year, end.month, end.day)}T${pad2(end.hours)}${pad2(end.minutes)}00`;
		lines.push(`DTSTART;TZID=${OSLO_TZ}:${startStr}`, `DTEND;TZID=${OSLO_TZ}:${endStr}`);
	} else {
		const startDate = formatDateCompact(dateParts.year, dateParts.month, dateParts.day);
		const nextDay = addDays(dateParts.year, dateParts.month, dateParts.day, 1);
		const endDate = formatDateCompact(nextDay.year, nextDay.month, nextDay.day);
		lines.push(`DTSTART;VALUE=DATE:${startDate}`, `DTEND;VALUE=DATE:${endDate}`);
	}

	lines.push(`SUMMARY:${escapeIcsText(input.title)}`);

	const description = buildDescriptionText(input);
	if (description) {
		lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
	}

	lines.push(`LOCATION:${escapeIcsText(input.location || DEFAULT_LOCATION)}`);

	if (input.url?.trim()) {
		lines.push(`URL:${input.url.trim()}`);
	}

	lines.push(
		"STATUS:CONFIRMED",
		"BEGIN:VALARM",
		"ACTION:DISPLAY",
		`DESCRIPTION:${escapeIcsText(input.title)}`,
		parsedTime ? "TRIGGER:-PT1H" : "TRIGGER:-PT12H",
		"END:VALARM",
		"END:VEVENT",
		"END:VCALENDAR",
	);

	return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

/**
 * Builds an RFC 5545 iCalendar (.ics) invite for a registered event.
 * Handles physical, online, and hybrid events including online meeting links.
 */
export function buildEventIcs(input: EventCalendarInput): string {
	const mode = input.eventMode || "physical";
	const dateParts = extractCalendarDate(input.date) ?? {
		year: new Date().getUTCFullYear(),
		month: new Date().getUTCMonth() + 1,
		day: new Date().getUTCDate(),
	};

	const parsedTime = parseNoticeTime(input.time);
	const now = new Date();
	const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

	const lines: string[] = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Pashupatinath Norway Temple//Events//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:Pashupatinath Norway Temple",
	];

	if (parsedTime) {
		lines.push(
			"BEGIN:VTIMEZONE",
			`TZID:${OSLO_TZ}`,
			"BEGIN:STANDARD",
			"DTSTART:19701025T030000",
			"RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
			"TZOFFSETFROM:+0200",
			"TZOFFSETTO:+0100",
			"TZNAME:CET",
			"END:STANDARD",
			"BEGIN:DAYLIGHT",
			"DTSTART:19700329T020000",
			"RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
			"TZOFFSETFROM:+0100",
			"TZOFFSETTO:+0200",
			"TZNAME:CEST",
			"END:DAYLIGHT",
			"END:VTIMEZONE",
		);
	}

	lines.push("BEGIN:VEVENT", `UID:event-${input.id}@nepalihindu.no`, `DTSTAMP:${dtStamp}`);

	if (parsedTime) {
		const startStr = `${formatDateCompact(dateParts.year, dateParts.month, dateParts.day)}T${pad2(parsedTime.hours)}${pad2(parsedTime.minutes)}00`;
		const end = addHoursAndMinutes(dateParts.year, dateParts.month, dateParts.day, parsedTime.hours, parsedTime.minutes, 60);
		const endStr = `${formatDateCompact(end.year, end.month, end.day)}T${pad2(end.hours)}${pad2(end.minutes)}00`;
		lines.push(`DTSTART;TZID=${OSLO_TZ}:${startStr}`, `DTEND;TZID=${OSLO_TZ}:${endStr}`);
	} else {
		const startDate = formatDateCompact(dateParts.year, dateParts.month, dateParts.day);
		const nextDay = addDays(dateParts.year, dateParts.month, dateParts.day, 1);
		const endDate = formatDateCompact(nextDay.year, nextDay.month, nextDay.day);
		lines.push(`DTSTART;VALUE=DATE:${startDate}`, `DTEND;VALUE=DATE:${endDate}`);
	}

	lines.push(`SUMMARY:${escapeIcsText(input.title)}`);

	const descParts: string[] = [];
	if (input.registrationId?.trim()) {
		descParts.push(`Registration ID: ${input.registrationId.trim()}`);
	}
	if (mode === "online") {
		descParts.push(`Format: Online${input.onlinePlatform ? ` (${input.onlinePlatform})` : ""}`);
	} else if (mode === "hybrid") {
		descParts.push(`Format: Hybrid (In-Person & Online${input.onlinePlatform ? ` · ${input.onlinePlatform}` : ""})`);
	}
	if ((mode === "online" || mode === "hybrid") && input.onlineMeetingLink?.trim()) {
		descParts.push(`Join Online Meeting: ${input.onlineMeetingLink.trim()}`);
	}
	if (mode === "hybrid" && input.venue?.trim()) {
		descParts.push(`Venue: ${input.venue.trim()}`);
	}
	if (input.description?.trim()) {
		descParts.push(input.description.trim());
	}
	if (input.eventUrl?.trim()) {
		descParts.push(`Event Details: ${input.eventUrl.trim()}`);
	}

	if (descParts.length > 0) {
		lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`);
	}

	const location =
		mode === "online"
			? input.onlineMeetingLink?.trim() || (input.onlinePlatform ? `Online (${input.onlinePlatform})` : "Online Event")
			: mode === "hybrid"
				? [input.venue?.trim(), input.onlineMeetingLink?.trim() ? `Online: ${input.onlineMeetingLink.trim()}` : "Online"]
						.filter(Boolean)
						.join(" | ")
				: input.venue?.trim() || DEFAULT_LOCATION;

	lines.push(`LOCATION:${escapeIcsText(location)}`);

	const urlField =
		(mode === "online" || mode === "hybrid") && input.onlineMeetingLink?.trim()
			? input.onlineMeetingLink.trim()
			: input.eventUrl?.trim();
	if (urlField) {
		lines.push(`URL:${urlField}`);
	}

	lines.push(
		"STATUS:CONFIRMED",
		"BEGIN:VALARM",
		"ACTION:DISPLAY",
		`DESCRIPTION:${escapeIcsText(input.title)}`,
		parsedTime ? "TRIGGER:-PT1H" : "TRIGGER:-PT12H",
		"END:VALARM",
		"END:VEVENT",
		"END:VCALENDAR",
	);

	return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
