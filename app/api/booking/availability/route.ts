import { NextResponse } from "next/server";
import { getAvailabilityForDate } from "@/lib/bookingCatalogService";

export async function GET(request: Request) {
	try {
		const { searchParams } = new URL(request.url);
		const date = searchParams.get("date") || "";
		const pujariId = searchParams.get("pujariId") || "any";
		const category = searchParams.get("category") || "pujari";
		const locationType = searchParams.get("locationType") || "temple";

		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return NextResponse.json({ error: "Valid YYYY-MM-DD date is required" }, { status: 400 });
		}

		const availability = await getAvailabilityForDate({ date, pujariId, category, locationType });
		return NextResponse.json(availability);
	} catch (error) {
		console.error("[GET /api/booking/availability] Error:", error);
		return NextResponse.json({ error: "Failed to load availability" }, { status: 500 });
	}
}
