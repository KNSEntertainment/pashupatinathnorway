import assert from "node:assert/strict";
import {
	detectOnlinePlatform,
	getEventFormatLabel,
	getEventLocationSummary,
	hasOnlineAccess,
	isHybridEvent,
	isOnlineOnlyEvent,
	isPaidEvent,
	isValidHttpUrl,
	normalizeEventMode,
	requiresInPersonPass,
	sanitizeEventForViewer,
} from "./eventFormat";

export function runEventFormatUnitTests(): void {
	assert.equal(normalizeEventMode(undefined), "physical");
	assert.equal(normalizeEventMode("ONLINE"), "online");
	assert.equal(normalizeEventMode("hybrid"), "hybrid");
	assert.equal(normalizeEventMode("invalid"), "physical");

	assert.equal(isOnlineOnlyEvent({ eventMode: "online" }), true);
	assert.equal(isOnlineOnlyEvent({ eventMode: "hybrid" }), false);
	assert.equal(isHybridEvent({ eventMode: "hybrid" }), true);
	assert.equal(hasOnlineAccess({ eventMode: "online" }), true);
	assert.equal(hasOnlineAccess({ eventMode: "hybrid" }), true);
	assert.equal(hasOnlineAccess({ eventMode: "physical" }), false);
	assert.equal(requiresInPersonPass({ eventMode: "online" }), false);
	assert.equal(requiresInPersonPass({ eventMode: "hybrid" }), true);
	assert.equal(requiresInPersonPass({ eventMode: "physical" }), true);

	assert.equal(isPaidEvent({ memberPrice: 0, guestPrice: 0 }), false);
	assert.equal(isPaidEvent({ memberPrice: 100, guestPrice: 0 }), true);
	assert.equal(isPaidEvent({ memberPrice: 0, guestPrice: 150 }), true);
	assert.equal(isPaidEvent({ memberPrice: undefined, guestPrice: null }), false);

	assert.equal(isValidHttpUrl("https://zoom.us/j/123456"), true);
	assert.equal(isValidHttpUrl("http://meet.google.com/abc-defg-hij"), true);
	assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
	assert.equal(isValidHttpUrl("not a url"), false);

	assert.equal(detectOnlinePlatform("https://us02web.zoom.us/j/123"), "Zoom");
	assert.equal(detectOnlinePlatform("https://meet.google.com/abc-defg-hij"), "Google Meet");
	assert.equal(detectOnlinePlatform("https://teams.microsoft.com/l/meetup-join/123"), "Microsoft Teams");
	assert.equal(detectOnlinePlatform("https://youtu.be/abc123"), "YouTube Live");
	assert.equal(detectOnlinePlatform("https://www.facebook.com/live/123"), "Facebook Live");

	assert.equal(getEventFormatLabel({ eventMode: "online", onlineMeetingLink: "https://zoom.us/j/123" }), "Online · Zoom");
	assert.equal(getEventFormatLabel({ eventMode: "hybrid", onlinePlatform: "Google Meet" }), "Hybrid · Google Meet");
	assert.equal(getEventFormatLabel({ eventMode: "physical" }), "In-Person");

	assert.equal(
		getEventLocationSummary({ eventMode: "hybrid", eventvenue: "Temple Hall", onlinePlatform: "Zoom" }),
		"Temple Hall · Also online (Zoom)",
	);

	// Free online event keeps link publicly
	const freeOnline = sanitizeEventForViewer(
		{
			eventMode: "online",
			memberPrice: 0,
			guestPrice: 0,
			onlineMeetingLink: "https://zoom.us/j/999",
		},
		{ canViewPaidLink: false },
	);
	assert.equal(freeOnline.onlineMeetingLink, "https://zoom.us/j/999");
	assert.equal(freeOnline.meetingLinkRestricted, false);

	// Paid online event hides link from unauthorized viewer
	const paidOnlineHidden = sanitizeEventForViewer(
		{
			eventMode: "online",
			memberPrice: 0,
			guestPrice: 100,
			onlineMeetingLink: "https://zoom.us/j/secret",
		},
		{ canViewPaidLink: false },
	);
	assert.equal(paidOnlineHidden.onlineMeetingLink, "");
	assert.equal(paidOnlineHidden.meetingLinkRestricted, true);

	// Paid hybrid event shows link to authorized viewer (admin or registered member)
	const paidHybridVisible = sanitizeEventForViewer(
		{
			eventMode: "hybrid",
			memberPrice: 50,
			guestPrice: 150,
			onlineMeetingLink: "https://zoom.us/j/secret",
		},
		{ canViewPaidLink: true },
	);
	assert.equal(paidHybridVisible.onlineMeetingLink, "https://zoom.us/j/secret");
	assert.equal(paidHybridVisible.meetingLinkRestricted, false);
}
