import { NextResponse } from "next/server";
import { getAuthenticatedPujari } from "@/lib/pujariAuth";
import BookingConfig from "@/models/BookingConfig.Model";
import { ensureBookingCatalogSeeded } from "@/lib/bookingCatalogService";

export async function GET() {
	const { pujari } = await getAuthenticatedPujari();
	if (!pujari) {
		return NextResponse.json({ error: "Pujari access required" }, { status: 403 });
	}

	await ensureBookingCatalogSeeded();
	const config = await BookingConfig.findOne({ singletonKey: "default" }).lean<{
		defaultTimeSlots?: Array<{ id: string; label: string; startHour: string; endHour: string }>;
	} | null>();

	return NextResponse.json({
		pujari: {
			_id: String(pujari._id),
			name: pujari.name,
			supportsHomeVisit: Boolean(pujari.supportsHomeVisit),
			languages: pujari.languages || [],
			availableDates: [...(pujari.availableDates || [])].sort((a, b) =>
				a.date.localeCompare(b.date)
			),
		},
		defaultTimeSlots: config?.defaultTimeSlots || [],
	});
}

export async function PUT(request: Request) {
	const { pujari } = await getAuthenticatedPujari();
	if (!pujari) {
		return NextResponse.json({ error: "Pujari access required" }, { status: 403 });
	}

	try {
		const body = await request.json();

		if (Array.isArray(body.availableDates)) {
			// Replace normalized schedule sorted by date, filtering out empty dates
			const cleaned = body.availableDates
				.filter((d: { date?: string; slots?: unknown[] }) => d?.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
				.map((d: { date: string; slots?: Array<{ id?: string; label?: string; startHour: string; endHour: string }>; note?: string }) => ({
					date: d.date,
					note: (d.note || "").trim(),
					slots: Array.isArray(d.slots)
						? d.slots
								.filter((s) => s?.startHour && s?.endHour)
								.map((s) => ({
									id: s.id || `${s.startHour}-${s.endHour}`,
									label: s.label || `${s.startHour} – ${s.endHour}`,
									startHour: s.startHour,
									endHour: s.endHour,
								}))
						: [],
				}))
				.filter((d: { slots: unknown[] }) => d.slots.length > 0)
				.sort((a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date));

			pujari.availableDates = cleaned;
		}

		if (typeof body.supportsHomeVisit === "boolean") {
			pujari.supportsHomeVisit = body.supportsHomeVisit;
		}
		if (Array.isArray(body.languages)) {
			pujari.languages = body.languages;
		}

		await pujari.save();

		return NextResponse.json({
			success: true,
			availableDates: pujari.availableDates,
			supportsHomeVisit: pujari.supportsHomeVisit,
			languages: pujari.languages,
		});
	} catch (error) {
		console.error("[PUT /api/pujari/availability] Error:", error);
		return NextResponse.json({ error: "Failed to save availability" }, { status: 500 });
	}
}
