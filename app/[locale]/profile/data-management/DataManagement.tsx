"use client";

import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Mail, MailMinus, ShieldAlert, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { useParams, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { clearCachedMemberCard } from "@/lib/pwaMemberCardCache";
import { Membership } from "@/types";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { OTPModal } from "@/components/membership/OTPModal";
import { maskPhoneNumber } from "@/lib/phone";
import Link from "next/link";
import { getDashboardLandingPath, isDashboardStaff } from "@/lib/roles";

export default function DataManagement() {
	const router = useRouter();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { data: session, status } = useSession();
	const [membershipData, setMembershipData] = useState<Membership | null>(null);
	const [, setProfilePhoto] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);

	const [isDownloading, setIsDownloading] = useState(false);
	const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
	const [isSubscribing, setIsSubscribing] = useState(false);
	const [showUnsubscribeDialog, setShowUnsubscribeDialog] = useState(false);
	const [isUnsubscribing, setIsUnsubscribing] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [isAccountDeleted, setIsAccountDeleted] = useState(false);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);

	// OTP verification state for account deletion / membership opt-out
	const [showOtpModal, setShowOtpModal] = useState(false);
	const [otpCode, setOtpCode] = useState("");
	const [otpSent, setOtpSent] = useState(false);
	const [otpSending, setOtpSending] = useState(false);
	const [otpError, setOtpError] = useState("");
	const [countdown, setCountdown] = useState(0);
	const [serverMaskedPhone, setServerMaskedPhone] = useState("");

	const checkSubscriptionStatus = useCallback(async () => {
		try {
			const response = await fetch("/api/user/unsubscribe", {
				method: "GET",
			});

			if (response.ok) {
				const data = await response.json();
				setIsSubscribed(data.isSubscribed);
			}
		} catch (error) {
			console.error("Error checking subscription status:", error);
		}
	}, []);

	useEffect(() => {
		if (countdown <= 0) return;
		const interval = setInterval(() => {
			setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
		}, 1000);
		return () => clearInterval(interval);
	}, [countdown]);

	useEffect(() => {
		if (status === "unauthenticated") {
			router.push("/en/login");
			return;
		}

		// Redirect dashboard staff users to their dashboard landing page
		if (isDashboardStaff(session?.user?.role)) {
			router.push(getDashboardLandingPath(session?.user?.role, "en"));
			return;
		}

		// Fetch membership data including profile photo and registered mobile number
		if (session?.user?.email) {
			fetch(`/api/membership?email=${encodeURIComponent(session.user.email)}&portal=1`)
				.then((res) => res.json())
				.then((data) => {
					if (Array.isArray(data) && data.length > 0) {
						setMembershipData(data[0]);
						// Set profile photo from membership data
						if (data[0].profilePhoto) {
							setProfilePhoto(data[0].profilePhoto);
						}
					}
					setLoading(false);
				})
				.catch(() => setLoading(false));

			// Check subscription status
			checkSubscriptionStatus();
		} else {
			setLoading(false);
		}

		// Fallback timeout to ensure loading state resolves even if API hangs
		const loadingTimeout = setTimeout(() => {
			setLoading(false);
		}, 5000); // 5 second timeout

		return () => clearTimeout(loadingTimeout);
	}, [status, session?.user?.email, router, session?.user?.role, checkSubscriptionStatus]);

	const registeredPhone = membershipData?.phone?.trim() || "";
	const displayMaskedPhone = serverMaskedPhone || maskPhoneNumber(registeredPhone) || "your registered mobile";

	const sendDeleteAccountOtp = async () => {
		setOtpSending(true);
		setOtpError("");

		try {
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 15000);

			const response = await fetch("/api/user/delete-account/send-otp", {
				method: "POST",
				signal: controller.signal,
			});

			clearTimeout(timeoutId);

			const data = await response.json();
			if (!response.ok) {
				throw new Error(data.error || "Failed to send verification code");
			}

			if (data.maskedPhone) {
				setServerMaskedPhone(data.maskedPhone);
			}
			setOtpSent(true);
			setOtpError("");
			setCountdown(120);
		} catch (error) {
			setOtpSent(false);
			if (error instanceof Error && error.name === "AbortError") {
				setOtpError("Request timed out. Please try again.");
			} else {
				setOtpError(error instanceof Error ? error.message : "Failed to send verification code");
			}
		} finally {
			setOtpSending(false);
		}
	};

	const handleProceedToOtp = async () => {
		setShowDeleteDialog(false);
		setOtpCode("");
		setOtpSent(false);
		setOtpError("");
		setCountdown(0);
		setShowOtpModal(true);
		await sendDeleteAccountOtp();
	};

	const handleResendOtp = async () => {
		setOtpSent(false);
		setOtpCode("");
		setOtpError("");
		setCountdown(0);
		await sendDeleteAccountOtp();
	};

	const handleCloseOtpModal = () => {
		if (isDeleting) return;
		setShowOtpModal(false);
		setOtpCode("");
		setOtpError("");
		setCountdown(0);
	};

	const handleOtpChange = (value: string) => {
		setOtpCode(value);
		setOtpError("");
	};

	const handleVerifyAndDeleteAccount = async (codeOverride?: string) => {
		const code = (typeof codeOverride === "string" ? codeOverride : otpCode).trim();
		if (isDeleting || isAccountDeleted) return;

		if (!/^\d{4}$/.test(code)) {
			setOtpError("Please enter the 4-digit verification code");
			return;
		}

		setIsDeleting(true);
		setOtpError("");

		try {
			const response = await fetch("/api/user/delete-account", {
				method: "DELETE",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					email: session?.user?.email,
					otpCode: code,
				}),
			});

			const data = await response.json().catch(() => ({}));

			if (!response.ok) {
				setOtpError(data.error || "Invalid or expired verification code. Please try again.");
				return;
			}

			setIsAccountDeleted(true);
			setShowOtpModal(false);
			setOtpCode("");
			setCountdown(0);

			// Send notification email without failing deletion if email delivery errors
			try {
				const resolvedName =
					session?.user?.fullName ||
					[membershipData?.firstName, membershipData?.middleName, membershipData?.lastName].filter(Boolean).join(" ") ||
					"Member";

				await fetch("/api/email/account-deletion-notification", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						email: session?.user?.email,
						fullName: resolvedName,
					}),
				});
			} catch (emailError) {
				console.error("Failed to send account deletion notification email:", emailError);
			}

			// Create detailed success message
			let description = "Your membership has been opted out and your account has been permanently deleted. You will be redirected to the home page.";

			if (data.deletedDataSummary) {
				const summary = data.deletedDataSummary;
				const deletedItems = [];
				if (summary.donations > 0) deletedItems.push(`${summary.donations} donation(s)`);
				if (summary.eventRegistrations > 0) deletedItems.push(`${summary.eventRegistrations} event registration(s)`);
				if (summary.messages > 0) deletedItems.push(`${summary.messages} message(s)`);
				if (summary.orders > 0) deletedItems.push(`${summary.orders} order(s)`);
				if (summary.attendance > 0) deletedItems.push(`${summary.attendance} attendance record(s)`);

				if (deletedItems.length > 0) {
					description += ` Also deleted: ${deletedItems.join(", ")}.`;
				}
			}

			toast({
				title: "Account Deleted",
				description: description,
			});

			// Sign out and redirect to home
			clearCachedMemberCard();
			setTimeout(() => {
				signOut({ callbackUrl: "/" });
			}, 3000);
		} catch (error) {
			console.error("Delete account error:", error);
			setOtpError("Failed to delete account. Please try again.");
			toast({
				title: "Error",
				description: "Failed to delete account. Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsDeleting(false);
		}
	};

	const handleDownloadData = async () => {
		setIsDownloading(true);
		try {
			const response = await fetch("/api/user/download-data", {
				method: "GET",
			});

			if (response.ok) {
				const blob = await response.blob();
				const url = window.URL.createObjectURL(blob);
				const a = document.createElement("a");
				a.style.display = "none";
				a.href = url;
				const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
				a.download = `my-data_${timestamp}.csv`;
				document.body.appendChild(a);
				a.click();
				window.URL.revokeObjectURL(url);
				document.body.removeChild(a);

				toast({
					title: "Success",
					description: "Your data has been downloaded successfully.",
				});
			} else {
				throw new Error("Failed to download data");
			}
		} catch (error) {
			console.error("Download data error:", error);
			toast({
				title: "Error",
				description: "Failed to download your data. Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsDownloading(false);
		}
	};

	const handleSubscribe = async () => {
		setIsSubscribing(true);
		try {
			const response = await fetch("/api/user/subscribe", {
				method: "POST",
			});

			if (response.ok) {
				const data = await response.json();
				setIsSubscribed(true);
				toast({
					title: "Subscribed",
					description: data.message,
				});
			} else {
				throw new Error("Failed to subscribe");
			}
		} catch (error) {
			console.error("Subscribe error:", error);
			toast({
				title: "Error",
				description: "Failed to subscribe to newsletter. Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsSubscribing(false);
		}
	};

	const handleUnsubscribe = async () => {
		setIsUnsubscribing(true);
		try {
			const response = await fetch("/api/user/unsubscribe", {
				method: "POST",
			});

			if (response.ok) {
				const data = await response.json();
				setIsSubscribed(false);
				toast({
					title: "Unsubscribed",
					description: data.message,
				});
			} else {
				throw new Error("Failed to unsubscribe");
			}
		} catch (error) {
			console.error("Unsubscribe error:", error);
			toast({
				title: "Error",
				description: "Failed to unsubscribe from newsletter. Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsUnsubscribing(false);
			setShowUnsubscribeDialog(false);
		}
	};

	return (
		<>
			<Card className="mt-2 md:mt-6 shadow-sm border-0">
				<CardHeader>
					<CardTitle className="flex items-center text-2xl">
						<Download className="w-6 h-6 mr-2 text-blue-600" />
						Data Management
					</CardTitle>
				</CardHeader>
				<CardContent className="px-4 md:px-0">
					<div className="space-y-3 md:space-y-4">
						<div className="flex flex-col md:flex-row md:items-center md:justify-between p-4 bg-gray-50 rounded-lg gap-3">
							<div className="flex-1">
								<h3 className="font-semibold text-gray-900 mb-1">Download Your Data</h3>
								<p className="text-sm text-gray-600">Export all your personal data in CSV format</p>
							</div>
							<Button onClick={handleDownloadData} disabled={isDownloading} variant="outline" className="flex items-center gap-2">
								<Download className="w-4 h-4" />
								{isDownloading ? "Downloading..." : "Download CSV"}
							</Button>
						</div>

						<div className="flex flex-col md:flex-row md:items-center md:justify-between p-4 bg-gray-50 rounded-lg gap-3">
							<div className="flex-1">
								<h3 className="font-semibold text-gray-900 mb-1">Email Subscription</h3>
								<p className="text-sm text-gray-600">{isSubscribed === null ? "Checking..." : isSubscribed ? "You are subscribed to our newsletter" : "You are not subscribed to our newsletter"}</p>
							</div>
							{isSubscribed ? (
								<Button onClick={() => setShowUnsubscribeDialog(true)} disabled={isUnsubscribing} variant="outline" className="flex items-center gap-2 text-orange-600 hover:text-orange-700">
									<MailMinus className="w-4 h-4" />
									{isUnsubscribing ? "Unsubscribing..." : "Unsubscribe"}
								</Button>
							) : (
								<Button onClick={handleSubscribe} disabled={isSubscribing || isSubscribed === null} variant="outline" className="flex items-center gap-2 text-green-600 hover:text-green-700">
									<Mail className="w-4 h-4" />
									{isSubscribing ? "Subscribing..." : "Subscribe"}
								</Button>
							)}
						</div>

						<div className="flex flex-col md:flex-row md:items-center md:justify-between p-4 bg-red-50 rounded-lg border border-red-200 gap-3">
							<div className="flex-1">
								<h3 className="font-semibold text-red-600 mb-1">Delete Account / Opt Out of Membership</h3>
								<p className="text-sm text-red-600">Opt out of organization membership and permanently delete your account and all data (requires mobile OTP verification)</p>
							</div>
							<Button onClick={() => setShowDeleteDialog(true)} disabled={isDeleting || isAccountDeleted} variant="destructive" className="flex items-center gap-2">
								<Trash2 className="w-4 h-4" />
								{isDeleting ? "Deleting..." : "Delete Account"}
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Delete Account Confirmation Dialog (Step 1: Consequences & OTP Notice) */}
			<AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="flex items-center gap-2 text-red-600">
							<ShieldAlert className="w-5 h-5" />
							Delete Account & Opt Out of Membership
						</AlertDialogTitle>
						<AlertDialogDescription asChild>
							<div className="space-y-3 text-sm text-muted-foreground">
								<p>
									Are you sure you want to opt out of your membership and delete your account? This action is <strong>permanent and cannot be undone</strong>.
								</p>
								<p>
									All your data—including profile information, membership details, donations, event registrations, messages, orders, and attendance history—will be permanently removed from our database.
								</p>
								{registeredPhone ? (
									<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 text-xs sm:text-sm">
										To confirm deletion, a 4-digit OTP verification code will be sent via SMS to your registered mobile number (<strong className="whitespace-nowrap">{displayMaskedPhone}</strong>).
									</div>
								) : !loading ? (
									<div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800 text-xs sm:text-sm">
										No registered mobile number was found on your profile. Please add a valid Norwegian mobile number in{" "}
										<Link href={`/${locale}/profile/update`} className="font-semibold underline hover:text-red-900">
											Update Profile
										</Link>{" "}
										before deleting your account.
									</div>
								) : null}
							</div>
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<Button onClick={() => setShowDeleteDialog(false)} variant="outline" className="mr-2" disabled={otpSending || isDeleting}>
							Cancel
						</Button>
						<Button onClick={handleProceedToOtp} className="bg-red-600 hover:bg-red-700 text-white" disabled={loading || !registeredPhone || otpSending || isDeleting || isAccountDeleted}>
							{otpSending ? "Sending OTP..." : "Continue & Send OTP"}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Step 2: Mobile OTP Verification Modal */}
			<OTPModal
				show={showOtpModal}
				phone={registeredPhone}
				displayPhone={displayMaskedPhone}
				otpCode={otpCode}
				otpSent={otpSent}
				otpSending={otpSending}
				otpError={otpError}
				verifying={isDeleting}
				countdown={countdown}
				onOtpChange={handleOtpChange}
				onVerify={handleVerifyAndDeleteAccount}
				onResend={handleResendOtp}
				onClose={handleCloseOtpModal}
				variant="danger"
				subtitle="Account Deletion Verification"
				title="Verify your registered mobile"
				description="Once verified, your membership opt-out and permanent account deletion will be completed immediately."
				submitLabel="Verify & Delete Account"
				verifyingLabel="Verifying & Deleting..."
				backLabel="Cancel"
			/>

			{/* Unsubscribe Confirmation Dialog */}
			<AlertDialog open={showUnsubscribeDialog} onOpenChange={setShowUnsubscribeDialog}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="text-orange-600">Unsubscribe from Newsletter</AlertDialogTitle>
						<AlertDialogDescription>Are you sure you want to unsubscribe from our newsletter? You will no longer receive email updates about events, news, and announcements. You can always subscribe again later through the contact form.</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<Button onClick={() => setShowUnsubscribeDialog(false)} variant="outline" className="mr-2" disabled={isUnsubscribing}>
							Cancel
						</Button>
						<Button onClick={handleUnsubscribe} className="bg-orange-600 hover:bg-orange-700 text-white" disabled={isUnsubscribing}>
							{isUnsubscribing ? "Unsubscribing..." : "Unsubscribe"}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
