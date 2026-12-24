import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";
import Cause from "@/models/Cause.Model";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import Income from "@/models/Income.Model";
import { sendDonationSuccessEmails, sendEventRegistrationConfirmationEmail } from "@/lib/email";
import { getAccessToken, getVippsPaymentStatus, captureVippsPayment } from "@/lib/vipps";
import { buildOnlineJoinPath } from "@/lib/eventPass";
import { detectOnlinePlatform, normalizeEventMode, normalizeMeetingLink } from "@/lib/eventFormat";
import { resolveRecipientLanguage } from "@/lib/communicationLanguage";

interface VippsIdentifierParams {
	reference?: string | null;
	orderId?: string | null;
}

export interface CompletedEventRegistrationSummary {
	id: string;
	registrationId?: string;
	eventId: string;
	eventName?: string;
	eventDate?: string;
	eventTime?: string;
	eventVenue?: string;
	eventMode?: string;
	onlinePlatform?: string;
	name: string;
	email: string;
	attendeeCount: number;
	paymentAmount: number;
	donationAmount: number;
	paymentStatus: string;
	registrationStatus: string;
	hasOnlineLink?: boolean;
	onlineJoinUrl?: string;
	emailSent?: boolean;
}

function buildIdentifierFilter({ reference, orderId }: VippsIdentifierParams) {
	const identifiers = Array.from(new Set([reference, orderId].filter((v): v is string => typeof v === "string" && v.trim().length > 0)));
	if (identifiers.length === 0) return null;

	return {
		$or: [
			{ stripePaymentIntentId: { $in: identifiers } },
			{ stripeSessionId: { $in: identifiers } },
		],
	};
}

function getIdentifiers({ reference, orderId }: VippsIdentifierParams): string[] {
	return Array.from(new Set([reference, orderId].filter((v): v is string => typeof v === "string" && v.trim().length > 0)));
}

async function buildEventJoinContext(eventDoc: {
	_id: { toString(): string };
	eventMode?: string;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
}, registration: {
	email?: string;
	registrationId?: string;
	checkInToken?: string;
}) {
	const eventMode = normalizeEventMode(eventDoc.eventMode);
	const hasRawOnlineLink = eventMode !== "physical" && Boolean(normalizeMeetingLink(eventDoc.onlineMeetingLink));
	const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://nepalihindu.no").replace(/\/$/, "");
	const recipientLang = await resolveRecipientLanguage({ email: registration.email });
	const trackedJoinUrl =
		hasRawOnlineLink && registration.registrationId && registration.checkInToken
			? `${baseUrl}${buildOnlineJoinPath(recipientLang, eventDoc._id.toString(), {
					registrationId: registration.registrationId,
					token: registration.checkInToken,
				})}`
			: undefined;
	const resolvedPlatform =
		eventMode !== "physical"
			? (eventDoc.onlinePlatform || "").trim() || detectOnlinePlatform(eventDoc.onlineMeetingLink) || undefined
			: undefined;

	return {
		eventMode,
		hasRawOnlineLink,
		trackedJoinUrl,
		resolvedPlatform,
	};
}

async function upsertEventVippsIncome(params: {
	eventId: unknown;
	title: string;
	amount: number;
	sourceType: "Donations From Norway" | "Other Income";
	source: "donations" | "events";
	description: string;
	referenceId: string;
	reference: string;
}) {
	if (!params.amount || params.amount <= 0) return;
	await Income.findOneAndUpdate(
		{
			eventId: params.eventId,
			source: params.source,
			referenceId: params.referenceId,
		},
		{
			$setOnInsert: {
				eventId: params.eventId,
				title: params.title,
				amount: params.amount,
				sourceType: params.sourceType,
				paymentMethod: "vipps",
				source: params.source,
				description: params.description,
				referenceId: params.referenceId,
				reference: params.reference,
				date: new Date(),
			},
		},
		{ upsert: true, new: true },
	);
}

export function buildEventRegistrationSummary(
	registration: {
		_id: { toString(): string };
		registrationId?: string;
		eventId: { toString(): string };
		name: string;
		email: string;
		attendeeCount?: number;
		paymentAmount?: number;
		donationAmount?: number;
		paymentStatus: string;
		registrationStatus: string;
	},
	eventDoc: {
		eventname?: string | null;
		eventdate?: string | null;
		eventtime?: string | null;
		eventvenue?: string | null;
	} | null,
	joinContext?: {
		eventMode?: string;
		hasRawOnlineLink?: boolean;
		trackedJoinUrl?: string;
		resolvedPlatform?: string;
	},
	emailSent?: boolean,
): CompletedEventRegistrationSummary {
	return {
		id: registration._id.toString(),
		registrationId: registration.registrationId,
		eventId: registration.eventId.toString(),
		eventName: eventDoc?.eventname ?? undefined,
		eventDate: eventDoc?.eventdate ?? undefined,
		eventTime: eventDoc?.eventtime ?? undefined,
		eventVenue: eventDoc?.eventvenue ?? undefined,
		eventMode: joinContext?.eventMode,
		onlinePlatform: joinContext?.resolvedPlatform,
		name: registration.name,
		email: registration.email,
		attendeeCount: registration.attendeeCount || 1,
		paymentAmount: registration.paymentAmount || 0,
		donationAmount: registration.donationAmount || 0,
		paymentStatus: registration.paymentStatus,
		registrationStatus: registration.registrationStatus,
		hasOnlineLink: Boolean(joinContext?.hasRawOnlineLink),
		onlineJoinUrl: joinContext?.trackedJoinUrl,
		emailSent,
	};
}

/**
 * Atomically completes a Vipps-backed EventRegistration (idempotent), records
 * Income ledger entries using valid enum sourceTypes, and emails the QR/link pass.
 */
export async function completeVippsEventRegistration({
	reference,
	orderId,
	donation,
}: VippsIdentifierParams & {
	donation?: {
		_id: { toString(): string };
		eventId?: unknown;
		linkedRegistrationId?: unknown;
		amount?: number;
		donorName?: string;
	} | null;
}): Promise<{
	status: "completed" | "already_completed" | "not_found";
	summary: CompletedEventRegistrationSummary | null;
}> {
	const identifiers = getIdentifiers({ reference, orderId });
	const orFilters: Record<string, unknown>[] = [];
	if (donation?.linkedRegistrationId) {
		orFilters.push({ _id: donation.linkedRegistrationId });
	}
	if (identifiers.length > 0) {
		orFilters.push({ paymentReference: { $in: identifiers } });
	}
	if (orFilters.length === 0) {
		return { status: "not_found", summary: null };
	}

	await connectDB();

	const txRef = identifiers[0] || "vipps";

	const updatedReg = await EventRegistration.findOneAndUpdate(
		{
			$or: orFilters,
			paymentStatus: { $ne: "completed" },
		},
		{
			$set: {
				paymentStatus: "completed",
				registrationStatus: "registered",
			},
		},
		{ new: true },
	);

	if (updatedReg) {
		const eventDoc = await Event.findById(updatedReg.eventId);
		const eventName = eventDoc?.eventname || "Event";

		// Record Donation income only once payment is completed (using valid Income.sourceType enum)
		if (donation && (donation.amount || 0) > 0) {
			try {
				await upsertEventVippsIncome({
					eventId: donation.eventId || updatedReg.eventId,
					title: `Event Donation - ${eventName}`,
					amount: donation.amount || 0,
					sourceType: "Donations From Norway",
					source: "donations",
					description: `Donation from ${donation.donorName || updatedReg.name} for event registration`,
					referenceId: donation._id.toString(),
					reference: txRef,
				});
			} catch (incomeErr) {
				console.error("[Vipps] Failed to record event donation income:", incomeErr);
			}
		}

		// Record Registration Fee income only once payment is completed (using valid Income.sourceType enum)
		if ((updatedReg.paymentAmount || 0) > 0) {
			try {
				await upsertEventVippsIncome({
					eventId: updatedReg.eventId,
					title: `Event Registration - ${eventName}`,
					amount: updatedReg.paymentAmount,
					sourceType: "Other Income",
					source: "events",
					description: `Registration fee from ${updatedReg.name} (${updatedReg.registrationType})`,
					referenceId: updatedReg._id.toString(),
					reference: txRef,
				});
			} catch (incomeErr) {
				console.error("[Vipps] Failed to record event registration income:", incomeErr);
			}
		}

		const joinContext = eventDoc ? await buildEventJoinContext(eventDoc, updatedReg) : undefined;
		let emailSent = false;
		if (eventDoc && updatedReg.email && updatedReg.registrationId && updatedReg.checkInToken) {
			try {
				emailSent = await sendEventRegistrationConfirmationEmail({
					name: updatedReg.name,
					email: updatedReg.email,
					registrationId: updatedReg.registrationId,
					checkInToken: updatedReg.checkInToken,
					eventId: eventDoc._id.toString(),
					eventName: eventDoc.eventname,
					eventDescription: eventDoc.eventdescription ?? undefined,
					eventDate: eventDoc.eventdate ?? undefined,
					eventTime: eventDoc.eventtime ?? undefined,
					eventVenue: eventDoc.eventvenue ?? undefined,
					eventMode: joinContext?.eventMode,
					onlineMeetingLink: joinContext?.trackedJoinUrl,
					onlinePlatform: joinContext?.resolvedPlatform,
					registrationType: updatedReg.registrationType === "member" ? "member" : "guest",
					attendeeCount: updatedReg.attendeeCount || 1,
					selectedFamilyMembers: updatedReg.selectedFamilyMembers || [],
					paymentAmount: updatedReg.paymentAmount || 0,
					donationAmount: updatedReg.donationAmount || 0,
					paymentStatus: "completed",
				});
			} catch (emailErr) {
				console.error("[Vipps] Failed to send event registration confirmation email:", emailErr);
			}
		}

		return {
			status: "completed",
			summary: buildEventRegistrationSummary(updatedReg, eventDoc, joinContext, emailSent),
		};
	}

	const existingCompleted = await EventRegistration.findOne({
		$or: orFilters,
		paymentStatus: "completed",
	});

	if (existingCompleted) {
		const eventDoc = await Event.findById(existingCompleted.eventId);
		const joinContext = eventDoc ? await buildEventJoinContext(eventDoc, existingCompleted) : undefined;
		return {
			status: "already_completed",
			summary: buildEventRegistrationSummary(existingCompleted, eventDoc, joinContext),
		};
	}

	return { status: "not_found", summary: null };
}

export async function sendVippsDonationConfirmationEmail(
	donation: {
		donorName?: string;
		donorEmail?: string;
		donorPhone?: string;
		address?: string;
		amount: number;
		currency?: string;
		message?: string;
		membershipId?: string;
		taxId?: string;
		isAnonymous?: boolean;
		donationType?: string;
		donationPurpose?: string;
		createdAt?: Date | string;
		stripePaymentIntentId?: string;
		stripeSessionId?: string;
	},
	fallbackReference?: string,
) {
	const txRef = donation.stripePaymentIntentId || donation.stripeSessionId || fallbackReference || "vipps";
	await sendDonationSuccessEmails({
		donorName: donation.donorName || "Valued Supporter",
		donorEmail: donation.donorEmail,
		donorPhone: donation.donorPhone,
		address: donation.address,
		amount: donation.amount,
		currency: donation.currency || "NOK",
		transactionId: `vipps-${txRef}`,
		paymentMethod: "Vipps",
		date: donation.createdAt ? new Date(donation.createdAt).toISOString() : new Date().toISOString(),
		message: donation.message || undefined,
		membershipId: donation.membershipId || undefined,
		taxId: donation.taxId || undefined,
		isAnonymous: donation.isAnonymous,
		donationType: donation.donationType,
		donationPurpose: donation.donationPurpose,
	});
}

/**
 * Atomically transitions a Vipps donation (and any linked EventRegistration)
 * to "completed" (at most once) so concurrent calls from payment-status,
 * confirm-payment, and webhook never double-increment Cause totals, duplicate
 * Income records, or send duplicate emails.
 */
export async function completeVippsDonation({ reference, orderId }: VippsIdentifierParams) {
	const identifierFilter = buildIdentifierFilter({ reference, orderId });
	if (!identifierFilter) {
		return { status: "not_found" as const, donation: null, eventRegistration: null as CompletedEventRegistrationSummary | null };
	}

	await connectDB();

	const updatedDonation = await Donation.findOneAndUpdate(
		{
			...identifierFilter,
			paymentStatus: { $ne: "completed" },
		},
		{ $set: { paymentStatus: "completed" } },
		{ new: true },
	);

	if (updatedDonation) {
		if (updatedDonation.causeId && updatedDonation.donationType === "cause_specific") {
			await Cause.findByIdAndUpdate(updatedDonation.causeId, {
				$inc: {
					currentAmount: updatedDonation.amount,
					donationCount: 1,
				},
			});
		}

		await sendVippsDonationConfirmationEmail(updatedDonation, reference || orderId || undefined);

		const regResult = await completeVippsEventRegistration({
			reference,
			orderId,
			donation: updatedDonation,
		});

		return {
			status: "completed" as const,
			donation: updatedDonation,
			eventRegistration: regResult.summary,
		};
	}

	const existingCompleted = await Donation.findOne({
		...identifierFilter,
		paymentStatus: "completed",
	});

	if (existingCompleted) {
		const regResult = await completeVippsEventRegistration({
			reference,
			orderId,
			donation: existingCompleted,
		});

		return {
			status: "already_completed" as const,
			donation: existingCompleted,
			eventRegistration: regResult.summary,
		};
	}

	// Paid event registrations without an optional donation have no Donation record
	const regOnlyResult = await completeVippsEventRegistration({ reference, orderId, donation: null });
	if (regOnlyResult.status === "completed" || regOnlyResult.status === "already_completed") {
		return {
			status: regOnlyResult.status,
			donation: null,
			eventRegistration: regOnlyResult.summary,
		};
	}

	return { status: "not_found" as const, donation: null, eventRegistration: null as CompletedEventRegistrationSummary | null };
}

/**
 * Marks a still-pending Vipps donation (and any linked EventRegistration) as
 * "failed" when Vipps reports ABORTED, EXPIRED, or TERMINATED. Never overwrites
 * a completed donation or registration.
 */
export async function failVippsDonation({ reference, orderId }: VippsIdentifierParams) {
	const identifierFilter = buildIdentifierFilter({ reference, orderId });
	const identifiers = getIdentifiers({ reference, orderId });
	if (!identifierFilter && identifiers.length === 0) return null;

	await connectDB();

	const failedDonation = identifierFilter
		? await Donation.findOneAndUpdate(
				{
					...identifierFilter,
					paymentStatus: "pending",
				},
				{ $set: { paymentStatus: "failed" } },
				{ new: true },
			)
		: null;

	const regFilters: Record<string, unknown>[] = [];
	if (failedDonation?.linkedRegistrationId) {
		regFilters.push({ _id: failedDonation.linkedRegistrationId });
	}
	if (identifiers.length > 0) {
		regFilters.push({ paymentReference: { $in: identifiers } });
	}

	if (regFilters.length > 0) {
		// First check if this was a free event (only optional donation failed)
		const freeFallbackReg = await EventRegistration.findOneAndUpdate(
			{
				$or: regFilters,
				paymentStatus: "pending",
				paymentAmount: { $lte: 0 },
			},
			{
				$set: {
					paymentStatus: "free",
					donationAmount: 0,
					registrationStatus: "registered",
				},
			},
			{ new: true },
		);

		if (freeFallbackReg) {
			const eventDoc = await Event.findById(freeFallbackReg.eventId);
			if (eventDoc && freeFallbackReg.email && freeFallbackReg.registrationId && freeFallbackReg.checkInToken) {
				try {
					const joinContext = await buildEventJoinContext(eventDoc, freeFallbackReg);
					await sendEventRegistrationConfirmationEmail({
						name: freeFallbackReg.name,
						email: freeFallbackReg.email,
						registrationId: freeFallbackReg.registrationId,
						checkInToken: freeFallbackReg.checkInToken,
						eventId: eventDoc._id.toString(),
						eventName: eventDoc.eventname,
						eventDescription: eventDoc.eventdescription ?? undefined,
						eventDate: eventDoc.eventdate ?? undefined,
						eventTime: eventDoc.eventtime ?? undefined,
						eventVenue: eventDoc.eventvenue ?? undefined,
						eventMode: joinContext.eventMode,
						onlineMeetingLink: joinContext.trackedJoinUrl,
						onlinePlatform: joinContext.resolvedPlatform,
						registrationType: freeFallbackReg.registrationType === "member" ? "member" : "guest",
						attendeeCount: freeFallbackReg.attendeeCount || 1,
						selectedFamilyMembers: freeFallbackReg.selectedFamilyMembers || [],
						paymentAmount: 0,
						donationAmount: 0,
						paymentStatus: "free",
					});
				} catch (emailErr) {
					console.error("[Vipps] Failed to send free event fallback email:", emailErr);
				}
			}
		} else {
			// Paid event registration failed/cancelled — release the seat.
			await EventRegistration.findOneAndUpdate(
				{
					$or: regFilters,
					paymentStatus: "pending",
					paymentAmount: { $gt: 0 },
				},
				{
					$set: {
						paymentStatus: "failed",
						registrationStatus: "cancelled",
					},
				},
				{ new: true },
			);
		}
	}

	return failedDonation;
}

/**
 * Authoritatively checks Vipps payment state, captures if AUTHORIZED,
 * and updates the corresponding Donation and/or EventRegistration in MongoDB.
 */
export async function syncVippsPaymentStatus(reference: string) {
	const accessToken = await getAccessToken();
	const status = await getVippsPaymentStatus(accessToken, reference);

	let donationStatus: string | undefined;
	let eventRegistration: CompletedEventRegistrationSummary | null = null;

	if (status.state === "AUTHORIZED") {
		try {
			await captureVippsPayment(accessToken, reference, status.amount.value);
			console.log(`[Vipps] Captured payment ${reference} (${status.amount.value} øre)`);
		} catch (captureErr) {
			console.warn("[Vipps] Capture warning (may already be captured):", captureErr);
		}

		const completion = await completeVippsDonation({ reference });
		donationStatus = completion.status;
		eventRegistration = completion.eventRegistration;
	} else if (["ABORTED", "EXPIRED", "TERMINATED"].includes(status.state)) {
		await failVippsDonation({ reference });
		donationStatus = "failed";

		await connectDB();
		const reg = await EventRegistration.findOne({ paymentReference: reference });
		if (reg) {
			const eventDoc = await Event.findById(reg.eventId);
			eventRegistration = buildEventRegistrationSummary(reg, eventDoc);
		}
	}

	return {
		reference: status.reference,
		state: status.state,
		amount: status.amount,
		donationStatus,
		eventRegistration,
	};
}
