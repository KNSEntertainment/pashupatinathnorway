import crypto from "crypto";
import Stripe from "stripe";
import connectDB from "@/lib/mongodb";
import Booking from "@/models/Booking.Model";
import Pujari from "@/models/Pujari.Model";
import { decryptPin, encryptPin } from "@/lib/encryption";
import { sendDemoBookingAdminEmail, sendDemoBookingUserEmail, sendEmail } from "@/lib/email";
import {
	buildLanguagePreferenceFooterHtml,
	resolveRecipientLanguage,
} from "@/lib/communicationLanguage";
import { escapeHtml } from "@/lib/emailTemplates/renderer";
import { sendSMS } from "@/lib/sms";
import { syncBookingIncome } from "@/lib/bookingIncomeSync";

export interface DemoConfirmedBooking {
	sessionId: string;
	bookingRef: string;
	category: string;
	serviceTitle: string;
	hallTitle: string;
	locationType: string;
	pujariName: string;
	date: string;
	timeSlot: string;
	customerName: string;
	customerEmail: string;
	customerPhone: string;
	homeAddress: string;
	gotraOrNotes: string;
	includeSamagriKit: boolean;
	isTempleMember: boolean;
	requiresKeyboxPin: boolean;
	totalNOK: number;
	paymentStatus: string;
	paymentIntentId: string;
	pinCode: string;
	userEmailSent: boolean;
	adminEmailSent: boolean;
	smsPinSent: boolean;
	emailWarning?: string;
}

/**
 * Generates a cryptographically random 6-digit PIN code,
 * avoiding weak sequential or all-identical patterns.
 */
export function generateSixDigitKeyboxPin(): string {
	const weakPins = new Set([
		"000000", "111111", "222222", "333333", "444444",
		"555555", "666666", "777777", "888888", "999999",
		"123456", "654321", "012345", "543210",
	]);

	for (let attempt = 0; attempt < 20; attempt++) {
		const pin = crypto.randomInt(100000, 1000000).toString();
		if (!weakPins.has(pin)) {
			return pin;
		}
	}

	return crypto.randomInt(100000, 1000000).toString();
}

function getStripeClient(): Stripe {
	if (!process.env.STRIPE_SECRET_KEY) {
		throw new Error("STRIPE_SECRET_KEY is not configured");
	}
	return new Stripe(process.env.STRIPE_SECRET_KEY, {
		apiVersion: "2026-02-25.clover",
	});
}

export async function confirmDemoBookingSession(sessionId: string): Promise<DemoConfirmedBooking> {
	const stripe = getStripeClient();
	const session = await stripe.checkout.sessions.retrieve(sessionId, {
		expand: ["payment_intent"],
	});

	if (!session || session.metadata?.demoBooking !== "true") {
		throw new Error("Invalid booking session");
	}

	if (session.payment_status !== "paid") {
		throw new Error(`Payment not completed yet (status: ${session.payment_status})`);
	}

	await connectDB();

	const meta = session.metadata || {};
	const paymentIntentObj =
		typeof session.payment_intent === "object" && session.payment_intent !== null
			? (session.payment_intent as Stripe.PaymentIntent)
			: null;
	const paymentIntentId =
		paymentIntentObj?.id ||
		(typeof session.payment_intent === "string" ? session.payment_intent : "");

	let bookingDoc =
		(meta.bookingId ? await Booking.findById(meta.bookingId) : null) ||
		(await Booking.findOne({ stripeSessionId: session.id }));

	const alreadyProcessedInDb = Boolean(bookingDoc?.userEmailSentAt && bookingDoc?.pinCodeEncrypted);
	const alreadyProcessedInStripe = paymentIntentObj?.metadata?.demoEmailsSent === "true";
	const alreadyProcessed = alreadyProcessedInDb || alreadyProcessedInStripe;

	let pinCode = "";
	if (bookingDoc?.pinCodeEncrypted) {
		pinCode = decryptPin(bookingDoc.pinCodeEncrypted);
	}
	if (!pinCode && paymentIntentObj?.metadata?.demoPinCode) {
		pinCode = paymentIntentObj.metadata.demoPinCode;
	}
	if (!pinCode) {
		pinCode = generateSixDigitKeyboxPin();
	}

	const totalNOK = session.amount_total
		? Math.round(session.amount_total / 100)
		: Number(bookingDoc?.totalNOK || meta.totalNOK || 0);
	const bookingRef = bookingDoc?.bookingRef || meta.bookingRef || `PN-${session.id.slice(-8).toUpperCase()}`;

	if (!bookingDoc) {
		bookingDoc = await Booking.create({
			bookingRef,
			isDemo: meta.isDemo !== "false",
			category: meta.category === "hall" || meta.category === "combined" ? meta.category : "pujari",
			serviceTitle: meta.serviceTitle || "Pujari Booking",
			hallTitle: meta.hallTitle || "",
			locationType: meta.locationType === "home_visit" ? "home_visit" : "temple",
			pujariName: meta.pujariName || "Any Available Pujari",
			date: meta.date || new Date().toISOString().split("T")[0],
			timeSlotLabel: meta.timeSlot || "Confirmed Slot",
			customerName: meta.customerName || "Devotee",
			customerEmail: meta.customerEmail || session.customer_details?.email || "",
			customerPhone: meta.customerPhone || "",
			homeAddress: meta.homeAddress || "",
			gotraOrNotes: meta.gotraOrNotes || "",
			includeSamagriKit: meta.includeSamagriKit === "true",
			isTempleMember: meta.isTempleMember === "true",
			totalNOK,
			paymentMethod: "stripe",
			paymentStatus: "paid",
			stripeSessionId: session.id,
			paymentIntentId,
			pujariStatus: meta.category === "hall" ? "not_required" : "pending",
			status: "confirmed",
		});
	}

	const bookingSummary = {
		bookingRef,
		category: bookingDoc?.category || meta.category || "pujari",
		serviceTitle: bookingDoc?.serviceTitle || meta.serviceTitle || "Pujari Booking",
		hallTitle: bookingDoc?.hallTitle || meta.hallTitle || "",
		locationType: bookingDoc?.locationType || meta.locationType || "temple",
		pujariName: bookingDoc?.pujariName || meta.pujariName || "Any Available Pujari",
		date: bookingDoc?.date || meta.date || "",
		timeSlot: bookingDoc?.timeSlotLabel || meta.timeSlot || "",
		customerName: bookingDoc?.customerName || meta.customerName || "Devotee",
		customerEmail: bookingDoc?.customerEmail || meta.customerEmail || session.customer_details?.email || "",
		customerPhone: bookingDoc?.customerPhone || meta.customerPhone || "",
		homeAddress: bookingDoc?.homeAddress || meta.homeAddress || "",
		gotraOrNotes: bookingDoc?.gotraOrNotes || meta.gotraOrNotes || "",
		includeSamagriKit: bookingDoc ? Boolean(bookingDoc.includeSamagriKit) : meta.includeSamagriKit === "true",
		isTempleMember: bookingDoc ? Boolean(bookingDoc.isTempleMember) : meta.isTempleMember === "true",
		requiresKeyboxPin:
			bookingDoc && typeof bookingDoc.requiresKeyboxPin === "boolean"
				? bookingDoc.requiresKeyboxPin
				: meta.requiresKeyboxPin === "true" ||
				  meta.category === "hall" ||
				  meta.category === "combined",
		totalNOK,
		paymentStatus: session.payment_status,
		paymentIntentId,
		pinCode,
	};

	let userEmailSent = alreadyProcessed;
	let adminEmailSent = alreadyProcessed;
	let smsPinSent = Boolean(bookingDoc?.smsPinSentAt || paymentIntentObj?.metadata?.demoSmsPinSent === "true");
	const warnings: string[] = [];

	if (bookingDoc) {
		bookingDoc.paymentStatus = "paid";
		if (bookingDoc.status === "pending_payment") {
			bookingDoc.status = "confirmed";
		}
		bookingDoc.paymentIntentId = paymentIntentId;
		if (!bookingDoc.pinCodeEncrypted) {
			bookingDoc.pinCodeEncrypted = encryptPin(pinCode);
			bookingDoc.pinLastTwo = pinCode.slice(-2);
		}
	}

	if (!alreadyProcessed) {
		if (bookingSummary.customerEmail) {
			try {
				await sendDemoBookingUserEmail({
					...bookingSummary,
					stripeSessionId: session.id,
				});
				userEmailSent = true;
				if (bookingDoc) bookingDoc.userEmailSentAt = new Date();
			} catch (err) {
				console.error("[Booking] Failed sending user email:", err);
				warnings.push("Could not send user confirmation email");
			}
		} else {
			warnings.push("No customer email provided");
		}

		try {
			await sendDemoBookingAdminEmail({
				...bookingSummary,
				stripeSessionId: session.id,
			});
			adminEmailSent = true;
			if (bookingDoc) bookingDoc.adminEmailSentAt = new Date();
		} catch (err) {
			console.error("[Booking] Failed sending admin notification email:", err);
			warnings.push("Could not send admin notification email");
		}

		// Notify assigned Pujari (or all active Pujaris if "Any Available")
		if (bookingSummary.category !== "hall") {
			try {
				const pujariTargets = bookingDoc?.pujariId
					? await Pujari.find({ _id: bookingDoc.pujariId, isActive: true }).lean()
					: await Pujari.find({ isActive: true }).lean();

				for (const pj of pujariTargets) {
					if (!pj.email) continue;
					const pjLanguage = await resolveRecipientLanguage({ email: pj.email });
					const isNepali = pjLanguage === "ne";
					const langFooter = buildLanguagePreferenceFooterHtml(pj.email, pjLanguage);
					await sendEmail({
						to: pj.email,
						subject: isNepali
							? `नयाँ पूजा बुकिङ अनुरोध: ${bookingRef} (${bookingSummary.date})`
							: `New Puja Booking Request: ${bookingRef} (${bookingSummary.date})`,
						text: isNepali
							? `नमस्ते ${pj.name},\n\n${bookingSummary.date} (${bookingSummary.timeSlot}) मा ${bookingSummary.serviceTitle} को लागि नयाँ बुकिङ अनुरोध (${bookingRef}) तपाईंको सदस्य ड्यासबोर्ड -> Booking Requests मा उपलब्ध छ।\n\nभक्त: ${bookingSummary.customerName}`
							: `Namaste ${pj.name},\n\nA new booking request (${bookingRef}) for ${bookingSummary.serviceTitle} on ${bookingSummary.date} (${bookingSummary.timeSlot}) is waiting in your Member Dashboard -> Booking Requests.\n\nDevotee: ${bookingSummary.customerName}`,
						html: isNepali
							? `<p>नमस्ते <strong>${escapeHtml(pj.name)}</strong>,</p><p><strong>${escapeHtml(bookingSummary.date)} (${escapeHtml(bookingSummary.timeSlot)})</strong> मा <strong>${escapeHtml(bookingSummary.serviceTitle)}</strong> को लागि नयाँ बुकिङ अनुरोध (<strong>${escapeHtml(bookingRef)}</strong>) तपाईंको सदस्य ड्यासबोर्डको <strong>Booking Requests</strong> मा उपलब्ध छ।</p><p>कृपया लगइन गरी कारण/टिप्पणी सहित स्वीकार वा अस्वीकार गर्नुहोस्।</p>${langFooter}`
							: `<p>Namaste <strong>${escapeHtml(pj.name)}</strong>,</p><p>A new booking request (<strong>${escapeHtml(bookingRef)}</strong>) for <strong>${escapeHtml(bookingSummary.serviceTitle)}</strong> on <strong>${escapeHtml(bookingSummary.date)} (${escapeHtml(bookingSummary.timeSlot)})</strong> is ready in your Member Dashboard under <strong>Booking Requests</strong>.</p><p>Please log in to Accept or Decline with reason/remarks.</p>${langFooter}`,
					});
				}
			} catch (pjErr) {
				console.error("[Booking] Failed notifying Pujari:", pjErr);
			}
		}

		// Send 6-digit gate keybox PIN via SMS when temple/hall requires a key
		if (bookingSummary.requiresKeyboxPin && bookingSummary.customerPhone && !smsPinSent) {
			if (
				process.env.TWILIO_ACCOUNT_SID &&
				process.env.TWILIO_AUTH_TOKEN &&
				process.env.TWILIO_PHONE_NUMBER
			) {
				try {
					await sendSMS({
						to: bookingSummary.customerPhone,
						body: `Pashupatinath Norway Temple: Booking ${bookingRef} confirmed for ${bookingSummary.date} (${bookingSummary.timeSlot}). Your 6-digit gate keybox PIN is: ${pinCode}`,
					});
					smsPinSent = true;
					if (bookingDoc) bookingDoc.smsPinSentAt = new Date();
				} catch (smsErr) {
					console.error("[Booking] Failed sending SMS PIN:", smsErr);
					warnings.push("Could not send SMS PIN (check Twilio configuration/verification)");
				}
			} else {
				warnings.push("Twilio SMS is not configured; 6-digit PIN sent via email only");
			}
		}

		if (paymentIntentId && (userEmailSent || adminEmailSent || smsPinSent)) {
			try {
				await stripe.paymentIntents.update(paymentIntentId, {
					metadata: {
						...(paymentIntentObj?.metadata || {}),
						demoBooking: "true",
						bookingRef,
						demoPinCode: pinCode,
						demoEmailsSent: "true",
						demoSmsPinSent: String(smsPinSent),
					},
				});
			} catch (err) {
				console.warn("[Booking] Failed updating PaymentIntent metadata:", err);
			}
		}
	}

	if (bookingDoc) {
		await bookingDoc.save();
		try {
			await syncBookingIncome(bookingDoc);
		} catch (incomeErr) {
			console.error("[Booking] Failed syncing booking to Income ledger:", incomeErr);
			warnings.push("Booking confirmed, but automatic Income sync encountered an error");
		}
	}

	return {
		sessionId: session.id,
		...bookingSummary,
		userEmailSent,
		adminEmailSent,
		smsPinSent,
		emailWarning: warnings.length > 0 ? warnings.join("; ") : undefined,
	};
}
