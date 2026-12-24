import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessBookingsAndPujaris } from "@/lib/roles";
import connectDB from "@/lib/mongodb";
import PujaService from "@/models/PujaService.Model";
import TempleSpace from "@/models/TempleSpace.Model";
import BookingConfig from "@/models/BookingConfig.Model";
import { ensureBookingCatalogSeeded } from "@/lib/bookingCatalogService";

async function requireAdmin() {
	const session = await getServerSession(authOptions);
	if (!session?.user || !canAccessBookingsAndPujaris(session.user.role)) {
		return null;
	}
	return session;
}

function makeSlug(value: string, fallbackPrefix: string): string {
	const base = value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return base || `${fallbackPrefix}-${Date.now()}`;
}

export async function GET() {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	await ensureBookingCatalogSeeded();
	const [pujas, halls, config] = await Promise.all([
		PujaService.find().sort({ order: 1, createdAt: 1 }).lean(),
		TempleSpace.find().sort({ order: 1, createdAt: 1 }).lean(),
		BookingConfig.findOne({ singletonKey: "default" }).lean(),
	]);

	return NextResponse.json({ pujas, halls, config });
}

export async function POST(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const body = await request.json();
		const kind = body?.kind;

		if (kind === "puja") {
			const data = body.data || {};
			const enTitle = data?.title?.en?.trim();
			if (!enTitle) {
				return NextResponse.json({ error: "English title is required" }, { status: 400 });
			}
			const slug = data.slug?.trim() || `${makeSlug(enTitle, "puja")}-${Date.now().toString().slice(-4)}`;
			const created = await PujaService.create({
				slug,
				title: data.title,
				subtitle: data.subtitle || { en: "", no: "", ne: "" },
				badge: data.badge || { en: "", no: "", ne: "" },
				durationMinutes: Number(data.durationMinutes || 90),
				priceNOK: Number(data.priceNOK || 0),
				allowsHomeVisit: Boolean(data.allowsHomeVisit),
				imageUrl: typeof data.imageUrl === "string" ? data.imageUrl.trim() : "",
				samagriItems: data.samagriItems || { en: [], no: [], ne: [] },
				order: Number(data.order || 0),
				isActive: data.isActive !== false,
			});
			return NextResponse.json({ item: created }, { status: 201 });
		}

		if (kind === "hall") {
			const data = body.data || {};
			const enTitle = data?.title?.en?.trim();
			if (!enTitle) {
				return NextResponse.json({ error: "English title is required" }, { status: 400 });
			}
			const slug = data.slug?.trim() || `${makeSlug(enTitle, "hall")}-${Date.now().toString().slice(-4)}`;
			const created = await TempleSpace.create({
				slug,
				title: data.title,
				subtitle: data.subtitle || { en: "", no: "", ne: "" },
				capacity: data.capacity || { en: "", no: "", ne: "" },
				durationHours: Number(data.durationHours || 4),
				priceNOK: Number(data.priceNOK || 0),
				includesKeyboxPin: data.includesKeyboxPin !== false,
				highlights: data.highlights || { en: [], no: [], ne: [] },
				order: Number(data.order || 0),
				isActive: data.isActive !== false,
			});
			return NextResponse.json({ item: created }, { status: 201 });
		}

		return NextResponse.json({ error: "Invalid catalog kind" }, { status: 400 });
	} catch (error) {
		console.error("[POST /api/admin/booking-catalog] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to create item" },
			{ status: 500 }
		);
	}
}

export async function PATCH(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const body = await request.json();
		const kind = body?.kind;

		if (kind === "puja") {
			const { id, data } = body;
			if (!id) return NextResponse.json({ error: "Puja ID is required" }, { status: 400 });
			const updated = await PujaService.findByIdAndUpdate(
				id,
				{
					$set: {
						title: data.title,
						subtitle: data.subtitle,
						badge: data.badge,
						durationMinutes: Number(data.durationMinutes || 90),
						priceNOK: Number(data.priceNOK || 0),
						allowsHomeVisit: Boolean(data.allowsHomeVisit),
						imageUrl: typeof data.imageUrl === "string" ? data.imageUrl.trim() : "",
						samagriItems: data.samagriItems,
						order: Number(data.order || 0),
						isActive: Boolean(data.isActive),
					},
				},
				{ new: true }
			);
			return NextResponse.json({ item: updated });
		}

		if (kind === "hall") {
			const { id, data } = body;
			if (!id) return NextResponse.json({ error: "Temple space ID is required" }, { status: 400 });
			const updated = await TempleSpace.findByIdAndUpdate(
				id,
				{
					$set: {
						title: data.title,
						subtitle: data.subtitle,
						capacity: data.capacity,
						durationHours: Number(data.durationHours || 4),
						priceNOK: Number(data.priceNOK || 0),
						includesKeyboxPin: Boolean(data.includesKeyboxPin),
						highlights: data.highlights,
						order: Number(data.order || 0),
						isActive: Boolean(data.isActive),
					},
				},
				{ new: true }
			);
			return NextResponse.json({ item: updated });
		}

		if (kind === "config") {
			const { data } = body;
			const updated = await BookingConfig.findOneAndUpdate(
				{ singletonKey: "default" },
				{
					$set: {
						isDemoMode: Boolean(data.isDemoMode),
						homeVisitTravelFeeNOK: Number(data.homeVisitTravelFeeNOK ?? 400),
						samagriKitPriceNOK: Number(data.samagriKitPriceNOK ?? 350),
						memberDiscountPercent: Math.min(100, Math.max(0, Number(data.memberDiscountPercent ?? 20))),
						defaultTimeSlots: Array.isArray(data.defaultTimeSlots) ? data.defaultTimeSlots : undefined,
						badgeText: data.badgeText,
						sectionTitle: data.sectionTitle,
						sectionSubtitle: data.sectionSubtitle,
						keyboxNotice: data.keyboxNotice,
					},
				},
				{ new: true, upsert: true }
			);
			return NextResponse.json({ config: updated });
		}

		return NextResponse.json({ error: "Invalid update kind" }, { status: 400 });
	} catch (error) {
		console.error("[PATCH /api/admin/booking-catalog] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to update item" },
			{ status: 500 }
		);
	}
}

export async function DELETE(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const { searchParams } = new URL(request.url);
		const kind = searchParams.get("kind");
		const id = searchParams.get("id");

		if (!kind || !id) {
			return NextResponse.json({ error: "kind and id are required" }, { status: 400 });
		}

		if (kind === "puja") {
			await PujaService.findByIdAndDelete(id);
			return NextResponse.json({ success: true });
		}

		if (kind === "hall") {
			await TempleSpace.findByIdAndDelete(id);
			return NextResponse.json({ success: true });
		}

		return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
	} catch (error) {
		console.error("[DELETE /api/admin/booking-catalog] Error:", error);
		return NextResponse.json({ error: "Failed to delete item" }, { status: 500 });
	}
}
