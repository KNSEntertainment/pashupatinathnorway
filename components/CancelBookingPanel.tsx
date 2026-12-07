"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
	AlertCircle,
	AlertTriangle,
	Calendar,
	CheckCircle2,
	Clock,
	ExternalLink,
	Loader2,
	Mail,
	Phone,
	ShieldCheck,
	XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PolicyPreview {
	hoursUntilStart: number;
	tier: "before_48h" | "emergency_24h" | "under_24h_no_refund";
	feePercent: number;
	refundPercent: number;
	feeAmountNOK: number;
	refundAmountNOK: number;
	requiresEmergencyConfirmation: boolean;
}

interface CancellableBooking {
	_id: string;
	bookingRef: string;
	category: string;
	serviceTitle: string;
	hallTitle?: string;
	locationType: string;
	pujariName: string;
	date: string;
	timeSlotLabel: string;
	totalNOK: number;
	paymentStatus: string;
	status: string;
	pujariStatus: string;
	refundAmountNOK: number;
	cancellationFeeNOK: number;
	policy: PolicyPreview | null;
}

interface CancelBookingPanelProps {
	headingAs?: "h1" | "h2" | "h3";
}

export default function CancelBookingPanel({ headingAs = "h3" }: CancelBookingPanelProps = {}) {
	const HeadingTag = headingAs;
	const t = useTranslations("bookingCancel");

	const [step, setStep] = useState<"lookup" | "otp" | "list">("lookup");
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");
	const [otpCode, setOtpCode] = useState("");
	const [verificationToken, setVerificationToken] = useState("");
	const [bookings, setBookings] = useState<CancellableBooking[]>([]);

	const [loading, setLoading] = useState(false);
	const [errorMsg, setErrorMsg] = useState("");
	const [infoMsg, setInfoMsg] = useState("");

	const [confirmingId, setConfirmingId] = useState<string | null>(null);
	const [isEmergency, setIsEmergency] = useState(false);
	const [cancelReason, setCancelReason] = useState("");
	const [cancelling, setCancelling] = useState(false);

	const handleRequestOtp = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg("");
		setInfoMsg("");
		setLoading(true);

		try {
			const res = await fetch("/api/booking/cancel/request-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: email.trim(), phone: phone.trim() }),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data?.error || t("error_request_otp"));
			}
			setInfoMsg(t("otp_sent_info"));
			setStep("otp");
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : t("error_request_otp"));
		} finally {
			setLoading(false);
		}
	};

	const handleVerifyOtp = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg("");
		setInfoMsg("");
		setLoading(true);

		try {
			const res = await fetch("/api/booking/cancel/verify-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					email: email.trim(),
					phone: phone.trim(),
					code: otpCode.trim(),
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data?.error || t("error_verify_otp"));
			}
			setVerificationToken(data.verificationToken);
			setBookings(data.bookings || []);
			setStep("list");
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : t("error_verify_otp"));
		} finally {
			setLoading(false);
		}
	};

	const handleConfirmCancel = async (booking: CancellableBooking) => {
		if (!booking.policy) return;
		setErrorMsg("");
		setInfoMsg("");

		if (booking.policy.requiresEmergencyConfirmation && (!isEmergency || !cancelReason.trim())) {
			setErrorMsg(t("error_emergency_required"));
			return;
		}

		setCancelling(true);
		try {
			const res = await fetch("/api/booking/cancel/confirm", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					verificationToken,
					bookingId: booking._id,
					isEmergency,
					reason: cancelReason.trim(),
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data?.error || t("error_cancel_failed"));
			}

			setBookings((prev) =>
				prev.map((item) =>
					item._id === booking._id
						? {
								...item,
								status: "cancelled",
								paymentStatus: data.booking.paymentStatus,
								refundAmountNOK: data.booking.refundAmountNOK,
								cancellationFeeNOK: data.booking.feeAmountNOK,
								policy: null,
						  }
						: item
				)
			);
			setConfirmingId(null);
			setIsEmergency(false);
			setCancelReason("");
			setInfoMsg(
				t("cancel_success_msg", {
					ref: booking.bookingRef,
					refund: data.booking.refundAmountNOK,
				})
			);
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : t("error_cancel_failed"));
		} finally {
			setCancelling(false);
		}
	};

	return (
		<div className="bg-white rounded-xl shadow-sm border border-stone-200 p-6 sm:p-10 max-w-3xl mx-auto space-y-6">
			<div className="text-center space-y-2">
				<HeadingTag className="text-2xl font-bold text-stone-900">{t("heading")}</HeadingTag>
				<p className="text-base text-stone-600 leading-relaxed">{t("subheading")}</p>
			</div>

			{errorMsg && (
				<div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2.5">
					<AlertCircle className="w-4 h-4 shrink-0" />
					<span>{errorMsg}</span>
				</div>
			)}

			{infoMsg && (
				<div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2.5">
					<CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
					<span>{infoMsg}</span>
				</div>
			)}

			{/* STEP 1: ENTER EMAIL + PHONE */}
			{step === "lookup" && (
				<form onSubmit={handleRequestOtp} className="space-y-5">
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div>
							<Label htmlFor="cancel-email" className="text-sm font-medium text-stone-800 flex items-center gap-1.5">
								<Mail className="w-4 h-4 text-brand_secondary" /> {t("email_label")}
							</Label>
							<Input
								id="cancel-email"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								placeholder="you@example.com"
								required
								className="mt-1.5 h-11 text-base border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary"
							/>
						</div>
						<div>
							<Label htmlFor="cancel-phone" className="text-sm font-medium text-stone-800 flex items-center gap-1.5">
								<Phone className="w-4 h-4 text-brand_secondary" /> {t("phone_label")}
							</Label>
							<Input
								id="cancel-phone"
								type="tel"
								value={phone}
								onChange={(e) => setPhone(e.target.value)}
								placeholder="+47 900 00 000"
								required
								className="mt-1.5 h-11 text-base border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary"
							/>
						</div>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
						<Link
							href="/cancellation-policy"
							className="inline-flex items-center gap-1.5 text-sm font-medium text-brand_secondary hover:underline underline-offset-2"
						>
							{t("view_policy_link")} <ExternalLink className="w-4 h-4" />
						</Link>

						<Button
							type="submit"
							disabled={loading}
							className="h-11 px-5 text-base font-semibold bg-stone-900 hover:bg-brand_secondary text-white gap-2 transition-colors"
						>
							{loading ? (
								<>
									<Loader2 className="w-4 h-4 animate-spin" /> {t("sending_otp")}
								</>
							) : (
								<>
									<ShieldCheck className="w-4 h-4" /> {t("send_otp_btn")}
								</>
							)}
						</Button>
					</div>
				</form>
			)}

			{/* STEP 2: VERIFY PHONE OTP */}
			{step === "otp" && (
				<form onSubmit={handleVerifyOtp} className="space-y-5">
					<div className="rounded-lg bg-amber-50/50 border border-amber-200 p-4 text-sm text-stone-800 leading-relaxed">
						{t("otp_instruction", { phone })}
					</div>

					<div>
						<Label htmlFor="cancel-otp" className="text-sm font-medium text-stone-800">
							{t("otp_input_label")}
						</Label>
						<Input
							id="cancel-otp"
							inputMode="numeric"
							maxLength={4}
							value={otpCode}
							onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
							placeholder="1234"
							required
							className="mt-1.5 h-12 max-w-xs text-center tracking-[0.4em] font-mono text-xl border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary"
						/>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-3">
						<Button
							type="button"
							variant="outline"
							className="h-11 px-4 text-base border-stone-300"
							onClick={() => {
								setStep("lookup");
								setOtpCode("");
								setErrorMsg("");
							}}
						>
							{t("change_contact_btn")}
						</Button>
						<Button
							type="submit"
							disabled={loading || otpCode.length !== 4}
							className="h-11 px-5 text-base font-semibold bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2"
						>
							{loading ? (
								<>
									<Loader2 className="w-4 h-4 animate-spin" /> {t("verifying_otp")}
								</>
							) : (
								<>
									<ShieldCheck className="w-4 h-4" /> {t("verify_otp_btn")}
								</>
							)}
						</Button>
					</div>
				</form>
			)}

			{/* STEP 3: DISPLAY VERIFIED BOOKINGS + CANCEL BUTTON + POLICY LINK */}
			{step === "list" && (
				<div className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200">
						<span className="text-sm font-medium text-gray-700 inline-flex items-center gap-1.5">
							<ShieldCheck className="w-4 h-4 text-gray-500" /> {t("phone_verified_badge", { phone })}
						</span>
						<button
							type="button"
							onClick={() => {
								setStep("lookup");
								setOtpCode("");
								setVerificationToken("");
								setBookings([]);
							}}
							className="text-sm text-gray-600 hover:text-gray-900 underline underline-offset-2"
						>
							{t("search_another_btn")}
						</button>
					</div>

					{bookings.length === 0 ? (
						<div className="p-6 text-center text-base text-gray-500">{t("no_bookings_found")}</div>
					) : (
						<div className="space-y-4">
							{bookings.map((b) => {
								const isExpanded = confirmingId === b._id;
								const policy = b.policy;

								return (
									<div
										key={b._id}
										className="rounded-xl border border-gray-200 p-5 space-y-3.5 bg-gray-50/50"
									>
										<div className="flex flex-wrap items-start justify-between gap-3">
											<div className="space-y-1.5">
												<div className="flex flex-wrap items-center gap-2">
													<span className="font-mono font-semibold text-base text-gray-900">
														{b.bookingRef}
													</span>
													<span
														className={`text-xs px-2.5 py-0.5 rounded border font-medium ${
															b.status === "cancelled"
																? "bg-red-50 border-red-200 text-red-700"
																: "bg-white border-gray-200 text-gray-700"
														}`}
													>
														{b.status.toUpperCase()}
													</span>
												</div>
												<div className="font-semibold text-base text-gray-900">
													{b.serviceTitle}
													{b.hallTitle ? ` + ${b.hallTitle}` : ""}
												</div>
												<div className="text-sm text-gray-600 flex flex-wrap gap-3.5 tabular-nums">
													<span className="inline-flex items-center gap-1.5">
														<Calendar className="w-4 h-4 text-gray-400" /> {b.date}
													</span>
													<span className="inline-flex items-center gap-1.5">
														<Clock className="w-4 h-4 text-gray-400" /> {b.timeSlotLabel}
													</span>
												</div>
												<div className="text-sm text-gray-600">
													{t("paid_amount", { amount: b.totalNOK })}
												</div>
											</div>

											{b.status !== "cancelled" && policy && (
												<div className="flex flex-col items-end gap-2">
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => {
															setConfirmingId(isExpanded ? null : b._id);
															setIsEmergency(false);
															setCancelReason("");
															setErrorMsg("");
														}}
														className="border-red-300 text-red-700 hover:bg-red-50 gap-1.5"
													>
														<XCircle className="w-4 h-4" /> {t("cancel_booking_btn")}
													</Button>
													<Link
														href="/cancellation-policy"
														className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand_secondary hover:underline"
													>
														{t("view_policy_link")} <ExternalLink className="w-3 h-3" />
													</Link>
												</div>
											)}
										</div>

										{b.status === "cancelled" && (
											<div className="text-xs bg-red-50 border border-red-200 rounded-lg p-3 text-red-900">
												{t("already_cancelled_summary", {
													refund: b.refundAmountNOK,
													fee: b.cancellationFeeNOK,
												})}
											</div>
										)}

										{isExpanded && policy && (
											<div className="border-t border-gray-200 pt-4 space-y-3 bg-white p-4 rounded-lg">
												<div className="rounded-lg bg-gray-50 border border-gray-200 p-3 text-xs space-y-1">
													<div className="font-semibold text-gray-900 flex items-center gap-1.5">
														<AlertTriangle className="w-4 h-4 text-gray-500" />
														{policy.tier === "before_48h"
															? t("tier_48h_title")
															: policy.tier === "emergency_24h"
															? t("tier_emergency_title")
															: t("tier_under24_title")}
													</div>
													<div className="text-gray-600">
														{t("refund_preview", {
															feePercent: policy.feePercent,
															feeAmount: policy.feeAmountNOK,
															refundPercent: policy.refundPercent,
															refundAmount: policy.refundAmountNOK,
														})}
													</div>
												</div>

												{policy.requiresEmergencyConfirmation && (
													<label className="flex items-start gap-2 text-xs text-gray-800 cursor-pointer">
														<input
															type="checkbox"
															checked={isEmergency}
															onChange={(e) => setIsEmergency(e.target.checked)}
															className="mt-0.5 rounded border-gray-300 text-brand_secondary"
														/>
														<span>{t("emergency_checkbox_label")}</span>
													</label>
												)}

												<div>
													<Label className="text-xs font-semibold text-gray-700">
														{policy.requiresEmergencyConfirmation
															? t("reason_required_label")
															: t("reason_optional_label")}
													</Label>
													<Input
														value={cancelReason}
														onChange={(e) => setCancelReason(e.target.value)}
														placeholder={t("reason_placeholder")}
														className="mt-1"
													/>
												</div>

												<div className="flex flex-wrap items-center justify-between gap-3 pt-1">
													<Link
														href="/cancellation-policy"
														className="inline-flex items-center gap-1 text-xs font-semibold text-brand_secondary hover:underline"
													>
														{t("view_policy_link")} <ExternalLink className="w-3.5 h-3.5" />
													</Link>

													<div className="flex gap-2">
														<Button
															type="button"
															size="sm"
															variant="outline"
															onClick={() => setConfirmingId(null)}
														>
															{t("keep_booking_btn")}
														</Button>
														<Button
															type="button"
															size="sm"
															disabled={cancelling}
															onClick={() => handleConfirmCancel(b)}
															className="bg-red-700 hover:bg-red-800 text-white"
														>
															{cancelling ? t("cancelling_btn") : t("confirm_cancel_btn")}
														</Button>
													</div>
												</div>
											</div>
										)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			)}
		</div>
	);
}
