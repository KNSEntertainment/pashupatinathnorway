import { NextResponse } from "next/server";
import { headers } from "next/headers";
import Stripe from "stripe";
import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";
import Cause from "@/models/Cause.Model";
import { sendDonationSuccessEmails } from "@/lib/email";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
	apiVersion: "2026-02-25.clover",
});

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

async function finalizeStripeDonation(
	filter: Record<string, unknown>,
	update: Record<string, unknown>,
) {
	const updatedDonation = await Donation.findOneAndUpdate(
		{
			...filter,
			paymentStatus: { $ne: "completed" },
		},
		{
			$set: {
				...update,
				paymentStatus: "completed",
			},
		},
		{ new: true },
	);

	if (!updatedDonation) {
		return null;
	}

	if (updatedDonation.causeId && updatedDonation.donationType === "cause_specific") {
		await Cause.findByIdAndUpdate(updatedDonation.causeId, {
			$inc: {
				currentAmount: updatedDonation.amount,
				donationCount: 1,
			},
		});
		console.log("Cause updated with new donation amount");
	}

	await sendDonationSuccessEmails({
		donorName: updatedDonation.donorName || "Valued Supporter",
		donorEmail: updatedDonation.donorEmail,
		donorPhone: updatedDonation.donorPhone,
		address: updatedDonation.address,
		amount: updatedDonation.amount,
		currency: updatedDonation.currency || "NOK",
		transactionId: updatedDonation.stripePaymentIntentId || updatedDonation.stripeSessionId || String(updatedDonation._id),
		paymentMethod: "Stripe",
		date: updatedDonation.createdAt ? new Date(updatedDonation.createdAt).toISOString() : new Date().toISOString(),
		message: updatedDonation.message || undefined,
		membershipId: updatedDonation.membershipId || undefined,
		taxId: updatedDonation.taxId || undefined,
		isAnonymous: updatedDonation.isAnonymous,
		donationType: updatedDonation.donationType,
		donationPurpose: updatedDonation.donationPurpose,
	});

	return updatedDonation;
}

export async function POST(request: Request) {
	try {
		console.log("Webhook received!");
		const body = await request.text();
		const headersList = await headers();
		const signature = headersList.get("stripe-signature");

		console.log("Webhook signature:", signature ? "present" : "missing");
		console.log("Webhook body length:", body.length);

		if (!signature) {
			return NextResponse.json({ error: "No signature" }, { status: 400 });
		}

		let event: Stripe.Event;

		try {
			event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
		} catch (err) {
			console.error("Webhook signature verification failed:", err);
			return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
		}

		await connectDB();

		console.log("Processing event type:", event.type);
		switch (event.type) {
			case "checkout.session.completed": {
				const session = event.data.object as Stripe.Checkout.Session;
				console.log("Checkout session completed:", session.id);
				console.log("Payment intent:", session.payment_intent);

				const updatedDonation = await finalizeStripeDonation(
					{ stripeSessionId: session.id },
					{ stripePaymentIntentId: session.payment_intent as string },
				);

				console.log("Donation updated:", updatedDonation?._id);
				break;
			}

			case "charge.updated":
			case "charge.succeeded": {
				const charge = event.data.object as Stripe.Charge;
				console.log("Charge completed:", charge.id);
				console.log("Payment intent:", charge.payment_intent);

				if (charge.payment_intent) {
					const updatedDonation = await finalizeStripeDonation(
						{ stripePaymentIntentId: charge.payment_intent as string },
						{},
					);
					console.log("Donation updated via charge:", updatedDonation?._id);
				}
				break;
			}

			case "checkout.session.expired": {
				const expiredSession = event.data.object as Stripe.Checkout.Session;
				await Donation.findOneAndUpdate(
					{ stripeSessionId: expiredSession.id, paymentStatus: "pending" },
					{ paymentStatus: "failed" },
				);
				console.log("Payment session expired:", expiredSession.id);
				break;
			}

			case "payment_intent.payment_failed": {
				const failedPayment = event.data.object as Stripe.PaymentIntent;
				await Donation.findOneAndUpdate(
					{ stripePaymentIntentId: failedPayment.id, paymentStatus: "pending" },
					{ paymentStatus: "failed" },
				);
				console.log("Payment failed:", failedPayment.id);
				break;
			}

			default:
				console.log(`Unhandled event type: ${event.type}`);
		}

		return NextResponse.json({ received: true }, { status: 200 });
	} catch (error) {
		console.error("Webhook error:", error);
		return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
	}
}
