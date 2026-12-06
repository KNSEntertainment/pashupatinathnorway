import { NextResponse } from "next/server";
import { getPublicBookingCatalog } from "@/lib/bookingCatalogService";

export async function GET(request: Request) {
	try {
		const { searchParams } = new URL(request.url);
		const locale = searchParams.get("locale") || "en";
		const catalog = await getPublicBookingCatalog(locale);
		return NextResponse.json(catalog);
	} catch (error) {
		console.error("[GET /api/booking/catalog] Error:", error);
		return NextResponse.json({ error: "Failed to load booking catalog" }, { status: 500 });
	}
}
