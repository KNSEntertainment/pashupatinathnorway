import connectDB from "@/lib/mongodb";
import PujaService from "@/models/PujaService.Model";
import TempleSpace from "@/models/TempleSpace.Model";
import BookingConfig from "@/models/BookingConfig.Model";
import Pujari from "@/models/Pujari.Model";
import Booking from "@/models/Booking.Model";

export type SupportedLocale = "en" | "no" | "ne";

export interface LocalizedText {
	en: string;
	no: string;
	ne: string;
}

export interface LocalizedStringArray {
	en: string[];
	no: string[];
	ne: string[];
}

export const DEFAULT_PUJA_SEEDS = [
	{
		slug: "satyanarayan-puja",
		title: {
			en: "Satyanarayan Puja",
			no: "Satyanarayan Puja",
			ne: "सत्यनारायण पूजा",
		},
		subtitle: {
			en: "Auspicious family worship with katha, sankalpa & prasad",
			no: "Tradisjonell familiebønn med katha, sankalpa og prasad",
			ne: "कथा, संकल्प र प्रसादसहितको पारिवारिक शुभ पूजा",
		},
		badge: {
			en: "Most Popular",
			no: "Mest populær",
			ne: "लोकप्रिय",
		},
		durationMinutes: 120,
		priceNOK: 1500,
		allowsHomeVisit: true,
		imageUrl: "https://res.cloudinary.com/dspsvccws/image/upload/v1779543718/rituals_images/jqblubuslqe8075m011a.jpg",
		samagriItems: {
			en: ["Kalash & Coconut", "Panchamrit", "Fruits & Sweets", "Incense & Diya", "Red/Yellow Cloth"],
			no: ["Kalash og kokosnøtt", "Panchamrit", "Frukt og søtsaker", "Røkelse og diya", "Rødt/gult klede"],
			ne: ["कलश र नरिवल", "पञ्चामृत", "फलफूल र मिठाई", "धूप र दियो", "रातो/पहेँलो कपडा"],
		},
		order: 1,
		isActive: true,
	},
	{
		slug: "rudrabhishekam",
		title: {
			en: "Rudrabhishekam",
			no: "Rudrabhishekam",
			ne: "रुद्राभिषेक",
		},
		subtitle: {
			en: "Sacred Shiva abhishek chanting at Pashupatinath altar",
			no: "Hellig Shiva-abhishek og mantra ved Pashupatinath-alteret",
			ne: "पशुपतिनाथ मन्दिरमा विशेष शिव रुद्राभिषेक पूजा",
		},
		badge: { en: "", no: "", ne: "" },
		durationMinutes: 90,
		priceNOK: 1100,
		allowsHomeVisit: false,
		imageUrl: "https://res.cloudinary.com/dspsvccws/image/upload/v1779543599/rituals_images/eowmmpqfj1nzqtcivq1z.jpg",
		samagriItems: {
			en: ["Milk, Yogurt & Honey", "Bel Patra", "White Flowers", "Bhasma & Chandan"],
			no: ["Melk, yoghurt og honning", "Bel-blader", "Hvite blomster", "Bhasma og sandeltre"],
			ne: ["दूध, दही र मह", "बेलपत्र", "सेतो फूल", "भस्म र चन्दन"],
		},
		order: 2,
		isActive: true,
	},
	{
		slug: "griha-pravesh",
		title: {
			en: "Griha Pravesh (Home Blessing)",
			no: "Griha Pravesh (Husvelsignelse)",
			ne: "गृह प्रवेश पूजा",
		},
		subtitle: {
			en: "Vastu & housewarming puja for your new home in Norway",
			no: "Vastu og velsignelsesseremoni for nytt hjem i Norge",
			ne: "नयाँ घर प्रवेश र वास्तु शान्तिका लागि विशेष पूजा",
		},
		badge: {
			en: "Home Visit",
			no: "Hjemmebesøk",
			ne: "घरमै पूजा",
		},
		durationMinutes: 150,
		priceNOK: 2100,
		allowsHomeVisit: true,
		samagriItems: {
			en: ["Havan Samagri", "Mango Leaves", "Kalash & Copper Vessel", "Ghee & Camphor"],
			no: ["Havan-samagri", "Mangoblader", "Kalash og kobberkar", "Ghee og kamfer"],
			ne: ["हवन सामग्री", "आँपको पात", "कलश र तामाको भाँडो", "घिउ र कपुर"],
		},
		order: 3,
		isActive: true,
	},
	{
		slug: "namakaran-samskara",
		title: {
			en: "Namakaran / Pasni / Bratabandha",
			no: "Namakaran / Pasni / Bratabandha",
			ne: "न्वारन / पास्नी / व्रतबन्ध",
		},
		subtitle: {
			en: "Traditional Vedic life-milestone ceremony for children",
			no: "Tradisjonell vedisk livsseremoni for barn og familie",
			ne: "बालबालिकाको वैदिक संस्कार तथा शुभ कर्मकाण्ड",
		},
		badge: { en: "", no: "", ne: "" },
		durationMinutes: 150,
		priceNOK: 2400,
		allowsHomeVisit: true,
		samagriItems: {
			en: ["Puja Thali", "Akshata & Betel Nuts", "New Cloth Offering", "Sacred Thread (if applicable)"],
			no: ["Puja-fat", "Akshata og betelnøtter", "Nytt tøystykke", "Hellig tråd (ved behov)"],
			ne: ["पूजा थाली", "अक्षता र सुपारी", "नयाँ वस्त्र", "जनै (आवश्यक अनुसार)"],
		},
		order: 4,
		isActive: true,
	},
	{
		slug: "vahan-archana",
		title: {
			en: "Vahan Puja / Special Sankalpa",
			no: "Vahan Puja / Spesiell Sankalpa",
			ne: "वाहन पूजा / विशेष संकल्प",
		},
		subtitle: {
			en: "Blessing for new vehicle, birthday, or special intention",
			no: "Velsignelse av nytt kjøretøy, bursdag eller spesiell intensjon",
			ne: "नयाँ सवारी साधन, जन्मदिन वा विशेष कामनाका लागि पूजा",
		},
		badge: { en: "", no: "", ne: "" },
		durationMinutes: 45,
		priceNOK: 750,
		allowsHomeVisit: false,
		samagriItems: {
			en: ["Flower Garland", "Lemon & Coconut", "Sindoor & Akshata"],
			no: ["Blomsterkrans", "Sitron og kokosnøtt", "Sindoor og akshata"],
			ne: ["फूलको माला", "कागती र नरिवल", "सिन्दूर र अक्षता"],
		},
		order: 5,
		isActive: true,
	},
	{
		slug: "daily-puja-aarti",
		title: {
			en: "Daily Puja & Aarti",
			no: "Daglig Puja & Aarti",
			ne: "दैनिक पूजा र आरती",
		},
		subtitle: {
			en: "Worship and prayers for peace and prosperity. Daily: 6:00 AM & 6:00 PM.",
			no: "Tilbeding og bønner for fred og velstand. Daglig: 06:00 & 18:00.",
			ne: "शान्ति र समृद्धिको लागि पूजा र प्रार्थना। दैनिक: बिहान ६:०० र बेलुका ६:००।",
		},
		badge: {
			en: "Daily Ritual",
			no: "Daglig ritual",
			ne: "दैनिक पूजा",
		},
		durationMinutes: 60,
		priceNOK: 500,
		allowsHomeVisit: false,
		imageUrl: "https://res.cloudinary.com/dspsvccws/image/upload/v1779542195/rituals_images/a0gcrqowhu8qz2ymwujb.jpg",
		samagriItems: {
			en: ["Flowers & Garland", "Incense & Diya", "Prasad Offering", "Akshata & Chandan"],
			no: ["Blomster og krans", "Røkelse og diya", "Prasad-offer", "Akshata og sandeltre"],
			ne: ["फूल र माला", "धूप र दियो", "प्रसाद अर्पण", "अक्षता र चन्दन"],
		},
		order: 6,
		isActive: true,
	},
	{
		slug: "hawan-yagya",
		title: {
			en: "Hawan & Yagya",
			no: "Hawan & Yagya",
			ne: "हवन र यज्ञ",
		},
		subtitle: {
			en: "Sacred fire rituals for purification, peace, and divine blessings.",
			no: "Hellige ild-ritualer for renselse, fred og guddommelige velsignelser.",
			ne: "शुद्धिकरण, शान्ति र दिव्य आशीर्वादका लागि पवित्र हवन तथा यज्ञ अनुष्ठान।",
		},
		badge: {
			en: "Sacred Fire",
			no: "Hellig ild",
			ne: "पवित्र हवन",
		},
		durationMinutes: 120,
		priceNOK: 1800,
		allowsHomeVisit: true,
		imageUrl: "https://res.cloudinary.com/dspsvccws/image/upload/v1779543746/rituals_images/n7trvu7ngsfefzi3w049.jpg",
		samagriItems: {
			en: ["Havan Samagri", "Ghee & Camphor", "Mango Wood & Leaves", "Kalash & Coconut"],
			no: ["Havan-samagri", "Ghee og kamfer", "Mangotre og blader", "Kalash og kokosnøtt"],
			ne: ["हवन सामग्री", "घिउ र कपुर", "आँपको दाउरा र पात", "कलश र नरिवल"],
		},
		order: 7,
		isActive: true,
	},
];

export const DEFAULT_HALL_SEEDS = [
	{
		slug: "main-prayer-hall",
		title: {
			en: "Main Temple & Prayer Hall",
			no: "Hovedtempel og bønnesal",
			ne: "मुख्य मन्दिर र प्रार्थना हल",
		},
		subtitle: {
			en: "Sacred main sanctuary with audio system & seating mats",
			no: "Hellig hovedsal med lydanlegg og sitteunderlag",
			ne: "साउण्ड सिस्टम र बस्ने व्यवस्थासहितको मुख्य प्रार्थना कक्ष",
		},
		capacity: {
			en: "Up to 80 guests",
			no: "Opptil 80 gjester",
			ne: "८० जनासम्म क्षमता",
		},
		durationHours: 4,
		priceNOK: 2500,
		includesKeyboxPin: true,
		highlights: {
			en: ["6-digit gate keybox PIN access", "Sound system & microphones", "Shoe rack & coat area"],
			no: ["6-sifret port-PIN for nøkkelboks", "Lydanlegg og mikrofoner", "Skohylle og garderobe"],
			ne: ["६-अङ्कको गेट कीबक्स PIN पहुँच", "साउण्ड सिस्टम र माइक", "जुत्ता र कोट राख्ने स्थान"],
		},
		order: 1,
		isActive: true,
	},
	{
		slug: "community-prasad-hall",
		title: {
			en: "Community & Prasad Dining Hall",
			no: "Fellesskaps- og prasadspisesal",
			ne: "सामुदायिक तथा प्रसाद भोजन हल",
		},
		subtitle: {
			en: "Warm gathering space for prasad, bhajan & family celebrations",
			no: "Hyggelig samlingsrom for prasad, bhajan og familiefeiringer",
			ne: "प्रसाद, भजन र पारिवारिक कार्यक्रमका लागि उपयुक्त हल",
		},
		capacity: {
			en: "Up to 60 guests",
			no: "Opptil 60 gjester",
			ne: "६० जनासम्म क्षमता",
		},
		durationHours: 4,
		priceNOK: 1800,
		includesKeyboxPin: true,
		highlights: {
			en: ["6-digit gate keybox PIN access", "Tables, chairs & serving counter", "Tea & hot water prep area"],
			no: ["6-sifret port-PIN for nøkkelboks", "Bord, stoler og serveringsdisk", "Te- og varmtvannsområde"],
			ne: ["६-अङ्कको गेट कीबक्स PIN पहुँच", "टेबल, कुर्सी र प्रसाद वितरण क्षेत्र", "चिया/तातो पानी व्यवस्था"],
		},
		order: 2,
		isActive: true,
	},
	{
		slug: "full-temple-premises",
		title: {
			en: "Full Temple Premises (Full Day)",
			no: "Hele tempelområdet (Heldag)",
			ne: "सम्पूर्ण मन्दिर परिसर (पूरा दिन)",
		},
		subtitle: {
			en: "Exclusive access to Prayer Hall, Dining Area & Kitchen",
			no: "Eksklusiv tilgang til bønnesal, spisesal og kjøkken",
			ne: "प्रार्थना हल, भोजन कक्ष र भान्छासहित सम्पूर्ण परिसर",
		},
		capacity: {
			en: "Up to 120 guests",
			no: "Opptil 120 gjester",
			ne: "१२० जनासम्म क्षमता",
		},
		durationHours: 8,
		priceNOK: 4500,
		includesKeyboxPin: true,
		highlights: {
			en: ["6-digit gate keybox PIN access", "Full day privacy", "Vegetarian kitchen access"],
			no: ["6-sifret port-PIN for nøkkelboks", "Heldagstilgang", "Tilgang til vegetarisk kjøkken"],
			ne: ["६-अङ्कको गेट कीबक्स PIN पहुँच", "पूरा दिनको विशेष पहुँच", "शाकाहारी भान्छा सुविधा"],
		},
		order: 3,
		isActive: true,
	},
];

export function pickLocalized(field: Partial<LocalizedText> | string | undefined, locale: string): string {
	if (!field) return "";
	if (typeof field === "string") return field;
	const loc = locale === "no" || locale === "ne" ? locale : "en";
	return field[loc]?.trim() || field.en?.trim() || field.no?.trim() || field.ne?.trim() || "";
}

export function pickLocalizedArray(
	field: Partial<LocalizedStringArray> | string[] | undefined,
	locale: string
): string[] {
	if (!field) return [];
	if (Array.isArray(field)) return field;
	const loc = locale === "no" || locale === "ne" ? locale : "en";
	const preferred = field[loc];
	if (Array.isArray(preferred) && preferred.length > 0) return preferred;
	if (Array.isArray(field.en) && field.en.length > 0) return field.en;
	if (Array.isArray(field.no) && field.no.length > 0) return field.no;
	if (Array.isArray(field.ne) && field.ne.length > 0) return field.ne;
	return [];
}

/**
 * Ensures initial catalog items exist in MongoDB on first run so Admin can
 * immediately customize all UI services, temple areas, rates, and Samagri.
 */
export async function ensureBookingCatalogSeeded() {
	await connectDB();

	const [pujaCount, hallCount, configDoc] = await Promise.all([
		PujaService.countDocuments(),
		TempleSpace.countDocuments(),
		BookingConfig.findOne({ singletonKey: "default" }),
	]);

	if (pujaCount === 0) {
		await PujaService.insertMany(DEFAULT_PUJA_SEEDS);
	}
	if (hallCount === 0) {
		await TempleSpace.insertMany(DEFAULT_HALL_SEEDS);
	}
	if (!configDoc) {
		await BookingConfig.create({ singletonKey: "default" });
	}
}

export async function getPublicBookingCatalog(locale: string = "en") {
	await ensureBookingCatalogSeeded();

	const [pujaDocs, hallDocs, configDoc, pujariDocs] = await Promise.all([
		PujaService.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).lean(),
		TempleSpace.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).lean(),
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		BookingConfig.findOne({ singletonKey: "default" }).lean<Record<string, any> | null>(),
		Pujari.find({ isActive: true }).sort({ name: 1 }).lean(),
	]);

	const pujas = pujaDocs.map((p) => ({
		id: String(p._id),
		slug: p.slug,
		title: pickLocalized(p.title, locale),
		subtitle: pickLocalized(p.subtitle, locale),
		badge: pickLocalized(p.badge, locale),
		durationMinutes: p.durationMinutes,
		priceNOK: p.priceNOK,
		allowsHomeVisit: Boolean(p.allowsHomeVisit),
		imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : "",
		samagriItems: pickLocalizedArray(p.samagriItems, locale),
	}));

	const halls = hallDocs.map((h) => ({
		id: String(h._id),
		slug: h.slug,
		title: pickLocalized(h.title, locale),
		subtitle: pickLocalized(h.subtitle, locale),
		capacity: pickLocalized(h.capacity, locale),
		durationHours: h.durationHours,
		priceNOK: h.priceNOK,
		includesKeyboxPin: Boolean(h.includesKeyboxPin),
		highlights: pickLocalizedArray(h.highlights, locale),
	}));

	const pujaris = pujariDocs.map((pj) => ({
		id: String(pj._id),
		name: pj.name,
		title: pickLocalized(pj.title, locale),
		bio: pickLocalized(pj.bio, locale),
		languages: pj.languages || [],
		supportsHomeVisit: Boolean(pj.supportsHomeVisit),
		availableDateCount: Array.isArray(pj.availableDates)
			? pj.availableDates.filter((d: { slots?: unknown[] }) => Array.isArray(d.slots) && d.slots.length > 0).length
			: 0,
	}));

	const cfg = configDoc || {
		isDemoMode: true,
		homeVisitTravelFeeNOK: 400,
		samagriKitPriceNOK: 350,
		memberDiscountPercent: 20,
		defaultTimeSlots: [],
		badgeText: {},
		sectionTitle: {},
		sectionSubtitle: {},
		keyboxNotice: {},
	};

	return {
		pujas,
		halls,
		pujaris,
		config: {
			isDemoMode: Boolean(cfg.isDemoMode),
			homeVisitTravelFeeNOK: Number(cfg.homeVisitTravelFeeNOK ?? 400),
			samagriKitPriceNOK: Number(cfg.samagriKitPriceNOK ?? 350),
			memberDiscountPercent: Number(cfg.memberDiscountPercent ?? 20),
			defaultTimeSlots: cfg.defaultTimeSlots || [],
			badgeText: pickLocalized(cfg.badgeText, locale),
			sectionTitle: pickLocalized(cfg.sectionTitle, locale),
			sectionSubtitle: pickLocalized(cfg.sectionSubtitle, locale),
			keyboxNotice: pickLocalized(cfg.keyboxNotice, locale),
		},
	};
}

export async function getAvailabilityForDate(params: {
	date: string;
	pujariId?: string;
	category?: string;
	locationType?: string;
}) {
	await ensureBookingCatalogSeeded();
	const { date, pujariId, category, locationType } = params;

	const pendingExpiryCutoff = new Date(Date.now() - 15 * 60 * 1000);

	const [configDoc, activePujaris, existingBookings] = await Promise.all([
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		BookingConfig.findOne({ singletonKey: "default" }).lean<Record<string, any> | null>(),
		Pujari.find({ isActive: true }).lean(),
		Booking.find({
			date,
			status: { $nin: ["declined", "cancelled"] },
			$or: [
				{ paymentStatus: "paid" },
				{ paymentStatus: "pending", createdAt: { $gte: pendingExpiryCutoff } },
			],
		}).lean(),
	]);

	const bookedHallSlotKeys = new Set(
		existingBookings
			.filter((b) => b.category === "hall" || b.category === "combined")
			.map((b) => (b.timeSlotId || b.timeSlotLabel || "").trim())
	);
	const bookedHallLabels = new Set(
		existingBookings
			.filter((b) => b.category === "hall" || b.category === "combined")
			.map((b) => (b.timeSlotLabel || "").trim())
	);

	// Hall-only bookings use default temple time slots (filtering out occupied hall slots)
	if (category === "hall") {
		const baseSlots = configDoc?.defaultTimeSlots || [];
		const slots = baseSlots
			.filter(
				(s: { id?: string; label: string }) =>
					!bookedHallLabels.has(s.label.trim()) &&
					!(s.id && bookedHallSlotKeys.has(s.id.trim()))
			)
			.map((s: { id: string; label: string; startHour: string; endHour: string }) => ({
				id: s.id,
				label: s.label,
				startHour: s.startHour,
				endHour: s.endHour,
				availablePujaris: [],
			}));
		return {
			date,
			source: "hall_schedule" as const,
			slots,
			upcomingDates: [] as string[],
		};
	}

	// If no active Pujaris exist in DB yet, return default fallback slots from BookingConfig
	// still filtering out any already-booked slots
	if (activePujaris.length === 0) {
		const fallbackBookedLabels = new Set(
			existingBookings.map((b) => (b.timeSlotLabel || "").trim())
		);
		const fallbackSlots = (configDoc?.defaultTimeSlots || [])
			.filter((s: { label: string }) => !fallbackBookedLabels.has(s.label.trim()))
			.map(
				(s: { id: string; label: string; startHour: string; endHour: string }) => ({
					id: s.id,
					label: s.label,
					startHour: s.startHour,
					endHour: s.endHour,
					availablePujaris: [],
				})
			);
		return {
			date,
			source: "default_fallback" as const,
			slots: fallbackSlots,
			upcomingDates: [] as string[],
		};
	}

	const eligiblePujaris =
		locationType === "home_visit" && category !== "hall"
			? activePujaris.filter((p) => Boolean(p.supportsHomeVisit))
			: activePujaris;

	const targetPujaris =
		pujariId && pujariId !== "any"
			? eligiblePujaris.filter((p) => String(p._id) === pujariId)
			: eligiblePujaris;

	// Helper: for any slot key/label, compute which active Pujaris are actually free
	const getFreePujarisForSlot = (dateStr: string, slotLabel: string, slotKey: string) => {
		const normalizedLabel = slotLabel.trim();

		// Find active Pujaris who have this slot open on dateStr and are NOT specifically booked on it
		const candidates = activePujaris.filter((pj) => {
			const entry = (pj.availableDates || []).find((d: { date: string }) => d.date === dateStr);
			if (!entry || !Array.isArray(entry.slots)) return false;
			const hasSlot = entry.slots.some(
				(s: { label?: string; startHour: string; endHour: string }) =>
					(s.label || "").trim() === normalizedLabel || `${s.startHour}-${s.endHour}` === slotKey
			);
			if (!hasSlot) return false;

			const directlyBooked = existingBookings.some(
				(b) =>
					b.pujariId &&
					String(b.pujariId) === String(pj._id) &&
					b.pujariStatus !== "declined" &&
					((b.timeSlotLabel || "").trim() === normalizedLabel ||
						(b.timeSlotId || "").trim() === slotKey)
			);
			return !directlyBooked;
		});

		// Count unassigned ("Any Available Pujari") bookings on this date & slot
		const unassignedCount = existingBookings.filter(
			(b) =>
				b.category !== "hall" &&
				!b.pujariId &&
				b.pujariStatus !== "declined" &&
				((b.timeSlotLabel || "").trim() === normalizedLabel ||
					(b.timeSlotId || "").trim() === slotKey)
		).length;

		if (candidates.length - unassignedCount <= 0) {
			return [];
		}

		if (locationType === "home_visit" && category !== "hall") {
			const homeVisitCandidates = candidates.filter((c) => Boolean(c.supportsHomeVisit));
			const unassignedHomeVisitCount = existingBookings.filter(
				(b) =>
					b.category !== "hall" &&
					b.locationType === "home_visit" &&
					!b.pujariId &&
					b.pujariStatus !== "declined" &&
					((b.timeSlotLabel || "").trim() === normalizedLabel ||
						(b.timeSlotId || "").trim() === slotKey)
			).length;
			if (homeVisitCandidates.length - unassignedHomeVisitCount <= 0) {
				return [];
			}
		}

		// Filter to targetPujaris if user picked a specific Pujari (and home-visit-enabled Pujaris when home_visit)
		return candidates.filter((c) => targetPujaris.some((t) => String(t._id) === String(c._id)));
	};

	// Build upcoming available dates (only dates that have at least one truly free slot)
	const todayStr = new Date().toISOString().split("T")[0];
	const upcomingDateSet = new Set<string>();
	for (const p of targetPujaris) {
		for (const entry of p.availableDates || []) {
			if (entry.date >= todayStr && Array.isArray(entry.slots) && entry.slots.length > 0) {
				upcomingDateSet.add(entry.date);
			}
		}
	}
	const upcomingDates = Array.from(upcomingDateSet).sort().slice(0, 10);

	// Merge slots across target Pujaris for the selected date, excluding already booked slots
	const slotMap = new Map<
		string,
		{ id: string; label: string; startHour: string; endHour: string; availablePujaris: string[] }
	>();

	for (const pj of targetPujaris) {
		const dateEntry = (pj.availableDates || []).find((d: { date: string }) => d.date === date);
		if (!dateEntry || !Array.isArray(dateEntry.slots)) continue;

		for (const s of dateEntry.slots) {
			const label = (s.label || `${s.startHour} – ${s.endHour}`).trim();
			const key = `${s.startHour}-${s.endHour}`;

			// For combined bookings, also ensure the temple hall isn't already booked in this slot
			if (
				category === "combined" &&
				(bookedHallLabels.has(label) || bookedHallSlotKeys.has(key) || (s.id && bookedHallSlotKeys.has(s.id)))
			) {
				continue;
			}

			if (slotMap.has(key)) continue;

			const freePujaris = getFreePujarisForSlot(date, label, key);
			if (freePujaris.length === 0) continue;

			slotMap.set(key, {
				id: s.id || key,
				label,
				startHour: s.startHour,
				endHour: s.endHour,
				availablePujaris: freePujaris.map((fp) => fp.name),
			});
		}
	}

	const slots = Array.from(slotMap.values()).sort((a, b) => a.startHour.localeCompare(b.startHour));

	return {
		date,
		source: "pujari_schedule" as const,
		slots,
		upcomingDates,
	};
}
