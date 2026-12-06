import mongoose from "mongoose";

const LocalizedStringSchema = {
	en: { type: String, default: "" },
	no: { type: String, default: "" },
	ne: { type: String, default: "" },
};

const TimeSlotSchema = new mongoose.Schema(
	{
		id: { type: String, required: true },
		label: { type: String, required: true },
		startHour: { type: String, required: true },
		endHour: { type: String, required: true },
	},
	{ _id: false }
);

const BookingConfigSchema = new mongoose.Schema(
	{
		singletonKey: { type: String, default: "default", unique: true },
		isDemoMode: { type: Boolean, default: true },
		homeVisitTravelFeeNOK: { type: Number, default: 400, min: 0 },
		samagriKitPriceNOK: { type: Number, default: 350, min: 0 },
		memberDiscountPercent: { type: Number, default: 20, min: 0, max: 100 },
		defaultTimeSlots: {
			type: [TimeSlotSchema],
			default: [
				{ id: "morning", label: "08:30 – 10:30", startHour: "08:30", endHour: "10:30" },
				{ id: "midday", label: "11:30 – 13:30", startHour: "11:30", endHour: "13:30" },
				{ id: "afternoon", label: "14:30 – 16:30", startHour: "14:30", endHour: "16:30" },
				{ id: "evening", label: "17:30 – 19:30", startHour: "17:30", endHour: "19:30" },
			],
		},
		badgeText: {
			type: LocalizedStringSchema,
			default: () => ({
				en: "Demo Booking Form • UI & Stripe Preview",
				no: "Demo Bestillingsskjema • Forhåndsvisning",
				ne: "डेमो बुकिङ फारम • पूर्वावलोकन",
			}),
		},
		sectionTitle: {
			type: LocalizedStringSchema,
			default: () => ({
				en: "Book a Pujari or Hire Temple Hall",
				no: "Bestill Pujari eller lei tempelsal",
				ne: "पुजारी वा मन्दिर हल बुक गर्नुहोस्",
			}),
		},
		sectionSubtitle: {
			type: LocalizedStringSchema,
			default: () => ({
				en: "Select your ritual, date, and preferred time slot. Complete Stripe payment to receive your unique 6-digit gate keybox PIN by email.",
				no: "Velg ritual, dato og ønsket tidspunkt. Fullfør betaling med Stripe for å motta din unike 6-sifrede nøkkelboks-PIN på e-post.",
				ne: "पूजा, मिति र समय छान्नुहोस्। Stripe भुक्तानी पूरा गरेपछि तपाईंको इमेलमा ६-अङ्कको गेट कीबक्स PIN पठाइनेछ।",
			}),
		},
		keyboxNotice: {
			type: LocalizedStringSchema,
			default: () => ({
				en: "After Stripe payment succeeds, a random 6-digit gate keybox PIN is generated and emailed to you, and both the temple admin and Pujari are notified.",
				no: "Etter vellykket Stripe-betaling genereres en unik 6-sifret PIN-kode for nøkkelboksen ved tempelporten og sendes på e-post til deg, mens administrator og pujari varsles.",
				ne: "Stripe भुक्तानी सफल भएपछि ६-अङ्कको गेट कीबक्स PIN कोड इमेलमार्फत पठाइनेछ र मन्दिर प्रशासन तथा पुजारीलाई सूचना दिइनेछ।",
			}),
		},
	},
	{ timestamps: true }
);

export default mongoose.models.BookingConfig || mongoose.model("BookingConfig", BookingConfigSchema);
