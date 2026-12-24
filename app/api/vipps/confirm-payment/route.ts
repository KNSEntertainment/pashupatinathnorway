import { NextResponse } from "next/server";
import { getAccessToken, getVippsPaymentStatus, captureVippsPayment } from "@/lib/vipps";
import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";
import Cause from "@/models/Cause.Model";
import { encryptPersonalNumber } from "@/lib/encryption";
import generateTaxId from "@/lib/taxIdGenerator";
import { completeVippsDonation, sendVippsDonationConfirmationEmail } from "@/lib/vippsDonation";

export async function POST(request: Request) {
	try {
		const { orderId, reference, donationData } = await request.json();
		const ref = reference || orderId;

		console.log("[VIPPS Confirm] Received request:", { orderId, reference, hasDonationData: !!donationData });

		if (!ref) {
			console.error("[VIPPS Confirm] Missing required reference/orderId");
			return NextResponse.json({ error: "Missing payment reference" }, { status: 400 });
		}

		// Get access token for Vipps API
		const accessToken = await getAccessToken();

		// Get payment status from Vipps
		const paymentStatus = await getVippsPaymentStatus(accessToken, ref);
		console.log("[VIPPS Confirm] Payment status:", { state: paymentStatus.state, reference: ref });

		// Check if payment is authorized
		if (paymentStatus.state !== "AUTHORIZED") {
			console.error("[VIPPS Confirm] Payment not authorized:", { state: paymentStatus.state, reference: ref });
			return NextResponse.json(
				{
					error: "Payment not authorized",
					state: paymentStatus.state,
				},
				{ status: 400 },
			);
		}

		// Capture the payment in Vipps (if not already captured)
		try {
			const amountInOre = paymentStatus.amount?.value || Math.round((donationData?.amount || 0) * 100);
			if (amountInOre > 0) {
				await captureVippsPayment(accessToken, ref, amountInOre);
				console.log(`[VIPPS Confirm] Payment ${ref} captured successfully`);
			}
		} catch (captureError) {
			console.warn(`[VIPPS Confirm] Payment ${ref} may already be captured:`, captureError);
		}

		// Atomically complete existing pending donation and/or event registration
		const completion = await completeVippsDonation({ reference: ref, orderId });
		if (completion.status === "completed" || completion.status === "already_completed") {
			const completedDonation = completion.donation;
			return NextResponse.json({
				success: true,
				alreadyProcessed: completion.status === "already_completed",
				donation: completedDonation
					? {
							id: completedDonation._id,
							amount: completedDonation.amount,
							donorName: completedDonation.donorName,
							paymentStatus: completedDonation.paymentStatus,
							taxId: completedDonation.taxId,
						}
					: undefined,
				eventRegistration: completion.eventRegistration || undefined,
			});
		}

		if (!donationData) {
			console.error("[VIPPS Confirm] No pending donation found and no donationData provided:", ref);
			return NextResponse.json({ error: "Donation record not found" }, { status: 404 });
		}

		await connectDB();

		// Encrypt personal number if provided
		const encryptedPersonalNumber = donationData.personalNumber ? encryptPersonalNumber(donationData.personalNumber) : undefined;

		// Generate tax ID for non-members
		let taxId = undefined;
		if (!donationData.membershipId && donationData.personalNumber) {
			const existingDonationWithTaxId = await Donation.findOne({
				personalNumber: encryptedPersonalNumber,
				taxId: { $exists: true },
			});

			if (existingDonationWithTaxId) {
				taxId = existingDonationWithTaxId.taxId;
			} else {
				taxId = await generateTaxId();
			}
		}

		// Create donation record (fallback if no pending donation was found)
		console.log("[VIPPS Confirm] Creating fallback donation record...");
		const donation = await Donation.create({
			donorName: donationData.isAnonymous ? "Anonymous" : donationData.donorName,
			donorEmail: donationData.isAnonymous ? undefined : donationData.donorEmail,
			donorPhone: donationData.donorPhone,
			personalNumber: encryptedPersonalNumber,
			membershipId: donationData.membershipId || undefined,
			taxId: taxId || undefined,
			address: donationData.address || undefined,
			amount: donationData.amount,
			currency: "NOK",
			message: donationData.message,
			isAnonymous: donationData.isAnonymous,
			paymentStatus: "completed",
			stripeSessionId: ref,
			stripePaymentIntentId: orderId || ref,
			causeId: donationData.causeId || null,
			donationType: donationData.donationType || "general",
		});

		// Update cause amounts if this is a cause-specific donation
		if (donationData.causeId && donationData.donationType === "cause_specific") {
			await Cause.findByIdAndUpdate(donationData.causeId, {
				$inc: {
					currentAmount: donationData.amount,
					donationCount: 1,
				},
			});
		}

		await sendVippsDonationConfirmationEmail(donation, ref);

		console.log("[VIPPS Confirm] Donation confirmation completed successfully");
		return NextResponse.json({
			success: true,
			donation: {
				id: donation._id,
				amount: donation.amount,
				donorName: donation.donorName,
				paymentStatus: donation.paymentStatus,
				taxId: donation.taxId,
			},
		});
	} catch (error) {
		console.error("[VIPPS Confirm] Vipps payment confirmation error:", error);
		return NextResponse.json(
			{
				error: error instanceof Error ? error.message : "Failed to confirm Vipps payment",
			},
			{ status: 500 },
		);
	}
}
