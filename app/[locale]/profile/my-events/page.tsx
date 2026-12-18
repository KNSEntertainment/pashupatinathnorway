"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import {
	ArrowRight,
	Calendar,
	CheckCircle2,
	Clock,
	ExternalLink,
	Globe,
	MapPin,
	Maximize2,
	RefreshCw,
	Ticket,
	Users,
	Video,
} from "lucide-react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import UniversalLoader from "@/components/ui/UniversalLoader";
import LinkifiedText from "@/components/ui/LinkifiedText";
import {
	EventMode,
	getEventFormatLabel,
	getEventLocationSummary,
	getSafeMeetingLink,
	hasOnlineAccess,
	isOnlineOnlyEvent,
	normalizeEventMode,
} from "@/lib/eventFormat";

interface Event {
	_id: string;
	eventname: string;
	eventdate: string;
	eventtime: string;
	eventvenue: string;
	eventMode?: EventMode;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
	meetingLinkRestricted?: boolean;
	eventdescription?: string;
	eventposterUrl?: string;
	memberPrice?: number;
	guestPrice?: number;
	maxAttendees?: number;
	registrationDeadline?: string;
}

interface EventRegistration {
	_id: string;
	eventId: Event;
	registrationType: string;
	registrationStatus: string;
	paymentStatus: string;
	attendeeCount: number;
	registrationId: string;
	checkInToken?: string;
	checkedIn?: boolean;
	checkedInAt?: string;
	createdAt: string;
	membershipRef?: {
		firstName: string;
		lastName: string;
		email: string;
		membershipId: string;
	};
}

type EventsTab = "active" | "upcoming" | "past";

function formatEventDate(dateStr: string, options?: Intl.DateTimeFormatOptions): string {
	return new Date(dateStr).toLocaleDateString(
		"en-GB",
		options || {
			day: "numeric",
			month: "short",
			year: "numeric",
		},
	);
}

export default function MemberEventsPage() {
	const { data: session, status: sessionStatus } = useSession();
	const [activeEvents, setActiveEvents] = useState<EventRegistration[]>([]);
	const [pastEvents, setPastEvents] = useState<EventRegistration[]>([]);
	const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);
	const [activeTab, setActiveTab] = useState<EventsTab>("active");
	const [hasInitializedTab, setHasInitializedTab] = useState(false);
	const [selectedTicket, setSelectedTicket] = useState<EventRegistration | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const fetchEventData = useCallback(async () => {
		if (!session?.user?.email) return;

		try {
			setLoading(true);
			setError(null);

			const response = await fetch(
				`/api/member-events?email=${encodeURIComponent(session.user.email)}`,
			);
			const data = await response.json();

			if (!data.success) {
				throw new Error(data.error || "Failed to fetch member events");
			}

			const {
				activeEvents: nextActive = [],
				pastEvents: nextPast = [],
				upcomingEvents: nextUpcoming = [],
			} = data.data;

			setActiveEvents(nextActive);
			setPastEvents(nextPast);
			setUpcomingEvents(nextUpcoming);

			if (!hasInitializedTab) {
				if (nextActive.length > 0) {
					setActiveTab("active");
				} else if (nextUpcoming.length > 0) {
					setActiveTab("upcoming");
				} else if (nextPast.length > 0) {
					setActiveTab("past");
				} else {
					setActiveTab("active");
				}
				setHasInitializedTab(true);
			}
		} catch (err) {
			console.error("Error fetching event data:", err);
			setError("Failed to load your events. Please try again.");
		} finally {
			setLoading(false);
		}
	}, [session?.user?.email, hasInitializedTab]);

	useEffect(() => {
		if (sessionStatus === "loading") return;

		if (!session?.user?.email) {
			setLoading(false);
			setError("User not authenticated. Please log in again.");
			return;
		}

		fetchEventData();
	}, [sessionStatus, session?.user?.email, fetchEventData]);

	const getEventPassQrValue = (registration: EventRegistration) => {
		if (registration.checkInToken && registration.registrationId) {
			return JSON.stringify({
				type: "event_pass",
				registrationId: registration.registrationId,
				eventId: registration.eventId._id,
				token: registration.checkInToken,
			});
		}
		return registration.registrationId;
	};

	if (loading) {
		return (
			<div className="min-h-[50vh] flex items-center justify-center">
				<UniversalLoader size="lg" variant="spinner" text="Loading your events..." />
			</div>
		);
	}

	if (error) {
		return (
			<div className="max-w-xl bg-white border border-stone-200 rounded-lg shadow-sm p-6 sm:p-8">
				<h1 className="text-lg font-semibold text-stone-900">Unable to load events</h1>
				<p className="mt-1 text-sm text-stone-600">{error}</p>
				<Button
					type="button"
					variant="outline"
					onClick={fetchEventData}
					className="mt-5 h-10 border-stone-200 text-stone-700 hover:bg-stone-50"
				>
					<RefreshCw className="w-4 h-4 mr-2" />
					Try again
				</Button>
			</div>
		);
	}

	const tabs: { id: EventsTab; label: string; count: number }[] = [
		{ id: "active", label: "Active tickets", count: activeEvents.length },
		{ id: "upcoming", label: "Upcoming", count: upcomingEvents.length },
		{ id: "past", label: "Past", count: pastEvents.length },
	];

	return (
		<div className="max-w-5xl space-y-6">
			{/* Page Header */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
						My Events
					</h1>
					<p className="mt-1 text-sm text-stone-500">
						Manage your event tickets, registrations, and upcoming temple events.
					</p>
				</div>

				<Button
					asChild
					variant="outline"
					className="w-fit h-10 border-stone-200 bg-white text-stone-700 hover:bg-stone-50 hover:text-stone-900"
				>
					<Link href="/events">
						Browse all events
						<ArrowRight className="w-4 h-4 ml-2 text-stone-500" />
					</Link>
				</Button>
			</div>

			{/* Underline Tab Navigation */}
			<div className="border-b border-stone-200">
				<nav className="flex gap-6 overflow-x-auto no-scrollbar -mb-px" aria-label="Events sections">
					{tabs.map((tab) => {
						const isActive = activeTab === tab.id;
						return (
							<button
								key={tab.id}
								type="button"
								onClick={() => setActiveTab(tab.id)}
								aria-current={isActive ? "page" : undefined}
								className={`whitespace-nowrap pb-3 text-sm border-b-2 transition-colors flex items-center gap-2 ${
									isActive
										? "border-brand_secondary text-stone-900 font-semibold"
										: "border-transparent text-stone-500 font-medium hover:text-stone-800 hover:border-stone-300"
								}`}
							>
								{tab.label}
								<span
									className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
										isActive
											? "bg-amber-50 text-amber-900 border border-amber-200/80"
											: "bg-stone-100 text-stone-600"
									}`}
								>
									{tab.count}
								</span>
							</button>
						);
					})}
				</nav>
			</div>

			{/* Active Event Tickets */}
			{activeTab === "active" && (
				<>
					{activeEvents.length > 0 ? (
						<div className="space-y-4">
							{activeEvents.map((registration) => {
								const ev = registration.eventId;
								const mode = normalizeEventMode(ev.eventMode);
								const onlineOnly = isOnlineOnlyEvent(ev);
								const hasOnline = hasOnlineAccess(ev);
								const safeLink = getSafeMeetingLink(ev);
								const formatLabel = getEventFormatLabel(ev);
								return (
								<article
									key={registration._id}
									className="bg-white border border-stone-200 rounded-lg shadow-sm overflow-hidden flex flex-col sm:flex-row"
								>
									{/* Ticket Details */}
									<div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col justify-between gap-4">
										<div>
											<div className="flex flex-wrap items-center gap-2.5">
												{registration.checkedIn ? (
													<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-sm font-medium text-emerald-800">
														<CheckCircle2 className="w-3.5 h-3.5" />
														Checked in
													</span>
												) : (
													<span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-sm font-medium text-amber-900">
														{onlineOnly ? <Video className="w-3.5 h-3.5" /> : mode === "hybrid" ? <Globe className="w-3.5 h-3.5" /> : <Ticket className="w-3.5 h-3.5" />}
														{onlineOnly ? "Online Confirmed" : "Confirmed"}
													</span>
												)}
												<span className="text-sm text-stone-600">{formatLabel}</span>
												<span className="text-sm text-stone-400" aria-hidden="true">·</span>
												<span className="text-sm text-stone-500 capitalize">
													{registration.paymentStatus}
												</span>
											</div>

											<h2 className="mt-3 text-lg sm:text-xl font-semibold text-stone-900">
												{ev.eventname}
											</h2>

											<div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-6 text-sm text-stone-600">
												<div className="flex items-center gap-2">
													<Calendar className="w-4 h-4 text-stone-400 shrink-0" />
													<span className="tabular-nums">
														{formatEventDate(ev.eventdate, {
															weekday: "short",
															day: "numeric",
															month: "long",
															year: "numeric",
														})}
													</span>
												</div>
												<div className="flex items-center gap-2">
													<Clock className="w-4 h-4 text-stone-400 shrink-0" />
													<span className="tabular-nums">{ev.eventtime}</span>
												</div>
												<div className="flex items-center gap-2 sm:col-span-2">
													{onlineOnly ? (
														<Video className="w-4 h-4 text-amber-700 shrink-0" />
													) : mode === "hybrid" ? (
														<Globe className="w-4 h-4 text-stone-500 shrink-0" />
													) : (
														<MapPin className="w-4 h-4 text-stone-400 shrink-0" />
													)}
													<span className="truncate">{getEventLocationSummary(ev) || ev.eventvenue}</span>
												</div>
												<div className="flex items-center gap-2">
													<Users className="w-4 h-4 text-stone-400 shrink-0" />
													<span className="tabular-nums">
														{registration.attendeeCount}{" "}
														{registration.attendeeCount === 1 ? "attendee" : "attendees"}
													</span>
												</div>
											</div>
										</div>

										<div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-sm">
											<span className="text-stone-500">
												Registration ID{" "}
												<span className="font-mono text-stone-900 font-medium">
													{registration.registrationId}
												</span>
											</span>
											{hasOnline && safeLink && !onlineOnly && (
												<a
													href={safeLink}
													target="_blank"
													rel="noopener noreferrer"
													className="inline-flex items-center gap-1.5 font-medium text-brand_secondary hover:underline"
												>
													<ExternalLink className="w-4 h-4" />
													Join Online
												</a>
											)}
										</div>
									</div>

									{/* Right Stub: Join Meeting for online-only (NO QR), QR pass for physical/hybrid */}
									{onlineOnly ? (
										<div className="sm:w-56 shrink-0 border-t sm:border-t-0 sm:border-l border-dashed border-stone-200 bg-amber-50/40 p-5 flex flex-col items-center justify-center text-center gap-3">
											<Video className="w-7 h-7 text-amber-800" />
											<p className="text-sm font-medium text-stone-800">
												Online Event
											</p>
											{safeLink ? (
												<a
													href={safeLink}
													target="_blank"
													rel="noopener noreferrer"
													className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-brand_secondary text-white hover:bg-red-800 text-sm font-medium transition-colors"
												>
													<ExternalLink className="w-4 h-4" />
													Join Meeting
												</a>
											) : (
												<p className="text-xs text-stone-500">Link will appear here once available.</p>
											)}
										</div>
									) : (
										<div className="sm:w-52 shrink-0 border-t sm:border-t-0 sm:border-l border-dashed border-stone-200 bg-stone-50/70 p-5 flex flex-col items-center justify-center text-center gap-2.5">
											<button
												type="button"
												onClick={() => setSelectedTicket(registration)}
												aria-label={`Enlarge QR code for ${ev.eventname}`}
												className="group relative bg-white border border-stone-200 rounded-md p-2.5 hover:border-stone-300 transition-colors"
											>
												<QRCodeSVG
													value={getEventPassQrValue(registration)}
													size={116}
													level="M"
													includeMargin={false}
												/>
											</button>
											<button
												type="button"
												onClick={() => setSelectedTicket(registration)}
												className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors"
											>
												<Maximize2 className="w-3.5 h-3.5" />
												Enlarge pass
											</button>
										</div>
									)}
								</article>
								);
							})}
						</div>
					) : (
						<div className="bg-white border border-dashed border-stone-300 rounded-lg py-12 px-6 text-center">
							<div className="w-12 h-12 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-4">
								<Ticket className="w-6 h-6 text-stone-400" />
							</div>
							<h2 className="text-base font-semibold text-stone-900">No active tickets</h2>
							<p className="mt-1 text-sm text-stone-500 max-w-md mx-auto">
								You don&apos;t have any active event registrations right now.
							</p>
							{upcomingEvents.length > 0 ? (
								<Button
									type="button"
									onClick={() => setActiveTab("upcoming")}
									className="mt-5 h-10 bg-brand_secondary hover:bg-brand_secondary/90 text-white"
								>
									View upcoming events
								</Button>
							) : (
								<Button
									asChild
									className="mt-5 h-10 bg-brand_secondary hover:bg-brand_secondary/90 text-white"
								>
									<Link href="/events">Browse all events</Link>
								</Button>
							)}
						</div>
					)}
				</>
			)}

			{/* Upcoming Events */}
			{activeTab === "upcoming" && (
				<>
					{upcomingEvents.length > 0 ? (
						<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
							{upcomingEvents.map((event) => (
								<article
									key={event._id}
									className="bg-white border border-stone-200 rounded-lg shadow-sm overflow-hidden flex flex-col"
								>
									<div className="relative aspect-[16/10] bg-stone-100 border-b border-stone-200">
										<Image
											src={event.eventposterUrl || "/pashupatinath.png"}
											alt={event.eventname}
											fill
											className="object-cover"
											sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
										/>
									</div>

									<div className="p-5 flex-1 flex flex-col">
										<p className="text-sm font-medium text-brand_secondary tabular-nums">
											{formatEventDate(event.eventdate, {
												weekday: "short",
												day: "numeric",
												month: "short",
												year: "numeric",
											})}
											{event.eventtime ? ` · ${event.eventtime}` : ""}
										</p>

										<h2 className="mt-1.5 text-base font-semibold text-stone-900">
											{event.eventname}
										</h2>

										<p className="mt-2 flex items-start gap-1.5 text-sm text-stone-600">
											{isOnlineOnlyEvent(event) ? (
												<Video className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
											) : normalizeEventMode(event.eventMode) === "hybrid" ? (
												<Globe className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
											) : (
												<MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
											)}
											<span>{getEventLocationSummary(event) || event.eventvenue}</span>
										</p>

										{event.eventdescription && (
											<p className="mt-2.5 text-sm text-stone-500 line-clamp-2">
												<LinkifiedText text={event.eventdescription} />
											</p>
										)}

										{(event.memberPrice || event.guestPrice) && (
											<p className="mt-3 text-sm text-stone-700 tabular-nums">
												{event.memberPrice ? `Member ${event.memberPrice} NOK` : null}
												{event.memberPrice && event.guestPrice ? " · " : null}
												{event.guestPrice ? `Guest ${event.guestPrice} NOK` : null}
											</p>
										)}

										<div className="mt-auto pt-4">
											<Button
												asChild
												className="w-full h-10 bg-brand_secondary hover:bg-brand_secondary/90 text-white"
											>
												<Link href={`/register?eventId=${event._id}`}>
													Register
													<ArrowRight className="w-4 h-4 ml-2" />
												</Link>
											</Button>
										</div>
									</div>
								</article>
							))}
						</div>
					) : (
						<div className="bg-white border border-dashed border-stone-300 rounded-lg py-12 px-6 text-center">
							<div className="w-12 h-12 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-4">
								<Calendar className="w-6 h-6 text-stone-400" />
							</div>
							<h2 className="text-base font-semibold text-stone-900">No upcoming events</h2>
							<p className="mt-1 text-sm text-stone-500 max-w-md mx-auto">
								There are no new events open for registration at the moment.
							</p>
							<Button
								asChild
								variant="outline"
								className="mt-5 h-10 border-stone-200 text-stone-700 hover:bg-stone-50"
							>
								<Link href="/events">Browse all events</Link>
							</Button>
						</div>
					)}
				</>
			)}

			{/* Past Events */}
			{activeTab === "past" && (
				<>
					{pastEvents.length > 0 ? (
						<div className="bg-white border border-stone-200 rounded-lg shadow-sm divide-y divide-stone-100 overflow-hidden">
							{pastEvents.map((registration) => (
								<article
									key={registration._id}
									className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
								>
									<div className="min-w-0">
										<h2 className="text-base font-medium text-stone-900 truncate">
											{registration.eventId.eventname}
										</h2>
										<p className="mt-1 text-sm text-stone-500 tabular-nums">
											{formatEventDate(registration.eventId.eventdate)}
											{registration.eventId.eventtime ? ` · ${registration.eventId.eventtime}` : ""}
											{getEventLocationSummary(registration.eventId) ? ` · ${getEventLocationSummary(registration.eventId)}` : ""}
											{" · "}
											{registration.attendeeCount}{" "}
											{registration.attendeeCount === 1 ? "attendee" : "attendees"}
											{" · "}
											<span className="capitalize">{registration.paymentStatus}</span>
										</p>
									</div>

									<div className="shrink-0">
										{registration.checkedIn ? (
											<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-sm font-medium text-emerald-800">
												<CheckCircle2 className="w-3.5 h-3.5" />
												Attended
											</span>
										) : (
											<span className="inline-flex items-center rounded-full bg-stone-100 border border-stone-200 px-2.5 py-0.5 text-sm font-medium text-stone-600">
												Completed
											</span>
										)}
									</div>
								</article>
							))}
						</div>
					) : (
						<div className="bg-white border border-dashed border-stone-300 rounded-lg py-12 px-6 text-center">
							<div className="w-12 h-12 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-4">
								<Calendar className="w-6 h-6 text-stone-400" />
							</div>
							<h2 className="text-base font-semibold text-stone-900">No past events</h2>
							<p className="mt-1 text-sm text-stone-500 max-w-md mx-auto">
								Events you&apos;ve registered for in the past will appear here.
							</p>
						</div>
					)}
				</>
			)}

			{/* Enlarged QR Pass Dialog */}
			<Dialog open={Boolean(selectedTicket)} onOpenChange={(open) => !open && setSelectedTicket(null)}>
				<DialogContent className="sm:max-w-sm">
					{selectedTicket && (
						<>
							<DialogHeader className="text-center sm:text-center">
								<DialogTitle className="text-lg font-semibold text-stone-900">
									{selectedTicket.eventId.eventname}
								</DialogTitle>
								<DialogDescription className="text-sm text-stone-500 tabular-nums">
									{formatEventDate(selectedTicket.eventId.eventdate)}
									{selectedTicket.eventId.eventtime
										? ` · ${selectedTicket.eventId.eventtime}`
										: ""}
								</DialogDescription>
							</DialogHeader>
							<div className="flex flex-col items-center py-4 gap-3">
								<div className="bg-white border border-stone-200 rounded-lg p-4">
									<QRCodeSVG
										value={getEventPassQrValue(selectedTicket)}
										size={220}
										level="M"
										includeMargin={false}
									/>
								</div>
								<p className="text-sm text-stone-500">
									ID{" "}
									<span className="font-mono font-medium text-stone-900">
										{selectedTicket.registrationId}
									</span>
								</p>
								{selectedTicket.checkedIn && (
									<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-sm font-medium text-emerald-800">
										<CheckCircle2 className="w-4 h-4" />
										Checked in
									</span>
								)}
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
