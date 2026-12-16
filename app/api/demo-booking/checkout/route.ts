import crypto from "crypto";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import connectDB from "@/lib/mongodb";
import PujaService from "@/models/PujaService.Model";
import TempleSpace from "@/models/TempleSpace.Model";
import BookingConfig from "@/models/BookingConfig.Model";
import Pujari from "@/models/Pujari.Model";
import Booking from "@/models/Booking.Model";
import {
	ensureBookingCatalogSeeded,
	getAvailabilityForDate,
	pickLocalized,
} from "@/lib/bookingCatalogService";

const ALLOWED_LOCALES = new Set(["en", "no", "ne"]);
const ALLOWED_CANCEL_PATHS = new Set(["", "/booking", "/booking/pujari", "/booking/hall", "/booking/combined"]);

export async function POST(request: Request) {
	try {
		if (!process.env.STRIPE_SECRET_KEY) {
			return NextResponse.json({ error: "Stripe is not configured on the server" }, { status: 500 });
		}

		await connectDB();
		await ensureBookingCatalogSeeded();

		const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
			apiVersion: "2026-02-25.clover",
		});

		const body = await request.json();
		const category: "pujari" | "hall" | "combined" =
			body.category === "hall" || body.category === "combined" ? body.category : "pujari";
		const pujaId = typeof body.pujaId === "string" ? body.pujaId : "";
		const hallId = typeof body.hallId === "string" ? body.hallId : "";
		const locationType: "temple" | "home_visit" =
			body.locationType === "home_visit" ? "home_visit" : "temple";
		const includeSamagriKit = Boolean(body.includeSamagriKit);
		const isTempleMember = Boolean(body.isTempleMember);
		const date = typeof body.date === "string" ? body.date.trim() : "";
		const timeSlotId = typeof body.timeSlotId === "string" ? body.timeSlotId : "";
		const timeSlotLabelInput = typeof body.timeSlotLabel === "string" ? body.timeSlotLabel : "";
		const pujariId = typeof body.pujariId === "string" ? body.pujariId : "any";
		const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
		const customerEmail = typeof body.customerEmail === "string" ? body.customerEmail.trim() : "";
		const customerPhone = typeof body.customerPhone === "string" ? body.customerPhone.trim() : "";
		const homeAddress = typeof body.homeAddress === "string" ? body.homeAddress.trim() : "";
		const gotraOrNotes = typeof body.gotraOrNotes === "string" ? body.gotraOrNotes.trim() : "";
		const locale = ALLOWED_LOCALES.has(body.locale) ? body.locale : "en";
		const cancelReturnPath =
			typeof body.returnPath === "string" && ALLOWED_CANCEL_PATHS.has(body.returnPath)
				? body.returnPath
				: "";

		if (!customerName || !customerEmail || !customerPhone) {
			return NextResponse.json(
				{ error: "Full name, email address, and Norwegian phone number are required" },
				{ status: 400 }
			);
		}

		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		if (!emailRegex.test(customerEmail)) {
			return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
		}

		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return NextResponse.json({ error: "Please choose a preferred date" }, { status: 400 });
		}

		/* eslint-disable @typescript-eslint/no-explicit-any */
		const [configDoc, pujaDoc, hallDoc, pujariDoc] = await Promise.all([
			BookingConfig.findOne({ singletonKey: "default" }).lean<Record<string, any> | null>(),
			category !== "hall"
				? (pujaId
						? PujaService.findById(pujaId).lean<Record<string, any> | null>()
						: PujaService.findOne({ isActive: true }).sort({ order: 1 }).lean<Record<string, any> | null>())
				: Promise.resolve(null),
			category !== "pujari"
				? (hallId
						? TempleSpace.findById(hallId).lean<Record<string, any> | null>()
						: TempleSpace.findOne({ isActive: true }).sort({ order: 1 }).lean<Record<string, any> | null>())
				: Promise.resolve(null),
			category !== "hall" && pujariId && pujariId !== "any"
				? Pujari.findById(pujariId).lean<Record<string, any> | null>()
				: Promise.resolve(null),
		]);
		/* eslint-enable @typescript-eslint/no-explicit-any */

		if (category !== "hall" && !pujaDoc) {
			return NextResponse.json({ error: "Selected puja service was not found" }, { status: 404 });
		}
		if (category !== "pujari" && !hallDoc) {
			return NextResponse.json({ error: "Selected temple area/hall was not found" }, { status: 404 });
		}

		const effectiveLocation: "temple" | "home_visit" =
			category === "hall" || !pujaDoc?.allowsHomeVisit ? "temple" : locationType;

		if (category !== "hall" && effectiveLocation === "home_visit" && pujariDoc && !pujariDoc.supportsHomeVisit) {
			return NextResponse.json(
				{ error: "Selected Pujari is not available for Home Visit bookings. Please select another Pujari." },
				{ status: 400 }
			);
		}

		if (category !== "hall" && effectiveLocation === "home_visit" && !homeAddress) {
			return NextResponse.json(
				{ error: "Home address is required for Home Visit bookings" },
				{ status: 400 }
			);
		}

		// Verify exact selected slot is still available on the selected date (do not silently fall back)
		const availability = await getAvailabilityForDate({
			date,
			pujariId: pujariDoc ? String(pujariDoc._id) : "any",
			category,
			locationType: effectiveLocation,
		});
		const matchedSlot =
			timeSlotId || timeSlotLabelInput
				? availability.slots.find(
						(s: { id: string; label: string }) =>
							s.id === timeSlotId || s.label === timeSlotLabelInput
				  )
				: availability.slots[0];

		if (!matchedSlot) {
			return NextResponse.json(
				{ error: "Selected time slot is no longer available. Please choose another slot." },
				{ status: 409 }
			);
		}

		const basePriceNOK = pujaDoc ? Number(pujaDoc.priceNOK || 0) : 0;
		const hallPriceNOK = hallDoc ? Number(hallDoc.priceNOK || 0) : 0;
		const travelFeeNOK =
			category !== "hall" && effectiveLocation === "home_visit" && pujaDoc?.slug !== "griha-pravesh"
				? Number(configDoc?.homeVisitTravelFeeNOK ?? 400)
				: 0;
		const samagriKitNOK =
			category !== "hall" && includeSamagriKit ? Number(configDoc?.samagriKitPriceNOK ?? 350) : 0;

		const subtotal = basePriceNOK + hallPriceNOK + travelFeeNOK + samagriKitNOK;
		const discountRate = Number(configDoc?.memberDiscountPercent ?? 20) / 100;
		const memberDiscountNOK = isTempleMember ? Math.round(subtotal * discountRate) : 0;
		const totalNOK = Math.max(50, subtotal - memberDiscountNOK);

		const serviceTitle = pujaDoc
			? pickLocalized(pujaDoc.title, locale)
			: pickLocalized(hallDoc?.title, locale);
		const hallTitle = hallDoc ? pickLocalized(hallDoc.title, locale) : "";
		const pujariName =
			category === "hall"
				? "N/A (Hall Hire Only)"
				: pujariDoc?.name || "Any Available Pujari";

		const bookingRef = `PN-${crypto.randomInt(100000, 999999)}`;

		const requiresKeyboxPin =
			(category === "hall" || category === "combined") &&
			Boolean(hallDoc ? hallDoc.includesKeyboxPin !== false : true);

		const booking = await Booking.create({
			bookingRef,
			isDemo: Boolean(configDoc?.isDemoMode ?? true),
			category,
			pujaServiceId: pujaDoc?._id || null,
			pujaSlug: pujaDoc?.slug || "",
			serviceTitle,
			templeSpaceId: hallDoc?._id || null,
			hallSlug: hallDoc?.slug || "",
			hallTitle,
			locationType: effectiveLocation,
			pujariId: pujariDoc?._id || null,
			pujariName,
			date,
			timeSlotId: matchedSlot.id,
			timeSlotLabel: matchedSlot.label,
			customerName,
			customerEmail,
			customerPhone,
			homeAddress: effectiveLocation === "home_visit" ? homeAddress : "",
			gotraOrNotes,
			locale,
			includeSamagriKit: Boolean(includeSamagriKit && category !== "hall"),
			isTempleMember,
			totalNOK,
			requiresKeyboxPin,
			paymentMethod: "stripe",
			paymentStatus: "pending",
			pujariStatus: category === "hall" ? "not_required" : "pending",
			status: "pending_payment",
		});

		const requestOrigin = request.headers.get("origin");
		const baseUrl = (requestOrigin || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

		const prefix = configDoc?.isDemoMode ? "[DEMO] " : "";
		const productLabel =
			category === "combined" && hallTitle
				? `${prefix}${serviceTitle} + ${hallTitle}`
				: `${prefix}${serviceTitle}`;

		const descriptionParts = [
			`Booking (${bookingRef})`,
			`${date} • ${matchedSlot.label}`,
			effectiveLocation === "home_visit" && category !== "hall" ? "Home Visit" : "At Temple",
			includeSamagriKit && category !== "hall" ? "Includes Samagri Kit" : null,
			isTempleMember ? `Member Rate (-${configDoc?.memberDiscountPercent ?? 20}%)` : null,
		].filter(Boolean);

		const session = await stripe.checkout.sessions.create({
			payment_method_types: ["card"],
			mode: "payment",
			customer_email: customerEmail,
			line_items: [
				{
					price_data: {
						currency: "nok",
						product_data: {
							name: productLabel.slice(0, 200),
							description: descriptionParts.join(" | ").slice(0, 400),
						},
						unit_amount: totalNOK * 100,
					},
					quantity: 1,
				},
			],
			success_url: `${baseUrl}/${locale}/demo-booking/success?session_id={CHECKOUT_SESSION_ID}`,
			cancel_url: `${baseUrl}/${locale}${cancelReturnPath}?demo_booking_canceled=true#demo-booking`,
			metadata: {
				demoBooking: "true",
				isDemo: String(Boolean(configDoc?.isDemoMode ?? true)),
				bookingId: String(booking._id),
				bookingRef,
				category,
				serviceTitle: serviceTitle.slice(0, 200),
				hallTitle: hallTitle.slice(0, 200),
				locationType: effectiveLocation,
				pujariName: pujariName.slice(0, 120),
				date: date.slice(0, 40),
				timeSlot: matchedSlot.label.slice(0, 60),
				customerName: customerName.slice(0, 120),
				customerEmail: customerEmail.slice(0, 150),
				customerPhone: customerPhone.slice(0, 40),
				homeAddress: homeAddress.slice(0, 250),
				gotraOrNotes: gotraOrNotes.slice(0, 400),
				includeSamagriKit: String(includeSamagriKit && category !== "hall"),
				isTempleMember: String(isTempleMember),
				requiresKeyboxPin: String(requiresKeyboxPin),
				totalNOK: String(totalNOK),
			},
		});

		await Booking.findByIdAndUpdate(booking._id, {
			stripeSessionId: session.id,
		});

		return NextResponse.json({
			url: session.url,
			sessionId: session.id,
			bookingRef,
		});
	} catch (error) {
		console.error("[DemoBooking Checkout] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to initiate Stripe checkout" },
			{ status: 500 }
		);
	}
}
