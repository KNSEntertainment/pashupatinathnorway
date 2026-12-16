import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";
import Cause from "@/models/Cause.Model";
import { sendDonationSuccessEmails } from "@/lib/email";
import { getAccessToken, getVippsPaymentStatus, captureVippsPayment } from "@/lib/vipps";

interface VippsIdentifierParams {
	reference?: string | null;
	orderId?: string | null;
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
 * Atomically transitions a Vipps donation to "completed" (at most once)
 * so concurrent calls from payment-status, confirm-payment, and webhook
 * never double-increment Cause totals or send duplicate emails.
 */
export async function completeVippsDonation({ reference, orderId }: VippsIdentifierParams) {
	const identifierFilter = buildIdentifierFilter({ reference, orderId });
	if (!identifierFilter) {
		return { status: "not_found" as const, donation: null };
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

		return { status: "completed" as const, donation: updatedDonation };
	}

	const existingCompleted = await Donation.findOne({
		...identifierFilter,
		paymentStatus: "completed",
	});

	if (existingCompleted) {
		return { status: "already_completed" as const, donation: existingCompleted };
	}

	return { status: "not_found" as const, donation: null };
}

/**
 * Marks a still-pending Vipps donation as "failed" when Vipps reports
 * ABORTED, EXPIRED, or TERMINATED. Never overwrites a completed donation.
 */
export async function failVippsDonation({ reference, orderId }: VippsIdentifierParams) {
	const identifierFilter = buildIdentifierFilter({ reference, orderId });
	if (!identifierFilter) return null;

	await connectDB();

	return Donation.findOneAndUpdate(
		{
			...identifierFilter,
			paymentStatus: "pending",
		},
		{ $set: { paymentStatus: "failed" } },
		{ new: true },
	);
}

/**
 * Authoritatively checks Vipps payment state, captures if AUTHORIZED,
 * and updates the corresponding Donation record in MongoDB.
 */
export async function syncVippsPaymentStatus(reference: string) {
	const accessToken = await getAccessToken();
	const status = await getVippsPaymentStatus(accessToken, reference);

	let donationStatus: string | undefined;

	if (status.state === "AUTHORIZED") {
		try {
			await captureVippsPayment(accessToken, reference, status.amount.value);
			console.log(`[Vipps] Captured payment ${reference} (${status.amount.value} øre)`);
		} catch (captureErr) {
			console.warn("[Vipps] Capture warning (may already be captured):", captureErr);
		}

		const completion = await completeVippsDonation({ reference });
		donationStatus = completion.status;
	} else if (["ABORTED", "EXPIRED", "TERMINATED"].includes(status.state)) {
		await failVippsDonation({ reference });
		donationStatus = "failed";
	}

	return {
		reference: status.reference,
		state: status.state,
		amount: status.amount,
		donationStatus,
	};
}
