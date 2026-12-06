"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
	AlertCircle,
	CheckCircle2,
	Copy,
	Home,
	KeyRound,
	Loader2,
	Mail,
	MessageSquare,
	ShieldCheck,
} from "lucide-react";
import type { DemoConfirmedBooking } from "@/lib/demoBooking";

function DemoBookingSuccessContent() {
	const t = useTranslations("booking");
	const searchParams = useSearchParams();
	const sessionId = searchParams.get("session_id");

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [booking, setBooking] = useState<DemoConfirmedBooking | null>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (!sessionId) {
			setError("Missing Stripe checkout session ID.");
			setLoading(false);
			return;
		}

		let active = true;
		const verifyBooking = async () => {
			try {
				const res = await fetch("/api/demo-booking/confirm", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ sessionId }),
				});
				const data = await res.json();
				if (!res.ok) {
					throw new Error(data?.error || "Could not verify Stripe payment");
				}
				if (active) {
					setBooking(data as DemoConfirmedBooking);
				}
			} catch (err) {
				if (active) {
					setError(err instanceof Error ? err.message : "Failed to load booking confirmation");
				}
			} finally {
				if (active) {
					setLoading(false);
				}
			}
		};

		verifyBooking();
		return () => {
			active = false;
		};
	}, [sessionId]);

	const copyPin = async () => {
		if (!booking?.pinCode) return;
		try {
			await navigator.clipboard.writeText(booking.pinCode);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// Ignore clipboard errors in restricted browsers
		}
	};

	if (loading) {
		return (
			<div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-16 text-center">
				<Loader2 className="w-10 h-10 animate-spin text-brand_secondary mb-4" />
				<h1 className="text-xl font-bold text-gray-900">{t("success_loading_title")}</h1>
				<p className="text-sm text-gray-600 mt-1">{t("success_loading_sub")}</p>
			</div>
		);
	}

	if (error || !booking) {
		return (
			<div className="min-h-[75vh] flex items-center justify-center px-4 py-16">
				<Card className="max-w-lg w-full border-red-200 shadow-lg">
					<CardHeader className="text-center">
						<AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-2" />
						<CardTitle className="text-xl text-gray-900">{t("success_error_title")}</CardTitle>
					</CardHeader>
					<CardContent className="text-center space-y-5">
						<p className="text-sm text-gray-600">{error || "Unable to verify booking."}</p>
						<Link href="/#demo-booking">
							<Button className="bg-brand_secondary hover:bg-brand_secondary/90 text-white">
								{t("success_return_form")}
							</Button>
						</Link>
					</CardContent>
				</Card>
			</div>
		);
	}

	return (
		<div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-gradient-to-b from-amber-50/60 to-white">
			<Card className="w-full max-w-2xl shadow-2xl border border-amber-200/80 overflow-hidden">
				<CardHeader className="bg-gradient-to-r from-brand_secondary to-red-800 text-white text-center py-9 px-6">
					<div className="inline-flex items-center gap-1.5 bg-brand_primary text-gray-900 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full mx-auto mb-3">
						{t("success_badge")}
					</div>
					<div className="flex justify-center mb-3">
						<div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow">
							<CheckCircle2 className="w-10 h-10 text-emerald-600" />
						</div>
					</div>
					<CardTitle className="text-2xl sm:text-3xl">
						{t("success_namaste", { name: booking.customerName })}
					</CardTitle>
					<p className="text-white/90 text-sm mt-1">
						{t("success_ref", { ref: booking.bookingRef, amount: booking.totalNOK })}
					</p>
				</CardHeader>

				<CardContent className="p-6 sm:p-8 space-y-6">
					{/* 6-Digit Keybox PIN Card */}
					<div className="rounded-2xl bg-amber-50 border-2 border-dashed border-amber-400 p-6 text-center">
						<div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900 mb-2">
							<KeyRound className="w-4 h-4 text-brand_secondary" />
							{t("success_pin_label")}
						</div>
						<div className="text-4xl sm:text-5xl font-extrabold tracking-[0.22em] font-mono text-brand_secondary my-2">
							{booking.pinCode.slice(0, 3)} {booking.pinCode.slice(3)}
						</div>
						<p className="text-xs text-amber-900/90 max-w-md mx-auto mb-3">
							{t("success_pin_desc")}
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={copyPin}
							className="border-amber-400 bg-white hover:bg-amber-100 text-amber-950 gap-1.5"
						>
							<Copy className="w-3.5 h-3.5" />
							{copied ? t("success_copied") : t("success_copy_pin")}
						</Button>
					</div>

					{/* Email & SMS Status Indicators */}
					<div className={`grid grid-cols-1 ${booking.requiresKeyboxPin ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3 text-xs`}>
						<div className="rounded-xl border border-gray-200 bg-gray-50 p-3 flex items-center gap-2.5">
							<Mail className={`w-4 h-4 shrink-0 ${booking.userEmailSent ? "text-emerald-600" : "text-amber-600"}`} />
							<div>
								<div className="font-semibold text-gray-900">{t("success_user_email")}</div>
								<div className="text-gray-600">
									{booking.userEmailSent
										? t("success_user_email_sent", { email: booking.customerEmail })
										: t("success_email_warning")}
								</div>
							</div>
						</div>
						<div className="rounded-xl border border-gray-200 bg-gray-50 p-3 flex items-center gap-2.5">
							<ShieldCheck className={`w-4 h-4 shrink-0 ${booking.adminEmailSent ? "text-emerald-600" : "text-amber-600"}`} />
							<div>
								<div className="font-semibold text-gray-900">{t("success_admin_email")}</div>
								<div className="text-gray-600">
									{booking.adminEmailSent ? t("success_admin_email_sent") : t("success_email_warning")}
								</div>
							</div>
						</div>
						{booking.requiresKeyboxPin && (
							<div className="rounded-xl border border-gray-200 bg-gray-50 p-3 flex items-center gap-2.5">
								<MessageSquare className={`w-4 h-4 shrink-0 ${booking.smsPinSent ? "text-emerald-600" : "text-amber-600"}`} />
								<div>
									<div className="font-semibold text-gray-900">{t("success_sms_pin")}</div>
									<div className="text-gray-600">
										{booking.smsPinSent
											? t("success_sms_pin_sent", { phone: booking.customerPhone })
											: t("success_sms_warning")}
									</div>
								</div>
							</div>
						)}
					</div>

					{/* Booking Details */}
					<div className="rounded-xl border border-gray-200 divide-y divide-gray-100 text-sm">
						<div className="flex justify-between px-4 py-2.5">
							<span className="text-gray-500">{t("success_service")}</span>
							<span className="font-semibold text-gray-900 text-right">{booking.serviceTitle}</span>
						</div>
						{booking.hallTitle && (
							<div className="flex justify-between px-4 py-2.5">
								<span className="text-gray-500">{t("success_hall")}</span>
								<span className="font-semibold text-gray-900 text-right">{booking.hallTitle}</span>
							</div>
						)}
						<div className="flex justify-between px-4 py-2.5">
							<span className="text-gray-500">{t("success_datetime")}</span>
							<span className="font-semibold text-gray-900 text-right">
								{booking.date} ({booking.timeSlot})
							</span>
						</div>
						<div className="flex justify-between px-4 py-2.5">
							<span className="text-gray-500">{t("success_location")}</span>
							<span className="font-semibold text-gray-900 text-right">
								{booking.locationType === "home_visit"
									? t("success_home_visit", { address: booking.homeAddress })
									: t("success_at_temple")}
							</span>
						</div>
						<div className="flex justify-between px-4 py-2.5">
							<span className="text-gray-500">{t("success_pujari")}</span>
							<span className="font-semibold text-gray-900 text-right">{booking.pujariName}</span>
						</div>
					</div>

					<div className="flex flex-wrap justify-center gap-3 pt-2">
						<Link href="/">
							<Button variant="outline" className="gap-2">
								<Home className="w-4 h-4" />
								{t("success_back_home")}
							</Button>
						</Link>
						<Link href="/booking/cancel">
							<Button variant="outline" className="gap-2 border-red-200 text-red-700 hover:bg-red-50">
								{t("success_cancel_link")}
							</Button>
						</Link>
						<Link href="/#demo-booking">
							<Button className="bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2">
								<KeyRound className="w-4 h-4" />
								{t("success_book_another")}
							</Button>
						</Link>
					</div>
					<div className="text-center pt-1">
						<Link href="/cancellation-policy" className="text-xs font-semibold text-brand_secondary hover:underline">
							{t("cancellation_policy_link")}
						</Link>
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

export default function DemoBookingSuccessPage() {
	return (
		<Suspense
			fallback={
				<div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-16 text-center">
					<Loader2 className="w-10 h-10 animate-spin text-brand_secondary mb-4" />
				</div>
			}
		>
			<DemoBookingSuccessContent />
		</Suspense>
	);
}
