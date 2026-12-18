"use client";

import React, { useEffect, useState } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
	AlertCircle,
	ArrowLeft,
	CheckCircle2,
	Loader2,
	ShieldCheck,
	Smartphone,
} from "lucide-react";

export type MembershipExportType =
	| "download_members_csv"
	| "download_members_excel"
	| "export_flagged_members"
	| "download_voters_list_pdf";

export const EXPORT_VERIFICATION_HEADER = "x-export-verification-token";
const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;
const RESEND_COOLDOWN_SECONDS = 60;

interface MembershipExportVerificationModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	exportType: MembershipExportType;
	title: string;
	description?: string;
	/** Optional controls shown in Step 1 (e.g. dataset selector or active filter summary) */
	children?: React.ReactNode;
	/** Label for the final verified action button */
	confirmButtonLabel?: string;
	/** Called with the single-use verification token once OTP is verified. Return a Promise so loading state stays active during download. */
	onVerified: (verificationToken: string) => Promise<void> | void;
}

export default function MembershipExportVerificationModal({
	open,
	onOpenChange,
	exportType,
	title,
	description,
	children,
	confirmButtonLabel = "Verify & Download",
	onVerified,
}: MembershipExportVerificationModalProps) {
	const [step, setStep] = useState<1 | 2>(1);
	const [reason, setReason] = useState("");
	const [acknowledged, setAcknowledged] = useState(false);

	// Registered phone status from backend
	const [statusLoading, setStatusLoading] = useState(false);
	const [hasRegisteredPhone, setHasRegisteredPhone] = useState<boolean | null>(null);
	const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
	const [phoneSource, setPhoneSource] = useState<"user" | "membership" | null>(null);

	// OTP step state
	const [phone, setPhone] = useState("");
	const [otpSent, setOtpSent] = useState(false);
	const [otpCode, setOtpCode] = useState("");
	const [cooldown, setCooldown] = useState(0);
	const [sendingOtp, setSendingOtp] = useState(false);
	const [verifyingOtp, setVerifyingOtp] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [infoMessage, setInfoMessage] = useState<string | null>(null);

	// Reset modal state every time it opens/closes
	useEffect(() => {
		if (!open) {
			setStep(1);
			setReason("");
			setAcknowledged(false);
			setPhone("");
			setOtpSent(false);
			setOtpCode("");
			setCooldown(0);
			setError(null);
			setInfoMessage(null);
			setSendingOtp(false);
			setVerifyingOtp(false);
			return;
		}

		let cancelled = false;
		const loadStatus = async () => {
			setStatusLoading(true);
			setError(null);
			try {
				const res = await fetch("/api/membership/export-verification/status", {
					cache: "no-store",
				});
				const data = await res.json().catch(() => ({}));
				if (cancelled) return;
				if (!res.ok) {
					setError(data.error || "Could not verify your export eligibility.");
					setHasRegisteredPhone(false);
					return;
				}
				setHasRegisteredPhone(Boolean(data.hasRegisteredPhone));
				setMaskedPhone(data.maskedPhone || null);
				setPhoneSource(data.phoneSource || null);
			} catch {
				if (!cancelled) {
					setError("Could not reach the server to check verification status.");
					setHasRegisteredPhone(false);
				}
			} finally {
				if (!cancelled) setStatusLoading(false);
			}
		};

		loadStatus();
		return () => {
			cancelled = true;
		};
	}, [open]);

	// Countdown timer for OTP resend
	useEffect(() => {
		if (cooldown <= 0) return;
		const timer = setInterval(() => {
			setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
		}, 1000);
		return () => clearInterval(timer);
	}, [cooldown]);

	const trimmedReasonLength = reason.trim().replace(/\s+/g, " ").length;
	const isReasonValid =
		trimmedReasonLength >= MIN_REASON_LENGTH && trimmedReasonLength <= MAX_REASON_LENGTH;

	const handleConfirmReason = () => {
		setError(null);
		if (!isReasonValid) {
			setError(
				`Please enter a reason of at least ${MIN_REASON_LENGTH} characters explaining why you are downloading this data.`,
			);
			return;
		}
		if (!acknowledged) {
			setError("Please acknowledge the audit log and GDPR responsibility notice.");
			return;
		}
		setStep(2);
	};

	const handleSendOtp = async () => {
		setError(null);
		setInfoMessage(null);
		const cleanedDigits = phone.replace(/\D/g, "");
		if (cleanedDigits.length < 8) {
			setError("Please enter your 8-digit Norwegian mobile number.");
			return;
		}

		setSendingOtp(true);
		try {
			const res = await fetch("/api/membership/export-verification/request-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					exportType,
					reason: reason.trim(),
					phone: phone.trim(),
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				setError(data.error || "Failed to send verification code.");
				return;
			}
			setOtpSent(true);
			setOtpCode("");
			setCooldown(RESEND_COOLDOWN_SECONDS);
			setInfoMessage(data.message || `Verification code sent to ${data.maskedPhone || maskedPhone}.`);
		} catch {
			setError("Network error while sending verification code.");
		} finally {
			setSendingOtp(false);
		}
	};

	const handleVerifyAndDownload = async (e?: React.FormEvent) => {
		e?.preventDefault();
		setError(null);

		if (!/^\d{4}$/.test(otpCode.trim())) {
			setError("Please enter the 4-digit verification code sent via SMS.");
			return;
		}

		setVerifyingOtp(true);
		try {
			const res = await fetch("/api/membership/export-verification/verify-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					exportType,
					reason: reason.trim(),
					phone: phone.trim(),
					code: otpCode.trim(),
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.verificationToken) {
				setError(data.error || "Invalid or expired verification code.");
				return;
			}

			await onVerified(data.verificationToken);
			onOpenChange(false);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to complete export.");
		} finally {
			setVerifyingOtp(false);
		}
	};

	const isBusy = sendingOtp || verifyingOtp;

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (isBusy) return;
				onOpenChange(nextOpen);
			}}
		>
			<DialogContent className="sm:max-w-lg bg-stone-50 border-stone-200 text-stone-900 p-0 gap-0 overflow-hidden">
				<DialogHeader className="px-6 pt-6 pb-4 bg-white border-b border-stone-200">
					<DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-semibold text-stone-900">
						<ShieldCheck className="w-5 h-5 text-brand_secondary shrink-0" />
						{title}
					</DialogTitle>
					<DialogDescription className="text-sm text-stone-600">
						{description ||
							"Protected GDPR export. Provide a business reason and verify your identity with an SMS code before downloading."}
					</DialogDescription>

					{/* Guided horizontal step indicator */}
					<div className="flex items-center gap-6 pt-3 -mb-4">
						<button
							type="button"
							onClick={() => {
								if (!isBusy && step === 2) {
									setStep(1);
									setError(null);
								}
							}}
							disabled={isBusy}
							className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
								step === 1
									? "border-brand_secondary text-stone-900"
									: "border-transparent text-stone-600 hover:text-stone-900 cursor-pointer"
							}`}
						>
							{step === 2 ? (
								<CheckCircle2 className="w-4 h-4 text-amber-700" />
							) : (
								<span className="tabular-nums">1.</span>
							)}
							Reason &amp; Notice
						</button>
						<div
							className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
								step === 2
									? "border-brand_secondary text-stone-900"
									: "border-transparent text-stone-400"
							}`}
						>
							<span className="tabular-nums">2.</span>
							Mobile OTP
						</div>
					</div>
				</DialogHeader>

				<div className="px-6 py-5 space-y-4">
					{/* Step 1: Audit notice, optional dataset options, and required reason */}
					{step === 1 && (
						<>
							<div className="rounded-lg border border-amber-200/80 bg-amber-50 p-4 text-sm text-amber-900 space-y-1.5">
								<p className="font-semibold">Audit Log &amp; GDPR Notice</p>
								<p>
									This export contains personal member data. Your name, email, IP
									address, timestamp, stated reason, and OTP-verified mobile number
									will be permanently recorded in the audit logs. Store downloaded
									files securely and delete them once no longer needed.
								</p>
							</div>

							{children && <div className="space-y-3">{children}</div>}

							<div className="space-y-2">
								<div className="flex items-baseline justify-between gap-2">
									<Label htmlFor="export-reason" className="text-sm font-medium text-stone-900">
										Reason for downloading <span className="text-brand_secondary">*</span>
									</Label>
									<span className="text-sm text-stone-500 tabular-nums">
										{trimmedReasonLength}/{MAX_REASON_LENGTH}
									</span>
								</div>
								<Textarea
									id="export-reason"
									value={reason}
									onChange={(e) => {
										setReason(e.target.value);
										if (error) setError(null);
									}}
									maxLength={MAX_REASON_LENGTH}
									rows={3}
									placeholder="e.g., Preparing annual BRREG membership submission for 2025 verification..."
									className="bg-white border-stone-300 text-base text-stone-900 placeholder:text-stone-400 focus-visible:ring-brand_secondary/30 focus-visible:border-brand_secondary"
								/>
								<p className="text-sm text-stone-600">
									Minimum {MIN_REASON_LENGTH} characters. This reason is saved in the audit log.
								</p>
							</div>

							<label className="flex items-start gap-3 rounded-lg border border-stone-200 bg-white p-3.5 cursor-pointer hover:bg-amber-50/35 transition-colors">
								<input
									type="checkbox"
									checked={acknowledged}
									onChange={(e) => {
										setAcknowledged(e.target.checked);
										if (error) setError(null);
									}}
									className="mt-0.5 h-4 w-4 accent-[#CC0000] rounded border-stone-300 shrink-0"
								/>
								<span className="text-sm text-stone-700 leading-snug">
									I understand this download will be recorded in the audit logs and
									will handle all member data strictly in accordance with GDPR.
								</span>
							</label>

							{error && (
								<div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
									<AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
									<span>{error}</span>
								</div>
							)}

							<div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
								<Button
									type="button"
									variant="outline"
									onClick={() => onOpenChange(false)}
									className="h-11 border-stone-300 text-stone-700 hover:bg-stone-100"
								>
									Cancel
								</Button>
								<Button
									type="button"
									onClick={handleConfirmReason}
									disabled={!isReasonValid || !acknowledged}
									className="h-12 bg-brand_secondary hover:bg-red-800 text-white font-semibold px-5"
								>
									Confirm &amp; Continue
								</Button>
							</div>
						</>
					)}

					{/* Step 2: Enter registered mobile number -> Send OTP -> Verify */}
					{step === 2 && (
						<form onSubmit={handleVerifyAndDownload} className="space-y-4">
							{statusLoading ? (
								<div className="flex items-center justify-center gap-2 py-8 text-sm text-stone-600">
									<Loader2 className="w-4 h-4 animate-spin" />
									Checking registered mobile number...
								</div>
							) : hasRegisteredPhone === false ? (
								<div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
									<p className="font-semibold flex items-center gap-2">
										<AlertCircle className="w-4 h-4 shrink-0" />
										No Registered Mobile Number Found
									</p>
									<p>
										To prevent unauthorized downloads, SMS verification codes can
										only be sent to the Norwegian mobile number registered on your
										admin account. Please add your mobile number under{" "}
										<strong>Dashboard → Users</strong> (or your member profile) and
										try again.
									</p>
								</div>
							) : (
								<>
									<div className="rounded-lg border border-stone-200 bg-stone-100/70 p-3.5 text-sm text-stone-700">
										<div className="flex items-center gap-2 font-medium text-stone-900 mb-1">
											<Smartphone className="w-4 h-4 text-stone-600" />
											Verify Your Registered Mobile Number
										</div>
										<p>
											Enter your registered Norwegian mobile number (
											<span className="font-semibold text-stone-900 tabular-nums">
												{maskedPhone}
											</span>
											{phoneSource === "membership" ? ", from your member profile" : ""})
											to receive a 4-digit SMS verification code.
										</p>
									</div>

									<div className="space-y-2">
										<Label htmlFor="export-phone" className="text-sm font-medium text-stone-900">
											Mobile Number <span className="text-brand_secondary">*</span>
										</Label>
										<div className="flex gap-2">
											<Input
												id="export-phone"
												type="tel"
												inputMode="tel"
												value={phone}
												onChange={(e) => {
													setPhone(e.target.value);
													if (error) setError(null);
												}}
												disabled={isBusy}
												placeholder="e.g. 91234567"
												className="h-11 bg-white border-stone-300 text-base tabular-nums text-stone-900 flex-1"
											/>
											<Button
												type="button"
												variant={otpSent ? "outline" : "default"}
												onClick={handleSendOtp}
												disabled={isBusy || cooldown > 0 || phone.replace(/\D/g, "").length < 8}
												className={`h-11 px-4 shrink-0 ${
													otpSent
														? "border-stone-300 text-stone-800 hover:bg-stone-100"
														: "bg-brand_secondary hover:bg-red-800 text-white"
												}`}
											>
												{sendingOtp ? (
													<>
														<Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
														Sending
													</>
												) : cooldown > 0 ? (
													<span className="tabular-nums">Resend ({cooldown}s)</span>
												) : otpSent ? (
													"Resend OTP"
												) : (
													"Send OTP"
												)}
											</Button>
										</div>
									</div>

									{infoMessage && (
										<div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
											{infoMessage}
										</div>
									)}

									{otpSent && (
										<div className="space-y-2">
											<Label htmlFor="export-otp-code" className="text-sm font-medium text-stone-900">
												4-Digit Verification Code <span className="text-brand_secondary">*</span>
											</Label>
											<Input
												id="export-otp-code"
												type="text"
												inputMode="numeric"
												autoComplete="one-time-code"
												maxLength={4}
												value={otpCode}
												onChange={(e) => {
													const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
													setOtpCode(digits);
													if (error) setError(null);
												}}
												disabled={isBusy}
												placeholder="0000"
												className="h-12 bg-white border-stone-300 text-center text-xl font-semibold tracking-[0.4em] tabular-nums text-stone-900"
											/>
											<p className="text-sm text-stone-600">
												The code expires in 5 minutes and can only be used once.
											</p>
										</div>
									)}
								</>
							)}

							{error && (
								<div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
									<AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
									<span>{error}</span>
								</div>
							)}

							<div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
								<Button
									type="button"
									variant="outline"
									onClick={() => {
										setStep(1);
										setError(null);
									}}
									disabled={isBusy}
									className="h-11 border-stone-300 text-stone-700 hover:bg-stone-100"
								>
									<ArrowLeft className="w-4 h-4 mr-1.5" />
									Back
								</Button>
								{hasRegisteredPhone !== false && (
									<Button
										type="submit"
										disabled={isBusy || !otpSent || !/^\d{4}$/.test(otpCode.trim())}
										className="h-12 bg-brand_secondary hover:bg-red-800 text-white font-semibold px-5"
									>
										{verifyingOtp ? (
											<>
												<Loader2 className="w-4 h-4 mr-2 animate-spin" />
												Verifying...
											</>
										) : (
											confirmButtonLabel
										)}
									</Button>
								)}
							</div>
						</form>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
