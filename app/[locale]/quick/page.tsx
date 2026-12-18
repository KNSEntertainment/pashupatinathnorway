import { getNotices } from "@/lib/data/notices";
import { getEvents } from "@/lib/data/events";
import { normalizeDocs } from "@/lib/utils";
import QuickAccessHub, { QuickEventSummary, QuickNoticeSummary } from "@/components/pwa/QuickAccessHub";

export const dynamic = "force-dynamic";

export const metadata = {
	title: "Quick Access | Pashupatinath Norway Temple",
	description: "Quick access to temple notices, Puja & hall bookings, donations, events, and your Member ID card.",
};

export default async function QuickAccessPage() {
	const [rawNotices, rawEvents] = await Promise.all([getNotices(3), getEvents()]);

	const normalizedNotices = normalizeDocs(rawNotices as Array<{ _id: unknown } & Record<string, unknown>>);
	const notices: QuickNoticeSummary[] = normalizedNotices.slice(0, 3).map((item) => ({
		_id: String(item._id ?? ""),
		noticetitle: String(item.noticetitle ?? ""),
		noticedate: item.noticedate instanceof Date ? item.noticedate.toISOString() : String(item.noticedate ?? ""),
		noticetime: item.noticetime ? String(item.noticetime) : undefined,
	}));

	const todayStart = new Date();
	todayStart.setHours(0, 0, 0, 0);

	const normalizedEvents = normalizeDocs(rawEvents as Array<{ _id: unknown } & Record<string, unknown>>);
	const upcomingEvents = normalizedEvents
		.filter((item) => {
			if (!item.eventdate) return false;
			const d = new Date(item.eventdate instanceof Date ? item.eventdate : String(item.eventdate));
			return !Number.isNaN(d.getTime()) && d >= todayStart;
		})
		.sort((a, b) => {
			const da = new Date(String(a.eventdate)).getTime();
			const db = new Date(String(b.eventdate)).getTime();
			return da - db;
		});

	const eventsSource = upcomingEvents.length > 0 ? upcomingEvents : normalizedEvents;
	const events: QuickEventSummary[] = eventsSource.slice(0, 3).map((item) => ({
		_id: String(item._id ?? ""),
		eventname: String(item.eventname ?? ""),
		eventdate: item.eventdate instanceof Date ? item.eventdate.toISOString() : String(item.eventdate ?? ""),
		eventtime: item.eventtime ? String(item.eventtime) : undefined,
		eventvenue: item.eventvenue ? String(item.eventvenue) : undefined,
		eventMode: item.eventMode ? String(item.eventMode) : undefined,
		onlinePlatform: item.onlinePlatform ? String(item.onlinePlatform) : undefined,
	}));

	return <QuickAccessHub notices={notices} events={events} />;
}
