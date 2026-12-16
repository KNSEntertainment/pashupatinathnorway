import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAccessToken, getVippsPaymentStatus, captureVippsPayment } from "@/lib/vipps";
import { completeVippsDonation, failVippsDonation } from "@/lib/vippsDonation";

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

const COMPLETED_EVENTS = new Set([
	"payment.completed",
	"payment.captured",
	"epayments.payment.captured.v1",
]);

const AUTHORIZED_EVENTS = new Set([
	"payment.authorized",
	"epayments.payment.authorized.v1",
]);

const FAILED_EVENTS = new Set([
	"payment.failed",
	"payment.cancelled",
	"epayments.payment.aborted.v1",
	"epayments.payment.expired.v1",
	"epayments.payment.terminated.v1",
	"epayments.payment.cancelled.v1",
]);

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
		const eventName = body.name || body.eventName;
		const reference = body.reference || body.orderId;

		if (!reference || typeof reference !== "string") {
			return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
		}

		// Authoritatively verify payment state directly with Vipps API
		const accessToken = await getAccessToken();
		const vippsStatus = await getVippsPaymentStatus(accessToken, reference);

		if (COMPLETED_EVENTS.has(eventName) || AUTHORIZED_EVENTS.has(eventName)) {
			if (vippsStatus.state !== "AUTHORIZED") {
				return NextResponse.json({ error: "Payment is not authorized in Vipps" }, { status: 400 });
			}

			if (AUTHORIZED_EVENTS.has(eventName)) {
				try {
					await captureVippsPayment(accessToken, reference, vippsStatus.amount.value);
					console.log(`[VIPPS Webhook] Captured payment ${reference}`);
				} catch (captureErr) {
					console.warn(`[VIPPS Webhook] Capture warning for ${reference}:`, captureErr);
				}
			}

			const completion = await completeVippsDonation({ reference });
			if (completion.status === "not_found") {
				console.warn(`[VIPPS Webhook] No donation record found for reference ${reference}`);
			} else {
				console.log(`[VIPPS Webhook] Donation ${reference} status: ${completion.status}`);
			}
		} else if (FAILED_EVENTS.has(eventName)) {
			if (!["ABORTED", "EXPIRED", "TERMINATED"].includes(vippsStatus.state)) {
				return NextResponse.json({ error: "Payment failure not confirmed in Vipps" }, { status: 400 });
			}
			await failVippsDonation({ reference });
		} else {
			console.log("[VIPPS Webhook] Unhandled event:", eventName);
		}

		return NextResponse.json({ success: true });
	} catch (error) {
		console.error("[VIPPS Webhook] Webhook error:", error);
		return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
	}
}
