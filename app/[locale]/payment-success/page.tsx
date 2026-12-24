"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import Image from "next/image";
import UniversalLoader from "@/components/ui/UniversalLoader";

type FinalState = "loading" | "authorized" | "aborted" | "expired" | "error";

interface DonationData {
	amount: number;
	donorName: string;
	donorEmail?: string;
	donorPhone?: string;
	personalNumber?: string | null;
	address?: string | null;
	message?: string | null;
	isAnonymous?: boolean;
	membershipId?: string;
	causeId: string | null;
	donationType: string;
	reference: string;
}

interface EventRegistrationSummary {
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

interface PaymentAmount {
	currency: string;
	value: number; // øre
}

function formatNOK(ore: number) {
	return (ore / 100).toLocaleString("nb-NO", {
		style: "currency",
		currency: "NOK",
	});
}

// ─────────────────────────────────────────────────────────────
function PaymentSuccessContent() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const locale = useLocale();
	const reference = searchParams.get("reference");
	const paymentType = searchParams.get("type");
	const isEventRegistration = paymentType === "event-registration" || Boolean(reference?.startsWith("evreg-"));

	const [state, setState] = useState<FinalState>("loading");
	const [amount, setAmount] = useState<PaymentAmount | null>(null);
	const [donationData, setDonationData] = useState<DonationData | null>(null);
	const [eventRegistration, setEventRegistration] = useState<EventRegistrationSummary | null>(null);
	const [attempt, setAttempt] = useState(0);

	// Read donation data stored by DonationForm before redirect
	useEffect(() => {
		if (!reference) return;
		try {
			const raw = sessionStorage.getItem(`donation_${reference}`);
			if (raw) setDonationData(JSON.parse(raw));
		} catch {
			// not critical
		}
	}, [reference]);

	// Poll payment status
	useEffect(() => {
		if (!reference) {
			setState("error");
			return;
		}

		let cancelled = false;
		const MAX = 10;
		let count = 0;

		async function poll() {
			if (cancelled) return;

			try {
				const res = await fetch(`/api/vipps/payment-status?reference=${encodeURIComponent(reference!)}`);
				const data = await res.json();
				count++;
				if (!cancelled) setAttempt(count);

				if (data.eventRegistration && !cancelled) {
					setEventRegistration(data.eventRegistration);
				}

				switch (data.state) {
					case "AUTHORIZED":
						if (!cancelled) {
							console.log("[Payment Success] Payment authorized, confirming payment...");
							let storedDonationData: DonationData | null = null;
							try {
								const raw = sessionStorage.getItem(`donation_${reference}`);
								if (raw) storedDonationData = JSON.parse(raw);
							} catch {
								// sessionStorage may be unavailable across mobile app switches
							}

							console.log("[Payment Success] Calling confirm-payment API...", { hasData: !!storedDonationData, reference });
							const confirmRes = await fetch("/api/vipps/confirm-payment", {
								method: "POST",
								headers: {
									"Content-Type": "application/json",
								},
								body: JSON.stringify({
									orderId: reference,
									reference,
									donationData: storedDonationData || undefined,
								}),
							});

							console.log("[Payment Success] Confirm-payment response:", { status: confirmRes.status, ok: confirmRes.ok });

							if (!confirmRes.ok && confirmRes.status !== 409) {
								const errorData = await confirmRes.json().catch(() => ({}));
								console.error("[Payment Success] Failed to confirm payment:", errorData);
								throw new Error("Failed to confirm payment");
							}

							const confirmData = await confirmRes.json().catch(() => ({}));
							console.log("[Payment Success] Confirm-payment response data:", confirmData);

							if (confirmData?.eventRegistration) {
								setEventRegistration(confirmData.eventRegistration);
							}

							if (!storedDonationData && confirmData?.donation) {
								setDonationData({
									amount: confirmData.donation.amount,
									donorName: confirmData.donation.donorName || "",
									donorEmail: "",
									causeId: null,
									donationType: "general",
									reference: reference!,
								});
							}

							setAmount(data.amount);
							setState("authorized");
							// Clean up sessionStorage after success
							try {
								sessionStorage.removeItem(`donation_${reference}`);
							} catch {
								// ignore storage errors
							}
						}
						return;
					case "ABORTED":
						if (!cancelled) setState("aborted");
						return;
					case "EXPIRED":
						if (!cancelled) setState("expired");
						return;
					case "TERMINATED":
						if (!cancelled) setState("aborted");
						return;
					default:
						// CREATED — still pending
						if (count < MAX) {
							setTimeout(poll, 2500);
						} else if (!cancelled) {
							setState("error");
						}
				}
			} catch {
				if (count < MAX) {
					setTimeout(poll, 2500);
				} else if (!cancelled) {
					setState("error");
				}
			}
		}

		// Brief delay — gives Vipps a moment to update their system after redirect
		const timer = setTimeout(poll, 1500);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [reference]);

	// ── Loading ────────────────────────────────────────────────
	if (state === "loading") {
		return (
			<Shell>
				<div className="flex flex-col items-center gap-4 text-center">
					<UniversalLoader />
					<h2 className="text-xl font-bold text-stone-900">
						{isEventRegistration ? "Confirming your registration…" : "Confirming your donation…"}
					</h2>
					<p className="text-sm text-stone-500">Checking with Vipps{attempt > 0 ? ` (${attempt}/10)` : ""}…</p>
					<p className="text-sm text-stone-400">If you approved in the Vipps app, this will update in a moment.</p>
				</div>
			</Shell>
		);
	}

	// ── Authorized / Success ───────────────────────────────────
	if (state === "authorized") {
		const showEventView = isEventRegistration || Boolean(eventRegistration);
		return (
			<Shell>
				<div className="flex flex-col items-center gap-5 text-center">
					<div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
						<svg className="w-10 h-10 text-emerald-700" viewBox="0 0 24 24" fill="none">
							<circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15" />
							<path d="M7 12l4 4 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
						</svg>
					</div>

					<div>
						<h2 className="text-2xl font-bold text-stone-900 mb-1">
							{showEventView ? "Registration & payment confirmed!" : "Donation received!"}
						</h2>
						{amount && <p className="text-3xl font-extrabold text-emerald-700 tabular-nums">{formatNOK(amount.value)}</p>}
					</div>

					{showEventView && eventRegistration ? (
						<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 w-full text-left space-y-2 text-sm">
							{eventRegistration.eventName && <Row label="Event" value={eventRegistration.eventName} />}
							{eventRegistration.registrationId && <Row label="Registration ID" value={eventRegistration.registrationId} mono />}
							<Row label="Name" value={eventRegistration.name} />
							{eventRegistration.email && <Row label="Email" value={eventRegistration.email} />}
							<Row label="Attendees" value={String(eventRegistration.attendeeCount)} />
							{eventRegistration.paymentAmount > 0 && (
								<Row label="Registration fee" value={`kr ${eventRegistration.paymentAmount}`} />
							)}
							{eventRegistration.donationAmount > 0 && (
								<Row label="Donation" value={`kr ${eventRegistration.donationAmount}`} />
							)}
							{reference && <Row label="Reference" value={reference} mono />}
						</div>
					) : (
						donationData && (
							<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 w-full text-left space-y-1.5 text-sm">
								{donationData.donorName && donationData.donorName !== "Anonymous" && <Row label="Name" value={donationData.donorName} />}
								{!donationData.isAnonymous && donationData.donorEmail && <Row label="Email" value={donationData.donorEmail} />}
								<Row label="Reference" value={donationData.reference} mono />
							</div>
						)
					)}

					<p className="text-sm text-stone-600">
						{showEventView
							? "Thank you! Your registration and payment are confirmed. A confirmation email with your QR pass or online meeting link has been sent."
							: "Thank you for your generous contribution. A confirmation email will be sent shortly."}
					</p>

					{showEventView && eventRegistration?.onlineJoinUrl && (
						<a
							href={eventRegistration.onlineJoinUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="w-full h-11 inline-flex items-center justify-center bg-stone-800 hover:bg-stone-900 text-white font-semibold rounded-lg transition text-sm"
						>
							Open Online Event Link
						</a>
					)}

					<div className="flex items-center gap-2 text-sm text-stone-500">
						<span>Paid securely with</span>
						<Image src="/Vipps.webp" alt="Vipps" width={40} height={40} className="w-8 rounded-full" />
					</div>

					{showEventView ? (
						<div className="w-full flex flex-col gap-2">
							<button
								onClick={() => router.push(`/${locale}/events`)}
								className="w-full h-12 bg-brand_secondary hover:bg-red-800 text-white font-semibold rounded-lg transition"
							>
								Browse events
							</button>
							<button
								onClick={() => router.push(`/${locale}/dashboard`)}
								className="w-full h-11 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-medium rounded-lg transition"
							>
								Go to dashboard
							</button>
						</div>
					) : (
						<button
							onClick={() => router.push("/")}
							className="w-full h-12 bg-brand_primary hover:bg-brand_primary/90 text-gray-700 font-bold rounded-lg transition"
						>
							Back to home
						</button>
					)}
				</div>
			</Shell>
		);
	}

	// ── Aborted / Cancelled ────────────────────────────────────
	if (state === "aborted") {
		const keptFreeSeat = eventRegistration && eventRegistration.paymentStatus === "free";
		return (
			<Shell>
				<div className="flex flex-col items-center gap-4 text-center">
					<div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
						<svg className="w-8 h-8 text-amber-800" viewBox="0 0 24 24" fill="none">
							<path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
						</svg>
					</div>
					<h2 className="text-xl font-bold text-stone-900">Payment cancelled</h2>
					<p className="text-sm text-stone-600">
						{keptFreeSeat
							? `You cancelled the donation payment in Vipps. No money was charged, and your free registration for ${eventRegistration.eventName || "the event"} is still confirmed.`
							: isEventRegistration
								? "You cancelled the payment in Vipps. No money has been charged and your seat was released."
								: "You cancelled the payment in Vipps. No money has been charged."}
					</p>
					<button
						onClick={() =>
							eventRegistration?.eventId
								? router.push(`/${locale}/register?eventId=${encodeURIComponent(eventRegistration.eventId)}`)
								: router.back()
						}
						className="w-full h-12 bg-brand_secondary hover:bg-red-800 text-white font-semibold rounded-lg transition"
					>
						{keptFreeSeat ? "Back to event registration" : "Try again"}
					</button>
				</div>
			</Shell>
		);
	}

	// ── Expired ────────────────────────────────────────────────
	if (state === "expired") {
		const keptFreeSeat = eventRegistration && eventRegistration.paymentStatus === "free";
		return (
			<Shell>
				<div className="flex flex-col items-center gap-4 text-center">
					<div className="w-16 h-16 rounded-full bg-stone-100 flex items-center justify-center">
						<svg className="w-8 h-8 text-stone-500" viewBox="0 0 24 24" fill="none">
							<path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
						</svg>
					</div>
					<h2 className="text-xl font-bold text-stone-900">Session expired</h2>
					<p className="text-sm text-stone-600">
						{keptFreeSeat
							? `The Vipps session timed out before the donation was completed. No money was charged, and your free registration for ${eventRegistration.eventName || "the event"} is still confirmed.`
							: "The Vipps payment session timed out before it was completed. No money was charged."}
					</p>
					<button
						onClick={() =>
							eventRegistration?.eventId
								? router.push(`/${locale}/register?eventId=${encodeURIComponent(eventRegistration.eventId)}`)
								: router.back()
						}
						className="w-full h-12 bg-brand_secondary hover:bg-red-800 text-white font-semibold rounded-lg transition"
					>
						{isEventRegistration ? "Back to event registration" : "Start new donation"}
					</button>
				</div>
			</Shell>
		);
	}

	// ── Error / Unknown ────────────────────────────────────────
	return (
		<Shell>
			<div className="flex flex-col items-center gap-4 text-center">
				<div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
					<svg className="w-8 h-8 text-red-600" viewBox="0 0 24 24" fill="none">
						<path d="M6 18L18 6M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
					</svg>
				</div>
				<h2 className="text-xl font-bold text-gray-900">Something went wrong</h2>
				<p className="text-sm text-gray-500">We couldn&apos;t confirm your payment status. Please check your Vipps app. If money was charged, contact us with reference: {reference && <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">{reference}</code>}</p>
				<button onClick={() => router.push("/")} className="w-full py-3 bg-brand_primary hover:bg-brand_primary/90 text-gray-700 font-bold rounded-lg transition">
					Go home
				</button>
			</div>
		</Shell>
	);
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function Shell({ children }: { children: React.ReactNode }) {
	return (
		<main className="bg-gray-50 flex items-center justify-center p-6 m-6 md:m-12">
			<div className="bg-white rounded-2xl shadow-lg w-full max-w-md p-8">{children}</div>
		</main>
	);
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
	return (
		<div className="flex justify-between gap-4">
			<span className="text-gray-500">{label}</span>
			<span className={`text-gray-900 font-medium ${mono ? "font-mono text-xs" : ""}`}>{value}</span>
		</div>
	);
}

// ─────────────────────────────────────────────────────────────
export default function PaymentSuccessPage() {
	return (
		<Suspense
			fallback={
				<main className="min-h-screen bg-gray-50 flex items-center justify-center">
					<UniversalLoader text="Loading…" />
				</main>
			}
		>
			<PaymentSuccessContent />
		</Suspense>
	);
}
