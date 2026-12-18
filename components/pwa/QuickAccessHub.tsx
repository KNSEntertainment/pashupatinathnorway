"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
	ArrowRight,
	Bell,
	Calendar,
	CalendarCheck,
	CreditCard,
	Heart,
	LogIn,
	Mail,
	User,
	UserCheck,
	Wifi,
	WifiOff,
} from "lucide-react";
import MemberIDCard from "@/components/MemberIDCard";
import PwaInstallBanner from "@/components/pwa/PwaInstallBanner";
import { usePwa } from "@/components/pwa/PwaProvider";
import { useMembershipData } from "@/hooks/useMembershipData";
import {
	CachedMemberCardSnapshot,
	CachedTempleSettings,
	clearCachedMemberCard,
	getCachedMemberCard,
	saveCachedMemberCard,
} from "@/lib/pwaMemberCardCache";

export interface QuickNoticeSummary {
	_id: string;
	noticetitle: string;
	noticedate: string;
	noticetime?: string;
}

export interface QuickEventSummary {
	_id: string;
	eventname: string;
	eventdate: string;
	eventtime?: string;
	eventvenue?: string;
	eventMode?: string;
	onlinePlatform?: string;
}

interface QuickAccessHubProps {
	notices: QuickNoticeSummary[];
	events: QuickEventSummary[];
}

function resolveMemberFullName(
	sessionFullName?: string | null,
	member?: { firstName?: string; middleName?: string; lastName?: string } | null,
): string {
	if (sessionFullName) return sessionFullName;
	if (!member) return "";
	return [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");
}

export default function QuickAccessHub({ notices, events }: QuickAccessHubProps) {
	const t = useTranslations("pwa");
	const { data: session, status } = useSession();
	const { isOnline } = usePwa();
	const { membershipData, isPujari } = useMembershipData();

	const [cachedCard, setCachedCard] = useState<CachedMemberCardSnapshot | null>(null);
	const [profilePhoto, setProfilePhoto] = useState<string>("");
	const [settings, setSettings] = useState<CachedTempleSettings[] | undefined>(undefined);
	const [showCardInline, setShowCardInline] = useState<boolean>(false);

	// Load any previously saved offline ID card on mount
	useEffect(() => {
		setCachedCard(getCachedMemberCard());
	}, []);

	// Keep offline cache synchronized with authenticated session state
	useEffect(() => {
		if (status === "unauthenticated" && isOnline) {
			clearCachedMemberCard();
			setCachedCard(null);
		}
	}, [status, isOnline]);

	// Fetch profile photo & settings when signed in online so the inline ID card is complete & cached
	useEffect(() => {
		if (status !== "authenticated" || !session?.user?.email || !isOnline) return;

		let active = true;
		Promise.all([
			fetch(`/api/users/profile-photo?email=${encodeURIComponent(session.user.email)}`)
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null),
			fetch("/api/settings")
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null),
		]).then(([photoRes, settingsRes]) => {
			if (!active) return;
			if (photoRes?.profilePhoto) {
				setProfilePhoto(String(photoRes.profilePhoto));
			}
			if (Array.isArray(settingsRes)) {
				setSettings(settingsRes as CachedTempleSettings[]);
			}
		});

		return () => {
			active = false;
		};
	}, [status, session?.user?.email, isOnline]);

	// Save approved member ID card snapshot whenever available
	useEffect(() => {
		if (status !== "authenticated" || !session?.user?.email) return;
		if (!membershipData || membershipData.membershipStatus !== "approved" || !membershipData._id) return;

		const memberPayload = {
			_id: String(membershipData._id),
			fullName: resolveMemberFullName(session.user.fullName, membershipData),
			email: session.user.email,
			phone: membershipData.phone,
			profilePhoto: profilePhoto || undefined,
			membershipType: membershipData.membershipType || "General",
			city: membershipData.city,
			membershipId: membershipData.membershipId,
			createdAt: String(membershipData.createdAt || new Date().toISOString()),
		};

		saveCachedMemberCard(memberPayload, settings);
		setCachedCard({
			memberData: memberPayload,
			settings,
			cachedAt: new Date().toISOString(),
		});
	}, [status, session?.user?.email, session?.user?.fullName, membershipData, profilePhoto, settings]);

	const liveApprovedMember =
		status === "authenticated" && membershipData && membershipData.membershipStatus === "approved" && membershipData._id
			? {
					_id: String(membershipData._id),
					fullName: resolveMemberFullName(session?.user?.fullName, membershipData),
					email: session?.user?.email || "",
					phone: membershipData.phone,
					profilePhoto: profilePhoto || undefined,
					membershipType: membershipData.membershipType || "General",
					city: membershipData.city,
					membershipId: membershipData.membershipId,
					createdAt: String(membershipData.createdAt || new Date().toISOString()),
				}
			: null;

	const displayCardMember = liveApprovedMember || cachedCard?.memberData || null;
	const displayCardSettings = liveApprovedMember ? settings : cachedCard?.settings;
	const isShowingOfflineCopy = !liveApprovedMember && Boolean(cachedCard);

	const formatDate = (iso: string) => {
		try {
			return new Date(iso).toLocaleDateString(undefined, {
				year: "numeric",
				month: "short",
				day: "numeric",
			});
		} catch {
			return iso;
		}
	};

	return (
		<div className="min-h-screen bg-stone-50/70 py-8 px-4 sm:px-6 pb-24 md:pb-12">
			<div className="max-w-5xl mx-auto space-y-6">
				{/* Header */}
				<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-6">
					<div>
						<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">{t("hub_title")}</h1>
						<div className="w-12 h-0.5 bg-amber-500/80 my-3" />
						<p className="text-base text-stone-600">{t("hub_subtitle")}</p>
					</div>

					<div
						className={`inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-md border text-sm font-medium ${
							isOnline
								? "bg-emerald-50 border-emerald-200 text-emerald-800"
								: "bg-amber-50 border-amber-200/80 text-amber-900"
						}`}
					>
						{isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
						<span>{isOnline ? t("status_online") : t("status_offline")}</span>
					</div>
				</div>

				{/* Install Prompt (hidden automatically if already installed or dismissed) */}
				<PwaInstallBanner />

				{/* Primary 2x2 Quick Actions */}
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
					{/* Book Puja or Hall */}
					<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-5 flex flex-col justify-between">
						<div>
							<div className="flex items-center justify-between mb-3">
								<span className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-brand_secondary">
									<CalendarCheck className="w-5 h-5" />
								</span>
							</div>
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("action_book_title")}</h2>
							<p className="text-sm text-stone-600 mt-1">{t("action_book_desc")}</p>
						</div>
						<div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
							<Link
								href="/booking"
								className="inline-flex items-center text-base font-medium text-brand_secondary hover:underline"
							>
								{t("nav_book")}
								<ArrowRight className="w-4 h-4 ml-1.5" />
							</Link>
							<Link href="/booking/cancel" className="text-sm text-stone-600 hover:text-stone-900 hover:underline">
								{t("action_cancel_link")}
							</Link>
						</div>
					</div>

					{/* Donate */}
					<Link
						href="/donate"
						className="bg-white border border-stone-200 rounded-xl shadow-sm p-5 flex flex-col justify-between hover:bg-stone-50/70 transition-colors"
					>
						<div>
							<div className="flex items-center justify-between mb-3">
								<span className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-brand_secondary">
									<Heart className="w-5 h-5" />
								</span>
							</div>
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("action_donate_title")}</h2>
							<p className="text-sm text-stone-600 mt-1">{t("action_donate_desc")}</p>
						</div>
						<div className="mt-4 pt-3 border-t border-stone-100 flex items-center text-base font-medium text-brand_secondary">
							{t("nav_donate")}
							<ArrowRight className="w-4 h-4 ml-1.5" />
						</div>
					</Link>

					{/* Notices */}
					<Link
						href="/notices"
						className="bg-white border border-stone-200 rounded-xl shadow-sm p-5 flex flex-col justify-between hover:bg-stone-50/70 transition-colors"
					>
						<div>
							<div className="flex items-center justify-between mb-3">
								<span className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-stone-800">
									<Bell className="w-5 h-5" />
								</span>
							</div>
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("action_notices_title")}</h2>
							<p className="text-sm text-stone-600 mt-1">{t("action_notices_desc")}</p>
						</div>
						<div className="mt-4 pt-3 border-t border-stone-100 flex items-center text-base font-medium text-stone-900">
							{t("nav_notices")}
							<ArrowRight className="w-4 h-4 ml-1.5" />
						</div>
					</Link>

					{/* Events & Festivals */}
					<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-5 flex flex-col justify-between">
						<div>
							<div className="flex items-center justify-between mb-3">
								<span className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-stone-800">
									<Calendar className="w-5 h-5" />
								</span>
							</div>
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("action_events_title")}</h2>
							<p className="text-sm text-stone-600 mt-1">{t("action_events_desc")}</p>
						</div>
						<div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
							<Link href="/events" className="inline-flex items-center text-base font-medium text-stone-900 hover:underline">
								{t("view_all")}
								<ArrowRight className="w-4 h-4 ml-1.5" />
							</Link>
							<Link href="/festivals" className="text-sm text-stone-600 hover:text-stone-900 hover:underline">
								Festivals
							</Link>
						</div>
					</div>
				</div>

				{/* Member Quick Pass & Offline ID Card */}
				<section id="id-card" className="bg-white border border-stone-200 rounded-xl shadow-sm p-5 sm:p-6 space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
						<div className="flex items-center gap-2.5">
							<CreditCard className="w-5 h-5 text-brand_secondary" />
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("member_section_title")}</h2>
						</div>

						{isShowingOfflineCopy && cachedCard && (
							<span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-amber-50 border border-amber-200/80 text-amber-900">
								{t("id_card_offline_badge")}
							</span>
						)}
					</div>

					{status === "authenticated" && session?.user ? (
						<div className="space-y-4">
							<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-stone-50/70 border border-stone-200 rounded-lg p-4">
								<div>
									<p className="text-sm text-stone-600">{t("member_signed_in_as")}</p>
									<p className="text-base font-semibold text-stone-900">
										{session.user.fullName || session.user.email}
									</p>
								</div>
								<div className="flex flex-wrap gap-2">
									<Link
										href="/profile"
										className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-sm font-medium text-stone-900"
									>
										<User className="w-4 h-4" />
										{t("member_open_profile")}
									</Link>
									<Link
										href="/profile/messages"
										className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-sm font-medium text-stone-900"
									>
										<Mail className="w-4 h-4" />
										{t("member_messages")}
									</Link>
									<Link
										href="/profile/my-events"
										className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-sm font-medium text-stone-900"
									>
										<Calendar className="w-4 h-4" />
										{t("member_my_events")}
									</Link>
									{isPujari && (
										<Link
											href="/profile/pujari-bookings"
											className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-amber-200/80 bg-amber-50 hover:bg-amber-100/70 text-sm font-medium text-amber-900"
										>
											<UserCheck className="w-4 h-4" />
											{t("member_pujari_portal")}
										</Link>
									)}
								</div>
							</div>

							{displayCardMember && (
								<div className="space-y-3">
									<div className="flex flex-wrap items-center justify-between gap-3">
										<button
											type="button"
											onClick={() => setShowCardInline((prev) => !prev)}
											className="inline-flex items-center justify-center h-11 px-5 rounded-md bg-brand_secondary hover:bg-brand_secondary/90 text-white text-base font-medium transition-colors"
										>
											<CreditCard className="w-4 h-4 mr-2" />
											{t("id_card_title")}
										</button>

										{isOnline && (
											<Link
												href="/profile/idcard"
												className="text-sm font-medium text-stone-700 hover:text-brand_secondary hover:underline"
											>
												{t("id_card_open_full")} →
											</Link>
										)}
									</div>

									{showCardInline && (
										<div className="pt-2 flex justify-center overflow-x-auto">
											<MemberIDCard memberData={displayCardMember} settings={displayCardSettings} />
										</div>
									)}
								</div>
							)}
						</div>
					) : displayCardMember ? (
						<div className="space-y-3">
							<p className="text-sm text-stone-600 tabular-nums">
								{t("id_card_last_synced")}: {cachedCard ? formatDate(cachedCard.cachedAt) : ""}
							</p>
							<div className="flex justify-center overflow-x-auto">
								<MemberIDCard memberData={displayCardMember} settings={displayCardSettings} />
							</div>
						</div>
					) : (
						<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-50/70 border border-stone-200 rounded-lg p-4">
							<p className="text-sm text-stone-600">
								{isOnline ? t("member_login_prompt") : t("id_card_unavailable_offline")}
							</p>
							{isOnline && (
								<div className="flex flex-wrap gap-3 shrink-0">
									<Link
										href="/login"
										className="inline-flex items-center justify-center h-11 px-5 rounded-md bg-brand_secondary hover:bg-brand_secondary/90 text-white text-base font-medium"
									>
										<LogIn className="w-4 h-4 mr-2" />
										{t("member_login_btn")}
									</Link>
									<Link
										href="/membership"
										className="inline-flex items-center justify-center h-11 px-5 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-stone-900 text-base font-medium"
									>
										{t("member_apply_btn")}
									</Link>
								</div>
							)}
						</div>
					)}
				</section>

				{/* Latest Notices & Upcoming Events */}
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					{/* Notices Preview */}
					<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-5">
						<div className="flex items-center justify-between pb-3 border-b border-stone-200">
							<h2 className="text-lg font-semibold text-stone-900">{t("latest_notices_title")}</h2>
							<Link href="/notices" className="text-sm font-medium text-brand_secondary hover:underline">
								{t("view_all")}
							</Link>
						</div>
						{notices.length === 0 ? (
							<p className="text-sm text-stone-600 py-4">{t("no_items")}</p>
						) : (
							<ul className="divide-y divide-stone-100">
								{notices.map((notice) => (
									<li key={notice._id} className="py-3">
										<Link href={`/notices?noticeId=${notice._id}`} className="block group">
											<p className="text-base font-medium text-stone-900 group-hover:text-brand_secondary line-clamp-1">
												{notice.noticetitle}
											</p>
											<p className="text-sm text-stone-600 mt-0.5 tabular-nums">
												{formatDate(notice.noticedate)}
												{notice.noticetime ? ` · ${notice.noticetime}` : ""}
											</p>
										</Link>
									</li>
								))}
							</ul>
						)}
					</div>

					{/* Upcoming Events Preview */}
					<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-5">
						<div className="flex items-center justify-between pb-3 border-b border-stone-200">
							<h2 className="text-lg font-semibold text-stone-900">{t("upcoming_events_title")}</h2>
							<Link href="/events" className="text-sm font-medium text-brand_secondary hover:underline">
								{t("view_all")}
							</Link>
						</div>
						{events.length === 0 ? (
							<p className="text-sm text-stone-600 py-4">{t("no_items")}</p>
						) : (
							<ul className="divide-y divide-stone-100">
								{events.map((eventItem) => (
									<li key={eventItem._id} className="py-3">
										<Link href={`/events/${eventItem._id}`} className="block group">
											<p className="text-base font-medium text-stone-900 group-hover:text-brand_secondary line-clamp-1">
												{eventItem.eventname}
											</p>
											<p className="text-sm text-stone-600 mt-0.5 tabular-nums">
												{formatDate(eventItem.eventdate)}
												{eventItem.eventtime ? ` · ${eventItem.eventtime}` : ""}
												{eventItem.eventMode === "online"
													? ` · Online${eventItem.onlinePlatform ? ` (${eventItem.onlinePlatform})` : ""}`
													: eventItem.eventMode === "hybrid"
														? ` · ${eventItem.eventvenue ? `${eventItem.eventvenue} · ` : ""}Hybrid`
														: eventItem.eventvenue
															? ` · ${eventItem.eventvenue}`
															: ""}
											</p>
										</Link>
									</li>
								))}
							</ul>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
