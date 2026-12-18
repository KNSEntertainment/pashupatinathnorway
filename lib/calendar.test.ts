import assert from "node:assert/strict";
import { buildEventIcs, buildGoogleCalendarUrl, buildNoticeIcs, parseNoticeTime } from "./calendar";

export function runCalendarUnitTests(): void {
	// 1. Time parsing
	assert.deepEqual(parseNoticeTime("14:30"), { hours: 14, minutes: 30 });
	assert.deepEqual(parseNoticeTime("9:05 AM"), { hours: 9, minutes: 5 });
	assert.deepEqual(parseNoticeTime("2:15 PM"), { hours: 14, minutes: 15 });
	assert.deepEqual(parseNoticeTime("12:00 AM"), { hours: 0, minutes: 0 });
	assert.equal(parseNoticeTime(""), null);
	assert.equal(parseNoticeTime("25:00"), null);

	// 2. All-day notice Google Calendar URL
	const allDayUrl = buildGoogleCalendarUrl({
		id: "abc123",
		title: "Dashain Gathering",
		description: "Join us at the temple",
		date: "2026-10-20T00:00:00.000Z",
		url: "https://nepalihindu.no/en/notices?noticeId=abc123",
	});
	const parsedAllDay = new URL(allDayUrl);
	assert.equal(parsedAllDay.origin + parsedAllDay.pathname, "https://calendar.google.com/calendar/render");
	assert.equal(parsedAllDay.searchParams.get("action"), "TEMPLATE");
	assert.equal(parsedAllDay.searchParams.get("text"), "Dashain Gathering");
	assert.equal(parsedAllDay.searchParams.get("dates"), "20261020/20261021");
	assert.equal(parsedAllDay.searchParams.get("ctz"), null);

	// 3. Timed notice Google Calendar URL (with midnight rollover)
	const timedUrl = buildGoogleCalendarUrl({
		id: "timed1",
		title: "Midnight Aarti",
		date: "2026-12-31T00:00:00.000Z",
		time: "23:30",
	});
	const parsedTimed = new URL(timedUrl);
	assert.equal(parsedTimed.searchParams.get("dates"), "20261231T233000/20270101T003000");
	assert.equal(parsedTimed.searchParams.get("ctz"), "Europe/Oslo");

	// 4. All-day .ics output (Apple Calendar & standard iCal)
	const allDayIcs = buildNoticeIcs({
		id: "abc123",
		title: "Notice, Special; Test",
		description: "Line 1\nLine 2",
		date: "2026-11-30T00:00:00.000Z",
		url: "https://nepalihindu.no/en/notices?noticeId=abc123",
	});
	assert.ok(allDayIcs.includes("BEGIN:VCALENDAR\r\n"));
	assert.ok(allDayIcs.includes("UID:notice-abc123@nepalihindu.no\r\n"));
	assert.ok(allDayIcs.includes("DTSTART;VALUE=DATE:20261130\r\n"));
	assert.ok(allDayIcs.includes("DTEND;VALUE=DATE:20261201\r\n"));
	assert.ok(allDayIcs.includes("SUMMARY:Notice\\, Special\\; Test\r\n"));
	assert.ok(allDayIcs.includes("DESCRIPTION:Line 1\\nLine 2\\n\\nView notice: https://nepalihindu.no/en/notic"));
	assert.ok(allDayIcs.endsWith("END:VCALENDAR\r\n"));

	// 5. Timed .ics output includes Europe/Oslo VTIMEZONE
	const timedIcs = buildNoticeIcs({
		id: "timed1",
		title: "Morning Puja",
		date: "2026-12-10",
		time: "09:15",
	});
	assert.ok(timedIcs.includes("BEGIN:VTIMEZONE\r\nTZID:Europe/Oslo\r\n"));
	assert.ok(timedIcs.includes("DTSTART;TZID=Europe/Oslo:20261210T091500\r\n"));
	assert.ok(timedIcs.includes("DTEND;TZID=Europe/Oslo:20261210T101500\r\n"));

	// 6. Long Devanagari notice stays well under Google Calendar URI length limits
	const longNepaliBody = "नेपाली हिन्दू मन्दिरको महत्वपूर्ण सूचना। ".repeat(120);
	const longUrl = buildGoogleCalendarUrl({
		id: "6b0d24d73f2944e0dcb51430",
		title: "महत्त्वपूर्ण जानकारी: तपाईं नर्वेको कुन धार्मिक संस्थामा आबद्ध हुनुहुन्छ, आफ्नो सदस्यता जाँच गर्नुहोस् !",
		description: longNepaliBody,
		date: "2026-11-30T00:00:00.000Z",
		url: "https://nepalihindu.no/en/notices?noticeId=6b0d24d73f2944e0dcb51430",
	});
	assert.ok(longUrl.length <= 1800, `Expected <= 1800 chars, got ${longUrl.length}`);

	// 7. Online event .ics includes meeting link in LOCATION, URL, and DESCRIPTION
	const onlineEventIcs = buildEventIcs({
		id: "evt-online-1",
		title: "Online Bhagavad Gita Class",
		date: "2026-12-20",
		time: "18:00",
		eventMode: "online",
		onlinePlatform: "Zoom",
		onlineMeetingLink: "https://zoom.us/j/123456789",
		registrationId: "REG-ABC123",
	});
	const unfoldedOnline = onlineEventIcs.replace(/\r\n /g, "");
	assert.ok(unfoldedOnline.includes("UID:event-evt-online-1@nepalihindu.no\r\n"));
	assert.ok(unfoldedOnline.includes("LOCATION:https://zoom.us/j/123456789\r\n"));
	assert.ok(unfoldedOnline.includes("URL:https://zoom.us/j/123456789\r\n"));
	assert.ok(unfoldedOnline.includes("Registration ID: REG-ABC123"));
	assert.ok(unfoldedOnline.includes("Format: Online (Zoom)"));

	// 8. Hybrid event .ics includes both venue and online link
	const hybridEventIcs = buildEventIcs({
		id: "evt-hybrid-1",
		title: "Shiva Ratri Discourse",
		date: "2026-12-22",
		time: "17:00",
		eventMode: "hybrid",
		venue: "Pashupatinath Temple Oslo",
		onlinePlatform: "Google Meet",
		onlineMeetingLink: "https://meet.google.com/abc-defg-hij",
	});
	const unfoldedHybrid = hybridEventIcs.replace(/\r\n /g, "");
	assert.ok(unfoldedHybrid.includes("Pashupatinath Temple Oslo"));
	assert.ok(unfoldedHybrid.includes("https://meet.google.com/abc-defg-hij"));
}
