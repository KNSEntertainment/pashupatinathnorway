"use client";

import React, { useState, useEffect } from "react";
import { Calendar, MapPin, Video, Globe, ExternalLink, Clock, Users, Ticket, ArrowRight, CreditCard, Star, CheckCircle2 } from "lucide-react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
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

export default function MemberEventsPage() {
	const [activeEvents, setActiveEvents] = useState<EventRegistration[]>([]);
	const [pastEvents, setPastEvents] = useState<EventRegistration[]>([]);
	const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		// Get user data from session or localStorage
		const getUserData = () => {
			// Try to get from session first (better approach)
			const sessionUser = window.sessionStorage.getItem("user");
			if (sessionUser) {
				try {
					return JSON.parse(sessionUser);
				} catch (e) {
					console.error("Failed to parse session user:", e);
				}
			}

			// Fallback to localStorage
			const userData = localStorage.getItem("user");
			if (userData) {
				try {
					return JSON.parse(userData);
				} catch (e) {
					console.error("Failed to parse local user:", e);
				}
			}

			return null;
		};

		const user = getUserData();
		if (user && user.email) {
			fetchEventData(user.email);
		} else {
			setLoading(false);
			setError("User not authenticated. Please log in again.");
		}
	}, []);

	const fetchEventData = async (email: string) => {
		try {
			setLoading(true);

			// Fetch member events data using the optimized API
			const response = await fetch(`/api/member-events?email=${encodeURIComponent(email)}`);
			const data = await response.json();

			if (!data.success) {
				throw new Error(data.error || "Failed to fetch member events");
			}

			const { activeEvents, pastEvents, upcomingEvents } = data.data;

			setActiveEvents(activeEvents);
			setPastEvents(pastEvents);
			setUpcomingEvents(upcomingEvents);
		} catch (error) {
			console.error("Error fetching event data:", error);
			setError("Failed to load event data");
		} finally {
			setLoading(false);
		}
	};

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
			<div className="min-h-screen bg-gray-50 flex items-center justify-center">
				<UniversalLoader />
			</div>
		);
	}

	if (error) {
		return (
			<div className="min-h-screen bg-gray-50 flex items-center justify-center">
				<div className="text-center">
					<h2 className="text-2xl font-semibold text-gray-900 mb-2">Oops! Something went wrong</h2>
					<p className="text-gray-600">{error}</p>
				</div>
			</div>
		);
	}

	return (
		<DashboardPageLayout title="My Events" description="Manage your event tickets and discover upcoming events" icon="Calendar">
			{/* Active Events with QR Codes */}
			{activeEvents.length > 0 && (
				<section className="mb-12">
					<h2 className="text-2xl font-semibold text-gray-900 mb-6 flex items-center gap-2">
						<Ticket className="w-6 h-6 text-green-600" />
						Active Events
					</h2>
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{activeEvents.map((registration) => {
							const ev = registration.eventId;
							const mode = normalizeEventMode(ev.eventMode);
							const onlineOnly = isOnlineOnlyEvent(ev);
							const hasOnline = hasOnlineAccess(ev);
							const safeLink = getSafeMeetingLink(ev);
							return (
							<Card key={registration._id} className="overflow-hidden hover:shadow-lg transition-shadow">
								<CardHeader className="bg-gradient-to-r from-green-600 to-green-700 text-white">
									<div className="flex items-start justify-between gap-2">
										<CardTitle className="text-lg">{ev.eventname}</CardTitle>
										<span className="shrink-0 text-xs font-medium bg-white/20 px-2 py-0.5 rounded">
											{getEventFormatLabel(ev)}
										</span>
									</div>
									<div className="flex items-center gap-2 text-green-100 text-sm">
										<Calendar className="w-4 h-4" />
										{new Date(ev.eventdate).toLocaleDateString()}
									</div>
								</CardHeader>
								<CardContent className="p-6">
									<div className="space-y-3">
										<div className="flex items-center gap-2 text-gray-600">
											<Clock className="w-4 h-4 shrink-0" />
											<span className="text-sm">{ev.eventtime}</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											{onlineOnly ? (
												<Video className="w-4 h-4 shrink-0 text-amber-700" />
											) : mode === "hybrid" ? (
												<Globe className="w-4 h-4 shrink-0 text-stone-600" />
											) : (
												<MapPin className="w-4 h-4 shrink-0" />
											)}
											<span className="text-sm">{getEventLocationSummary(ev) || ev.eventvenue}</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											<Users className="w-4 h-4 shrink-0" />
											<span className="text-sm">{registration.attendeeCount} Attendees</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											<CreditCard className="w-4 h-4 shrink-0" />
											<span className="text-sm capitalize">{registration.paymentStatus}</span>
										</div>
									</div>

									{/* Online Meeting Link for Online & Hybrid events */}
									{hasOnline && safeLink && (
										<div className="mt-5 p-3.5 bg-amber-50 border border-amber-200/80 rounded-lg text-center">
											<a
												href={safeLink}
												target="_blank"
												rel="noopener noreferrer"
												className="inline-flex items-center justify-center gap-2 w-full h-10 bg-brand_secondary text-white hover:bg-red-800 rounded-lg text-sm font-medium transition-colors"
											>
												<ExternalLink className="w-4 h-4" />
												Join Online Meeting
											</a>
											<p className="text-xs text-stone-500 mt-2 font-mono">Registration ID: {registration.registrationId}</p>
										</div>
									)}

									{/* QR Code Section — skipped for online-only events */}
									{!onlineOnly && (
										<div className="mt-6 text-center">
											<div className="inline-block p-4 bg-white rounded-lg shadow-sm border">
												<QRCodeSVG value={getEventPassQrValue(registration)} size={140} level="M" includeMargin={false} />
												<p className="text-xs text-gray-500 mt-2 font-mono">Registration ID: {registration.registrationId}</p>
												{registration.checkedIn && (
													<span className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
														<CheckCircle2 className="w-3.5 h-3.5" />
														Checked In
													</span>
												)}
											</div>
										</div>
									)}
								</CardContent>
							</Card>
							);
						})}
					</div>
				</section>
			)}

			{/* Past Events */}
			{pastEvents.length > 0 && (
				<section className="mb-12">
					<h2 className="text-2xl font-semibold text-gray-900 mb-6 flex items-center gap-2">
						<Star className="w-6 h-6 text-blue-600" />
						Past Events
					</h2>
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{pastEvents.map((registration) => (
							<Card key={registration._id} className="overflow-hidden hover:shadow-lg transition-shadow opacity-75">
								<CardHeader className="bg-gradient-to-r from-blue-600 to-blue-700 text-white">
									<CardTitle className="text-lg">{registration.eventId.eventname}</CardTitle>
									<div className="flex items-center gap-2 text-blue-100 text-sm">
										<Calendar className="w-4 h-4" />
										{new Date(registration.eventId.eventdate).toLocaleDateString()}
									</div>
								</CardHeader>
								<CardContent className="p-6">
									<div className="space-y-3">
										<div className="flex items-center gap-2 text-gray-600">
											<Clock className="w-4 h-4" />
											<span className="text-sm">{registration.eventId.eventtime}</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											{isOnlineOnlyEvent(registration.eventId) ? (
												<Video className="w-4 h-4 shrink-0 text-amber-700" />
											) : normalizeEventMode(registration.eventId.eventMode) === "hybrid" ? (
												<Globe className="w-4 h-4 shrink-0 text-stone-600" />
											) : (
												<MapPin className="w-4 h-4 shrink-0" />
											)}
											<span className="text-sm">{getEventLocationSummary(registration.eventId) || registration.eventId.eventvenue}</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											<Users className="w-4 h-4" />
											<span className="text-sm">{registration.attendeeCount} Attendees</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											<CreditCard className="w-4 h-4" />
											<span className="text-sm capitalize">{registration.paymentStatus}</span>
										</div>
									</div>
									<div className="mt-4 p-3 bg-gray-100 rounded-lg text-center">
										<span className="text-sm text-gray-600 font-medium">Event Completed</span>
									</div>
								</CardContent>
							</Card>
						))}
					</div>
				</section>
			)}

			{/* Upcoming Events */}
			{upcomingEvents.length > 0 && (
				<section className="mb-12">
					<h2 className="text-2xl font-semibold text-gray-900 mb-6 flex items-center gap-2">
						<Calendar className="w-6 h-6 text-purple-600" />
						Upcoming Events
					</h2>
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{upcomingEvents.map((event) => (
							<Card key={event._id} className="overflow-hidden hover:shadow-lg transition-shadow">
								<div className="relative h-48 bg-gray-200">
									<Image src={event.eventposterUrl || "/pashupatinath.png"} alt={event.eventname} fill className="object-cover" sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw" />
								</div>
								<CardContent className="p-6">
									<h3 className="text-xl font-semibold text-gray-900 mb-3">{event.eventname}</h3>
									<div className="space-y-2 mb-4">
										<div className="flex items-center gap-2 text-gray-600">
											<Calendar className="w-4 h-4" />
											<span className="text-sm">
												{new Date(event.eventdate).toLocaleDateString("en-US", {
													weekday: "long",
													year: "numeric",
													month: "long",
													day: "numeric",
												})}
											</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											<Clock className="w-4 h-4" />
											<span className="text-sm">{event.eventtime}</span>
										</div>
										<div className="flex items-center gap-2 text-gray-600">
											{isOnlineOnlyEvent(event) ? (
												<Video className="w-4 h-4 shrink-0 text-amber-700" />
											) : normalizeEventMode(event.eventMode) === "hybrid" ? (
												<Globe className="w-4 h-4 shrink-0 text-stone-600" />
											) : (
												<MapPin className="w-4 h-4 shrink-0" />
											)}
											<span className="text-sm">{getEventLocationSummary(event) || event.eventvenue}</span>
										</div>
										{(event.memberPrice || event.guestPrice) && (
											<div className="flex items-center gap-2 text-gray-600">
												<CreditCard className="w-4 h-4" />
												<span className="text-sm">
													{event.memberPrice && `Member: ${event.memberPrice} NOK`}
													{event.memberPrice && event.guestPrice && " | "}
													{event.guestPrice && `Guest: ${event.guestPrice} NOK`}
												</span>
											</div>
										)}
									</div>

									{event.eventdescription && (
										<p className="text-gray-600 text-sm mb-4 line-clamp-2">
											<LinkifiedText text={event.eventdescription} />
										</p>
									)}

									<Link href={`/register?eventId=${event._id}`} className="inline-flex items-center justify-center w-full gap-2 bg-purple-600 text-white hover:bg-purple-700 px-4 py-2 rounded-lg font-medium text-sm transition-colors">
										<ArrowRight className="w-4 h-4" />
										Register Now
									</Link>
								</CardContent>
							</Card>
						))}
					</div>
				</section>
			)}

			{/* No Events State */}
			{activeEvents.length === 0 && pastEvents.length === 0 && upcomingEvents.length === 0 && (
				<div className="text-center py-16">
					<div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-6">
						<Calendar className="w-10 h-10 text-gray-400" />
					</div>
					<h3 className="text-2xl font-semibold text-gray-900 mb-3">No Events Found</h3>
					<p className="text-gray-600 max-w-md mx-auto mb-8">You haven&apos;t registered for any events yet, and there are no upcoming events available.</p>
					<Link href="/events" className="inline-flex items-center gap-2 bg-brand_secondary text-white hover:bg-red-800 px-6 py-3 rounded-lg font-medium transition-colors">
						Browse All Events
					</Link>
				</div>
			)}
		</DashboardPageLayout>
	);
}
