"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import EventRegistrationFlow from "@/components/EventRegistrationFlow";
import SectionHeader from "@/components/SectionHeader";
import { toast } from "react-hot-toast";
import QRCode from "qrcode";
import Image from "next/image";
import { CalendarPlus, Check, Copy, ExternalLink, Globe, MapPin, Video } from "lucide-react";
import { buildEventIcs } from "@/lib/calendar";
import {
	EventMode,
	getEventFormatLabel,
	getSafeMeetingLink,
	hasOnlineAccess,
	isOnlineOnlyEvent,
	normalizeEventMode,
} from "@/lib/eventFormat";

interface PopulatedEventInfo {
	_id: string;
	eventname: string;
	eventdate?: string;
	eventtime?: string;
	eventvenue?: string;
	eventMode?: EventMode;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
}

interface RegistrationData {
	_id?: string;
	registrationId?: string;
	checkInToken?: string;
	emailSent?: boolean;
	eventId: string | PopulatedEventInfo;
	name: string;
	email: string;
	attendeeCount: number;
	registrationType: string;
	paymentAmount?: number;
	donationAmount?: number;
}

export default function RegisterPage() {
	const t = useTranslations("registration");
	const locale = useLocale();
	const searchParams = useSearchParams();
	const eventId = searchParams.get("eventId");
	const [isCompleted, setIsCompleted] = useState(false);
	const [registrationData, setRegistrationData] = useState<RegistrationData | null>(null);
	const [qrCodeUrl, setQrCodeUrl] = useState("");
	const [copiedLink, setCopiedLink] = useState(false);

	const eventInfo: PopulatedEventInfo | null =
		registrationData && typeof registrationData.eventId === "object" && registrationData.eventId !== null
			? registrationData.eventId
			: null;
	const eventMode = normalizeEventMode(eventInfo?.eventMode);
	const onlineOnly = isOnlineOnlyEvent(eventInfo);
	const hasOnline = hasOnlineAccess(eventInfo);
	const safeMeetingLink = getSafeMeetingLink(eventInfo);
	const trackedJoinUrl =
		hasOnline && safeMeetingLink && eventInfo?._id
			? `${typeof window !== "undefined" ? window.location.origin : ""}/${locale}/events/${encodeURIComponent(eventInfo._id)}/join${
					registrationData?.registrationId && registrationData?.checkInToken
						? `?reg=${encodeURIComponent(registrationData.registrationId)}&t=${encodeURIComponent(registrationData.checkInToken)}`
						: ""
				}`
			: "";
	const formatLabel = getEventFormatLabel(eventInfo);

	// Generate QR code only for physical and hybrid events
	useEffect(() => {
		if (isCompleted && registrationData && !onlineOnly) {
			generateQRCode();
		} else {
			setQrCodeUrl("");
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isCompleted, registrationData, onlineOnly]);

	const generateQRCode = async () => {
		try {
			const regId =
				registrationData?.registrationId ||
				(registrationData?._id ? `REG_${registrationData._id.toString().slice(-8)}` : "");
			const resolvedEventId =
				typeof registrationData?.eventId === "object"
					? registrationData.eventId?._id
					: registrationData?.eventId;

			if (!regId) return;

			// Safe PII-free event pass QR payload
			const qrString = registrationData?.checkInToken
				? JSON.stringify({
						type: "event_pass",
						registrationId: regId,
						eventId: resolvedEventId || "",
						token: registrationData.checkInToken,
					})
				: regId;

			const qrCodeDataUrl = await QRCode.toDataURL(qrString, {
				width: 240,
				margin: 2,
				color: {
					dark: "#1c1917",
					light: "#FFFFFF",
				},
			});

			setQrCodeUrl(qrCodeDataUrl);
		} catch (error) {
			console.error("Error generating QR code:", error);
		}
	};

	const handleCopyMeetingLink = async () => {
		const linkToCopy = trackedJoinUrl || safeMeetingLink;
		if (!linkToCopy) return;
		try {
			await navigator.clipboard.writeText(linkToCopy);
			setCopiedLink(true);
			toast.success("Meeting link copied!");
			setTimeout(() => setCopiedLink(false), 2000);
		} catch {
			toast.error("Could not copy link");
		}
	};

	const handleDownloadCalendarInvite = () => {
		if (!eventInfo?.eventdate) return;
		const ics = buildEventIcs({
			id: eventInfo._id,
			title: eventInfo.eventname,
			date: eventInfo.eventdate,
			time: eventInfo.eventtime,
			eventMode,
			venue: eventInfo.eventvenue,
			onlineMeetingLink: trackedJoinUrl || safeMeetingLink || undefined,
			onlinePlatform: eventInfo.onlinePlatform,
			registrationId: registrationData?.registrationId,
		});
		const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `event-${registrationData?.registrationId || eventInfo._id}.ics`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	};

	const handleRegistrationComplete = (registration: RegistrationData) => {
		setRegistrationData(registration);
		setIsCompleted(true);
		toast.success("Registration completed successfully!");
	};

	const handleCancel = () => {
		window.history.back();
	};

	return (
		<div className="min-h-screen bg-stone-50/70 py-4 px-3 sm:py-8 sm:px-6 lg:py-12 lg:px-8">
			<div className="max-w-4xl mx-auto">
				{isCompleted ? (
					<div className="bg-white rounded-xl shadow-sm border border-stone-200 p-4 sm:p-8 text-center">
						<div className="w-14 h-14 sm:w-20 sm:h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-6">
							<svg className="w-7 h-7 sm:w-10 sm:h-10 text-emerald-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
							</svg>
						</div>
						<h1 className="text-xl sm:text-3xl font-bold text-stone-900 mb-2 sm:mb-4">
							Registration Successful!
						</h1>
						<p className="text-stone-600 mb-4 sm:mb-8 text-sm sm:text-base">
							{registrationData?.emailSent
								? onlineOnly
									? `Thank you for registering. We have sent your confirmation email with the online meeting link and calendar invite to ${registrationData.email}.`
									: eventMode === "hybrid"
										? `Thank you for registering. We have sent your QR pass, online meeting link, and calendar invite to ${registrationData.email}.`
										: `Thank you for registering. We have sent a confirmation email with your QR pass and calendar invite to ${registrationData.email}.`
								: onlineOnly
									? "Thank you for registering. Save the online meeting link below to join when the event starts."
									: "Thank you for registering. Please save or download your check-in QR pass below."}
						</p>

						{/* Online Meeting Access Box */}
						{hasOnline && safeMeetingLink && (
							<div className="bg-amber-50/50 border border-amber-200/80 rounded-lg p-4 sm:p-6 mb-4 sm:mb-8 text-center">
								<div className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-900 mb-2">
									{onlineOnly ? <Video className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
									<span>{onlineOnly ? `Online Event Link` : `Join Online`}{eventInfo?.onlinePlatform ? ` · ${eventInfo.onlinePlatform}` : ""}</span>
								</div>
								<p className="text-sm text-stone-600 mb-4">
									Use this link to join at the scheduled date and time.
								</p>
								<div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
									<a
										href={trackedJoinUrl || safeMeetingLink}
										target="_blank"
										rel="noopener noreferrer"
										className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-brand_secondary text-white hover:bg-red-800 text-base font-medium transition-colors"
									>
										<ExternalLink className="w-4 h-4" />
										Join Online Meeting
									</a>
									<button
										type="button"
										onClick={handleCopyMeetingLink}
										className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 text-sm font-medium transition-colors"
									>
										{copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
										{copiedLink ? "Copied" : "Copy Link"}
									</button>
								</div>
								<p className="mt-3 text-xs text-stone-500 break-all">{trackedJoinUrl || safeMeetingLink}</p>
							</div>
						)}

						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-6 mb-4 sm:mb-8 text-left">
							<h3 className="text-base sm:text-lg font-semibold text-stone-900 mb-3 sm:mb-4">Registration Details</h3>
							<div className="space-y-2">
								<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
									<span className="text-stone-600 text-sm">Registration ID:</span>
									<span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">
										{registrationData?.registrationId ||
											(registrationData?._id ? `REG_${registrationData._id.toString().slice(-8)}` : "N/A")}
									</span>
								</div>
								<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
									<span className="text-stone-600 text-sm">Event:</span>
									<span className="font-medium text-sm sm:text-base sm:text-right text-stone-900">
										{eventInfo?.eventname || "Event"}
									</span>
								</div>
								<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
									<span className="text-stone-600 text-sm">Format:</span>
									<span className="font-medium text-sm sm:text-base sm:text-right text-stone-900 inline-flex items-center sm:justify-end gap-1.5">
										{onlineOnly ? (
											<Video className="w-4 h-4 text-amber-700" />
										) : eventMode === "hybrid" ? (
											<Globe className="w-4 h-4 text-stone-600" />
										) : (
											<MapPin className="w-4 h-4 text-stone-400" />
										)}
										{formatLabel}
									</span>
								</div>
								{!onlineOnly && eventInfo?.eventvenue && (
									<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
										<span className="text-stone-600 text-sm">Venue:</span>
										<span className="font-medium text-sm sm:text-base sm:text-right text-stone-900">
											{eventInfo.eventvenue}
										</span>
									</div>
								)}
								<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
									<span className="text-stone-600 text-sm">Attendees:</span>
									<span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">{registrationData?.attendeeCount || 1}</span>
								</div>
								{(registrationData?.donationAmount || 0) > 0 && (
									<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
										<span className="text-stone-600 text-sm">Donation:</span>
										<span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-emerald-700">kr{registrationData?.donationAmount}</span>
									</div>
								)}
								<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
									<span className="text-stone-600 text-sm">Total Amount:</span>
									<span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">
										kr{(registrationData?.paymentAmount || 0) + (registrationData?.donationAmount || 0)}
									</span>
								</div>
							</div>
						</div>

						{/* QR Code Section — only for physical and hybrid events */}
						{!onlineOnly && qrCodeUrl && (
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-6 mb-4 sm:mb-8 text-center">
								<h3 className="text-base sm:text-lg font-semibold text-stone-900 mb-2 sm:mb-4">
									{eventMode === "hybrid" ? "In-Person Check-in QR Code" : "Check-in QR Code"}
								</h3>
								<span className="text-sm text-stone-600 mb-3 sm:mb-4 block">
									Scan this QR code at the event venue for quick check-in
								</span>
								<div className="flex justify-center mb-3 sm:mb-4">
									<div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-stone-200">
										<Image
											src={qrCodeUrl}
											alt="Registration QR Code"
											width={192}
											height={192}
											className="w-36 h-36 sm:w-48 sm:h-48"
										/>
									</div>
								</div>
								<div className="mb-3">
									<a
										href={qrCodeUrl}
										download={`event-pass-${registrationData?.registrationId || "ticket"}.png`}
										className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-800 hover:bg-stone-100 transition-colors"
									>
										Download QR Pass
									</a>
								</div>
								<p className="text-sm text-stone-500 px-2">
									Save this QR code or take a screenshot for easy access at the event
								</p>
							</div>
						)}

						<div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
							{eventInfo?.eventdate && (
								<button
									type="button"
									onClick={handleDownloadCalendarInvite}
									className="w-full sm:w-auto h-11 inline-flex items-center justify-center gap-2 border border-stone-300 bg-white text-stone-800 px-5 rounded-lg hover:bg-stone-100 transition-colors text-base font-medium"
								>
									<CalendarPlus className="w-4 h-4" />
									Add to Calendar (.ics)
								</button>
							)}
							<button
								onClick={() => (window.location.href = `/${locale}/events`)}
								className="w-full sm:w-auto h-11 bg-brand_secondary text-white px-5 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
							>
								{t("browse_more_events")}
							</button>
							<button
								onClick={() => (window.location.href = `/${locale}/dashboard`)}
								className="w-full sm:w-auto h-11 bg-stone-800 text-white px-5 rounded-lg hover:bg-stone-900 transition-colors text-base font-medium"
							>
								{t("go_to_dashboard")}
							</button>
						</div>
					</div>
				) : (
					<>
						<div className="container mx-auto px-4 max-w-7xl mt-4 sm:mt-8">
							<header className="text-center mb-6 md:mb-8">
								<SectionHeader heading={t("title")} subtitle={t("subtitle")} />
							</header>
						</div>

						{eventId ? (
							<EventRegistrationFlow
								eventId={eventId}
								onRegistrationComplete={handleRegistrationComplete}
								onCancel={handleCancel}
							/>
						) : (
							<div className="bg-white border border-stone-200 p-4 sm:p-8 rounded-xl shadow-sm text-center">
								<h2 className="text-lg sm:text-xl font-semibold text-stone-900 mb-2 sm:mb-4">{t("no_event_selected")}</h2>
								<p className="text-stone-600 mb-4 sm:mb-6 text-sm sm:text-base">
									{t("no_event_desc")}
								</p>
								<button
									onClick={() => (window.location.href = `/${locale}/events`)}
									className="h-11 bg-brand_secondary text-white px-6 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
								>
									{t("browse_events")}
								</button>
							</div>
						)}
					</>
				)}
			</div>
		</div>
	);
}
