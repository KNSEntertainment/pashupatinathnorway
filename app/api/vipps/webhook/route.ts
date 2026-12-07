import crypto from "crypto";
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Donation from "@/models/Donation.Model";
import { sendDonationThankYouEmail } from "@/lib/email";
import { getAccessToken, getVippsPaymentStatus } from "@/lib/vipps";

function verifyVippsWebhookSignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const candidate = signatureHeader.trim();
  for (const target of [expected, expectedHex]) {
    if (candidate.length === target.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(target))) {
      return true;
    }
  }
  return false;
}

// Vipps webhook for payment status updates
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const webhookSecret = process.env.VIPPS_WEBHOOK_SECRET;

    if (webhookSecret) {
      const signature = request.headers.get("x-vipps-signature") || request.headers.get("authorization");
      if (!verifyVippsWebhookSignature(rawBody, signature, webhookSecret)) {
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
      }
    }

    const body = JSON.parse(rawBody);
    const { eventName, orderId } = body;

    if (!orderId || typeof orderId !== "string") {
      return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
    }

    // Authoritatively verify payment state directly with Vipps API
    const accessToken = await getAccessToken();
    const vippsStatus = await getVippsPaymentStatus(accessToken, orderId);

    if (eventName === 'payment.completed' || eventName === 'payment.captured') {
      if (vippsStatus.state !== "AUTHORIZED") {
        return NextResponse.json({ error: "Payment is not authorized in Vipps" }, { status: 400 });
      }
      await handlePaymentCompleted(orderId);
    } else if (eventName === 'payment.failed' || eventName === 'payment.cancelled') {
      if (!["ABORTED", "EXPIRED", "TERMINATED"].includes(vippsStatus.state)) {
        return NextResponse.json({ error: "Payment failure not confirmed in Vipps" }, { status: 400 });
      }
      await handlePaymentFailed(orderId);
    } else if (eventName === 'payment.authorized') {
      if (vippsStatus.state !== "AUTHORIZED") {
        return NextResponse.json({ error: "Payment authorization not confirmed in Vipps" }, { status: 400 });
      }
      await handlePaymentAuthorized(orderId);
    } else {
      console.log('[VIPPS Webhook] Unhandled event:', eventName);
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error("[VIPPS Webhook] Webhook error:", error);
    return NextResponse.json({
      error: "Webhook processing failed"
    }, { status: 500 });
  }
}

async function handlePaymentCompleted(orderId: string) {
  try {
    await connectDB();
    console.log('[VIPPS Webhook] Handling payment completed for order:', orderId);

    // Check if donation already exists and is completed
    const existingDonation = await Donation.findOne({
      stripePaymentIntentId: orderId,
      paymentStatus: "completed"
    });

    if (existingDonation) {
      console.log(`[VIPPS Webhook] Donation ${orderId} already processed`);
      return;
    }

    // Find pending donation with this order ID
    const pendingDonation = await Donation.findOne({
      stripePaymentIntentId: orderId,
      paymentStatus: "pending"
    });

    if (pendingDonation) {
      // Update existing pending donation
      pendingDonation.paymentStatus = "completed";
      await pendingDonation.save();

      console.log(`[VIPPS Webhook] Updated pending donation ${orderId} to completed`);

      // Send confirmation email if needed
      await sendConfirmationEmail(pendingDonation);
    } else {
      // This might be a direct webhook without a pending record
      // In this case, we need the donation data to be passed in the webhook
      // or stored elsewhere (Redis, etc.)
      console.warn(`[VIPPS Webhook] No pending donation found for order ${orderId}`);
    }

  } catch (error) {
    console.error("[VIPPS Webhook] Error handling payment completed:", error);
    throw error;
  }
}

async function handlePaymentFailed(orderId: string) {
  try {
    await connectDB();

    // Update donation status to failed
    const donation = await Donation.findOneAndUpdate(
      { stripePaymentIntentId: orderId },
      { 
        paymentStatus: "failed",
        updatedAt: new Date()
      },
      { new: true }
    );

    if (donation) {
      console.log(`Donation ${orderId} marked as failed`);
    }

  } catch (error) {
    console.error("Error handling payment failed:", error);
    throw error;
  }
}

async function handlePaymentAuthorized(orderId: string) {
  try {
    await connectDB();

    // Update donation status to authorized (ready for capture)
    const donation = await Donation.findOneAndUpdate(
      { stripePaymentIntentId: orderId },
      { 
        paymentStatus: "authorized",
        updatedAt: new Date()
      },
      { new: true }
    );

    if (donation) {
      console.log(`Donation ${orderId} marked as authorized`);
      
      // Optionally capture automatically (if you want immediate capture)
      // const vippsService = new VippsService();
      // await vippsService.capturePayment(orderId, donation.amount);
    }

  } catch (error) {
    console.error("Error handling payment authorized:", error);
    throw error;
  }
}

async function sendConfirmationEmail(donation: Record<string, unknown>) {
  try {
    // Only send email to non-anonymous donors with valid email
    if (donation.donorEmail && donation.donorEmail !== "anonymous@rspnorway.org") {
      await sendDonationThankYouEmail({
        name: (donation.donorName as string) || "Valued Supporter",
        email: donation.donorEmail as string,
        amount: donation.amount as number,
        currency: donation.currency as string,
        transactionId: `vipps-${donation.stripePaymentIntentId as string}`,
        date: (donation.createdAt as string) || new Date().toISOString(),
        message: donation.message as string | undefined
      });
      console.log("Confirmation email sent to:", donation.donorEmail);
    }
  } catch (emailError) {
    console.error("Error sending confirmation email:", emailError);
    // Don't throw error - email failure shouldn't fail the webhook
  }
}

// TODO: Implement signature verification for security
// In production, implement proper signature verification using Vipps public key
