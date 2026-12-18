"use client";

import { Calendar, MapPin, Video, Globe, Clock, ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useState, useEffect, useMemo } from "react";
import { Link } from "@/i18n/navigation";
import LinkifiedText from "@/components/ui/LinkifiedText";
import { EventMode, getEventFormatLabel, getEventLocationSummary, normalizeEventMode } from "@/lib/eventFormat";

interface Event {
	_id: string;
	eventname: string;
	eventdescription: string;
	eventvenue: string;
	eventMode?: EventMode;
	onlinePlatform?: string;
	eventdate: string;
	eventtime: string;
	eventposterUrl: string;
	eventposter2Url?: string;
	eventposter3Url?: string;
	eventvideoUrl?: string;
	createdAt: string;
}

// Utility function to check if event is today or in the future
const isEventTodayOrFuture = (eventDate: string): boolean => {
	const today = new Date();
	today.setHours(0, 0, 0, 0); // Set to start of day for comparison
	const event = new Date(eventDate);
	event.setHours(0, 0, 0, 0); // Set to start of day for comparison
	return event >= today;
};

export default function EventsTimeline() {
	const locale = useLocale();
	const t = useTranslations("events");
	const [events, setEvents] = useState<Event[]>([]);
	const [loading, setLoading] = useState(true);

	const getEventToDisplay = useMemo(
		() => (allEvents: Event[]) => {
			const today = new Date();
			today.setHours(0, 0, 0, 0); // Set to start of day for accurate comparison

			// Separate future and past events
			const futureEvents = allEvents.filter((event) => {
				const eventDate = new Date(event.eventdate);
				return eventDate >= today;
			});

			const pastEvents = allEvents.filter((event) => {
				const eventDate = new Date(event.eventdate);
				return eventDate < today;
			});

			// Sort future events by date (closest first)
			futureEvents.sort((a, b) => new Date(a.eventdate).getTime() - new Date(b.eventdate).getTime());
			// Sort past events by date (most recent first)
			pastEvents.sort((a, b) => new Date(b.eventdate).getTime() - new Date(a.eventdate).getTime());

			// Return up to 3 events: prioritize closest upcoming events, then fill with most recent past events
			return [...futureEvents, ...pastEvents].slice(0, 3);
		},
		[],
	);

	useEffect(() => {
		const fetchEvents = async () => {
			try {
				const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "";

				// Use no-cache and proper headers
				const res = await fetch(`${baseUrl}/api/events`, {
					cache: "no-store",
					headers: {
						"Content-Type": "application/json",
					},
				});

				console.log("Events response status:", res.status);

				if (!res.ok) {
					throw new Error(`HTTP error! status: ${res.status}`);
				}

				const data = await res.json();

				// Get all events and determine which one to display
				const allEvents = data.events || [];
				const eventToDisplay = getEventToDisplay(allEvents);
				setEvents(eventToDisplay);
			} catch {
				// Try fallback to relative URL
				try {
					const fallbackRes = await fetch("/api/events", { cache: "no-store" });
					const fallbackData = await fallbackRes.json();
					console.log("Fallback events response data:", fallbackData);

					const allEvents = fallbackData.events || [];
					const eventToDisplay = getEventToDisplay(allEvents);
					setEvents(eventToDisplay);
				} catch (fallbackError) {
					console.error("Fallback events also failed:", fallbackError);
				}
			} finally {
				setLoading(false);
			}
		};

		fetchEvents();
	}, [getEventToDisplay]);

	const getLocalizedTitle = (event: Event): string => {
		return event.eventname || "Untitled Event";
	};

	const getLocalizedDescription = (event: Event): string => {
		return event.eventdescription || "";
	};

	const formatFullDate = (dateString: string): string => {
		try {
			const date = new Date(dateString);
			return date.toLocaleDateString(locale === "no" ? "nb-NO" : locale === "ne" ? "ne-NP" : "en-US", {
				weekday: "long",
				year: "numeric",
				month: "long",
				day: "numeric",
			});
		} catch {
			return dateString;
		}
	};

	if (loading) {
		return (
			<section className="py-14 sm:py-16 bg-stone-50/70 border-b border-stone-200 w-full">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="text-center max-w-2xl mx-auto mb-10">
						<div className="h-4 w-28 bg-stone-200 rounded mx-auto mb-3 animate-pulse" />
						<div className="h-8 w-56 bg-stone-200 rounded mx-auto mb-2 animate-pulse" />
						<div className="h-4 w-72 max-w-full bg-stone-100 rounded mx-auto animate-pulse" />
					</div>
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{[0, 1, 2].map((i) => (
							<div key={i} className="bg-white rounded-xl border border-stone-200 p-5 animate-pulse">
								<div className="h-44 bg-stone-200 rounded-lg mb-4"></div>
								<div className="h-5 bg-stone-200 rounded mb-3 w-3/4"></div>
								<div className="h-3.5 bg-stone-100 rounded mb-2"></div>
								<div className="h-3.5 bg-stone-100 rounded w-5/6"></div>
							</div>
						))}
					</div>
				</div>
			</section>
		);
	}

	return (
		<section
			className="py-14 sm:py-16 bg-stone-50/70 border-b border-stone-200 w-full"
			aria-labelledby="home-events-heading"
		>
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Clean Minimal Header */}
				<div className="text-center max-w-2xl mx-auto mb-10">
					<p className="text-xs font-semibold uppercase tracking-widest text-brand_secondary mb-2">
						{t("home_events_badge")}
					</p>
					<h2
						id="home-events-heading"
						className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2"
					>
						{t("home_events_title")}
					</h2>
					<p className="text-sm sm:text-base text-gray-500">
						{t("subtitle")}
					</p>
				</div>

				{events.length > 0 ? (
					<div>
						{/* 3 Events Grid */}
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{events.slice(0, 3).map((event) => {
							const upcoming = isEventTodayOrFuture(event.eventdate);
							return (
								<article
									key={event._id}
									className="bg-white rounded-xl border border-stone-200 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col"
								>
									{/* Event Poster */}
									<Link href={`/events/${event._id}`} className="relative h-48 w-full bg-stone-100 block overflow-hidden group">
										<Image
											src={event.eventposterUrl || "/pashupatinath.png"}
											alt={getLocalizedTitle(event)}
											fill
											className="object-cover transition-transform duration-500 group-hover:scale-105"
											loading="lazy"
											sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
											quality={75}
										/>
										<span
											className={`absolute top-3 right-3 px-2.5 py-1 rounded-md text-xs font-medium border ${
												upcoming
													? "bg-amber-50 border-amber-200/80 text-amber-900"
													: "bg-stone-100/95 border-stone-200 text-stone-700"
											}`}
										>
											{upcoming ? t("upcoming_event") : t("event_completed")}
										</span>
									</Link>

									{/* Event Information */}
									<div className="p-5 flex flex-col flex-1 justify-between">
										<div>
											<Link href={`/events/${event._id}`} className="block mb-2.5">
												<h3 className="text-lg sm:text-xl font-semibold text-stone-900 hover:text-brand_secondary transition-colors line-clamp-2 leading-snug">
													{getLocalizedTitle(event)}
												</h3>
											</Link>

											{getLocalizedDescription(event) && (
												<p className="text-stone-600 mb-4 line-clamp-3 text-sm leading-relaxed">
													<LinkifiedText text={getLocalizedDescription(event)} />
												</p>
											)}

											{/* Event Details */}
											<div className="space-y-2 mb-5 text-sm text-stone-600">
												<div className="flex items-center gap-2.5">
													<Calendar className="w-4 h-4 text-brand_secondary shrink-0" />
													<span className="tabular-nums">{formatFullDate(event.eventdate)}</span>
												</div>
												{event.eventtime && (
													<div className="flex items-center gap-2.5">
														<Clock className="w-4 h-4 text-brand_secondary shrink-0" />
														<span className="tabular-nums">{event.eventtime}</span>
													</div>
												)}
												{(() => {
													const mode = normalizeEventMode(event.eventMode);
													const locationSummary = getEventLocationSummary(event);
													if (mode === "online") {
														return (
															<div className="flex items-center gap-2.5">
																<Video className="w-4 h-4 text-brand_secondary shrink-0" />
																<span className="font-medium text-stone-800 line-clamp-1">{getEventFormatLabel(event)}</span>
															</div>
														);
													}
													if (mode === "hybrid") {
														return (
															<div className="flex items-center gap-2.5">
																<Globe className="w-4 h-4 text-brand_secondary shrink-0" />
																<span className="line-clamp-1">{locationSummary}</span>
															</div>
														);
													}
													return event.eventvenue ? (
														<div className="flex items-center gap-2.5">
															<MapPin className="w-4 h-4 text-brand_secondary shrink-0" />
															<span className="line-clamp-1">{event.eventvenue}</span>
														</div>
													) : null;
												})()}
											</div>
										</div>

										{/* Action Buttons */}
										<div className="pt-4 border-t border-stone-200 flex items-center justify-between gap-3">
											{upcoming ? (
												<Link
													href={`/register?eventId=${event._id}`}
													className="inline-flex flex-1 justify-center items-center gap-2 bg-brand_secondary text-white hover:bg-red-800 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
												>
													{t("register") || "Register"}
												</Link>
											) : null}

											<Link
												href={`/events/${event._id}`}
												className="inline-flex items-center gap-1.5 text-brand_secondary hover:text-red-800 font-medium text-sm transition-colors ml-auto"
											>
												{t("view_details") || "View Details"}
												<ArrowRight className="w-4 h-4" />
											</Link>
										</div>
									</div>
								</article>
							);
						})}
					</div>

					{/* View All Events Button */}
					<div className="text-center mt-10">
						<Link
							href="/events"
							className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-stone-900 hover:bg-brand_secondary text-white text-sm font-medium shadow-sm transition-colors"
						>
							<span>{t("see_all")}</span>
							<ArrowRight className="w-4 h-4" />
						</Link>
					</div>
				</div>
				) : (
					<div className="text-center py-12 px-4">
						<Calendar className="w-16 h-16 text-stone-300 mx-auto mb-4" />
						<h3 className="text-xl font-semibold text-stone-700 mb-2">{t("no_events")}</h3>
						<p className="text-stone-600">{t("no_events_desc")}</p>
					</div>
				)}
			</div>
		</section>
	);
}
