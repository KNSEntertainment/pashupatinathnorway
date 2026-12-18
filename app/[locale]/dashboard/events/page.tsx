"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Calendar, MapPin, Video, Globe, ExternalLink, Clock, Plus, Edit, Trash2, Search, Users } from "lucide-react";
import Image from "next/image";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import EventForm from "@/components/EventForm";
import UniversalLoader from "@/components/ui/UniversalLoader";
import LinkifiedText from "@/components/ui/LinkifiedText";
import { hasAdminAccess } from "@/lib/roles";
import { EventMode, getEventFormatLabel, getSafeMeetingLink, normalizeEventMode } from "@/lib/eventFormat";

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
	festivalId?:
		| string
		| {
				_id: string;
				title: {
					en?: string;
					no?: string;
					ne?: string;
				};
		  };
	createdAt: string;
	updatedAt: string;
}

export default function EventsManagementPage() {
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { data: session } = useSession();
	const canViewRegistrations = hasAdminAccess(session?.user?.role);

	const [events, setEvents] = useState<Event[]>([]);
	const [registrationCounts, setRegistrationCounts] = useState<Record<string, number>>({});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [searchTerm, setSearchTerm] = useState("");
	const [filterStatus, setFilterStatus] = useState<"all" | "upcoming" | "past">("all");
	const [filterMode, setFilterMode] = useState<"all" | EventMode>("all");
	const [showEventForm, setShowEventForm] = useState(false);
	const [editingEvent, setEditingEvent] = useState<Event | null>(null);

	const fetchEvents = useCallback(async () => {
		try {
			setLoading(true);
			const response = await fetch("/api/events", { cache: "no-store" });
			const data = await response.json();

			if (!data.success) {
				throw new Error("Failed to fetch events");
			}

			setEvents(data.events || []);
		} catch (error) {
			console.error("Error fetching events:", error);
			setError("Failed to load events");
		} finally {
			setLoading(false);
		}
	}, []);

	const fetchRegistrationCounts = useCallback(async () => {
		if (!canViewRegistrations) return;
		try {
			const response = await fetch("/api/event-registration", { cache: "no-store" });
			if (!response.ok) return;
			const regs = await response.json();
			if (!Array.isArray(regs)) return;
			const counts: Record<string, number> = {};
			for (const reg of regs) {
				if (reg.registrationStatus === "cancelled") continue;
				const evId = typeof reg.eventId === "object" && reg.eventId !== null ? reg.eventId._id : reg.eventId;
				if (evId) {
					counts[evId] = (counts[evId] || 0) + (reg.attendeeCount || 1);
				}
			}
			setRegistrationCounts(counts);
		} catch {
			// Non-blocking: counts remain hidden if unavailable
		}
	}, [canViewRegistrations]);

	useEffect(() => {
		fetchEvents();
	}, [fetchEvents]);

	useEffect(() => {
		fetchRegistrationCounts();
	}, [fetchRegistrationCounts]);

	const filteredEvents = events.filter((event) => {
		const mode = normalizeEventMode(event.eventMode);
		const q = searchTerm.toLowerCase();
		const matchesSearch =
			event.eventname.toLowerCase().includes(q) ||
			(event.eventvenue || "").toLowerCase().includes(q) ||
			(event.onlinePlatform || "").toLowerCase().includes(q) ||
			mode.includes(q);

		const eventDate = new Date(event.eventdate);
		const now = new Date();

		const matchesFilter = filterStatus === "all" || (filterStatus === "upcoming" && eventDate >= now) || (filterStatus === "past" && eventDate < now);
		const matchesMode = filterMode === "all" || mode === filterMode;

		return matchesSearch && matchesFilter && matchesMode;
	});

	const handleDeleteEvent = async (eventId: string) => {
		if (!confirm("Are you sure you want to delete this event?")) return;

		try {
			const response = await fetch(`/api/events/${eventId}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				throw new Error("Failed to delete event");
			}

			fetchEvents(); // Refresh the list
		} catch (error) {
			console.error("Error deleting event:", error);
			alert("Failed to delete event");
		}
	};

	const getEventStatus = (eventDate: string) => {
		const date = new Date(eventDate);
		const now = new Date();
		return date >= now ? "upcoming" : "past";
	};

	const getStatusBadge = (eventDate: string) => {
		const status = getEventStatus(eventDate);
		return <Badge className={status === "upcoming" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}>{status === "upcoming" ? "Upcoming" : "Past"}</Badge>;
	};

	const handleCloseEventModal = () => {
		setShowEventForm(false);
		setEditingEvent(null);
		fetchEvents(); // Refresh the events list after creating/updating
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
		<DashboardPageLayout title="Events Management" description="Create, edit, and manage organization events" icon="Calendar">
			<div className="space-y-6">
				{/* Header Actions */}
				<div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
					<div className="flex flex-col sm:flex-row gap-3 flex-1">
						<div className="relative flex-1 max-w-md">
							<Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
							<Input placeholder="Search events..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
						</div>
						<div className="flex flex-wrap gap-2">
							<Button variant={filterStatus === "all" ? "default" : "outline"} size="sm" onClick={() => setFilterStatus("all")}>
								All
							</Button>
							<Button variant={filterStatus === "upcoming" ? "default" : "outline"} size="sm" onClick={() => setFilterStatus("upcoming")}>
								Upcoming
							</Button>
							<Button variant={filterStatus === "past" ? "default" : "outline"} size="sm" onClick={() => setFilterStatus("past")}>
								Past
							</Button>
							<span className="hidden sm:inline-block w-px h-6 bg-stone-200 self-center mx-1" aria-hidden="true" />
							<Button variant={filterMode === "all" ? "secondary" : "outline"} size="sm" onClick={() => setFilterMode("all")}>
								All Formats
							</Button>
							<Button variant={filterMode === "physical" ? "secondary" : "outline"} size="sm" onClick={() => setFilterMode("physical")}>
								<MapPin className="w-3.5 h-3.5 mr-1" />
								Physical
							</Button>
							<Button variant={filterMode === "online" ? "secondary" : "outline"} size="sm" onClick={() => setFilterMode("online")}>
								<Video className="w-3.5 h-3.5 mr-1" />
								Online
							</Button>
							<Button variant={filterMode === "hybrid" ? "secondary" : "outline"} size="sm" onClick={() => setFilterMode("hybrid")}>
								<Globe className="w-3.5 h-3.5 mr-1" />
								Hybrid
							</Button>
						</div>
					</div>
					<div className="flex items-center gap-2">
						{canViewRegistrations && (
							<Button asChild variant="outline">
								<Link href={`/${locale}/dashboard/event-registrations`}>
									<Users className="w-4 h-4 mr-2" />
									All Registrations
								</Link>
							</Button>
						)}
						<Button onClick={() => setShowEventForm(true)} className="bg-brand_secondary hover:bg-red-800">
							<Plus className="w-4 h-4 mr-2" />
							Add Event
						</Button>
					</div>
				</div>

				{/* Events Table */}
				<div className="bg-white rounded-lg shadow overflow-hidden">
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow className="bg-gray-50">
									<TableHead className="font-semibold text-gray-900">Event Name</TableHead>
									<TableHead className="font-semibold text-gray-900">Date</TableHead>
									<TableHead className="font-semibold text-gray-900">Time</TableHead>
									<TableHead className="font-semibold text-gray-900">Format &amp; Location</TableHead>
									<TableHead className="font-semibold text-gray-900">Festival</TableHead>
									<TableHead className="font-semibold text-gray-900">Pricing</TableHead>
									{canViewRegistrations && <TableHead className="font-semibold text-gray-900">Registrations</TableHead>}
									<TableHead className="font-semibold text-gray-900">Status</TableHead>
									<TableHead className="font-semibold text-gray-900 text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{filteredEvents.map((event) => (
									<TableRow key={event._id} className="hover:bg-gray-50">
										<TableCell>
											<div className="flex items-center gap-3">
												<div className="w-10 h-10 bg-gray-200 rounded overflow-hidden flex-shrink-0">
													<Image src={event.eventposterUrl || "/pashupatinath.png"} alt={event.eventname} width={40} height={40} className="object-cover" />
												</div>
												<div>
													<div className="font-medium text-gray-900 line-clamp-1">{event.eventname}</div>
													{event.eventdescription && (
														<div className="text-sm text-gray-500 line-clamp-1 max-w-xs">
															<LinkifiedText text={event.eventdescription} />
														</div>
													)}
												</div>
											</div>
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2 text-gray-900">
												<Calendar className="w-4 h-4 text-gray-400" />
												{new Date(event.eventdate).toLocaleDateString()}
											</div>
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2 text-gray-900">
												<Clock className="w-4 h-4 text-gray-400" />
												<span className="text-sm">{event.eventtime || "Not set"}</span>
											</div>
										</TableCell>
										<TableCell>
											{(() => {
												const mode = normalizeEventMode(event.eventMode);
												const safeLink = getSafeMeetingLink(event);
												const label = getEventFormatLabel(event);

												if (mode === "online") {
													return (
														<div className="space-y-1">
															<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 border border-amber-200/80 text-amber-900">
																<Video className="w-3.5 h-3.5" />
																{label}
															</span>
															{safeLink && (
																<a
																	href={safeLink}
																	target="_blank"
																	rel="noopener noreferrer"
																	className="flex items-center gap-1 text-xs text-brand_secondary hover:underline max-w-[200px] truncate"
																>
																	<ExternalLink className="w-3 h-3 shrink-0" />
																	<span className="truncate">Open meeting link</span>
																</a>
															)}
														</div>
													);
												}

												if (mode === "hybrid") {
													return (
														<div className="space-y-1">
															<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-stone-100 border border-stone-200 text-stone-800">
																<Globe className="w-3.5 h-3.5" />
																{label}
															</span>
															{event.eventvenue && (
																<div className="flex items-center gap-1.5 text-xs text-stone-600 max-w-[220px]">
																	<MapPin className="w-3 h-3 text-stone-400 shrink-0" />
																	<span className="truncate">{event.eventvenue}</span>
																</div>
															)}
															{safeLink && (
																<a
																	href={safeLink}
																	target="_blank"
																	rel="noopener noreferrer"
																	className="flex items-center gap-1 text-xs text-brand_secondary hover:underline"
																>
																	<ExternalLink className="w-3 h-3 shrink-0" />
																	<span>Open meeting link</span>
																</a>
															)}
														</div>
													);
												}

												return (
													<div className="flex items-center gap-2 text-gray-900">
														<MapPin className="w-4 h-4 text-gray-400 shrink-0" />
														<span className="text-sm line-clamp-1 max-w-xs">{event.eventvenue || "Not set"}</span>
													</div>
												);
											})()}
										</TableCell>
										<TableCell>
											<div className="space-y-1">
												{typeof event.festivalId === "object" && event.festivalId !== null && event.festivalId?.title ? (
													<Badge variant="outline" className="text-xs">
														{typeof event.festivalId.title === "string"
															? event.festivalId.title
															: event.festivalId.title?.en || event.festivalId.title?.no || event.festivalId.title?.ne || "Unknown Festival"}
													</Badge>
												) : (
													<Badge variant="outline" className="text-xs text-gray-500">
														General Event
													</Badge>
												)}
											</div>
										</TableCell>
										<TableCell>
											{event.memberPrice || event.guestPrice ? (
												<div className="text-sm">
													{event.memberPrice && <div className="text-gray-900">Member: {event.memberPrice} NOK</div>}
													{event.guestPrice && <div className="text-gray-600">Guest: {event.guestPrice} NOK</div>}
												</div>
											) : (
												<span className="text-sm text-gray-500">Free</span>
											)}
										</TableCell>
										{canViewRegistrations && (
											<TableCell>
												<Button asChild variant="outline" size="sm" className="gap-1.5 tabular-nums">
													<Link href={`/${locale}/dashboard/event-registrations?eventId=${event._id}`}>
														<Users className="w-3.5 h-3.5" />
														{registrationCounts[event._id] || 0}
													</Link>
												</Button>
											</TableCell>
										)}
										<TableCell>{getStatusBadge(event.eventdate)}</TableCell>
										<TableCell className="text-right">
											<div className="flex items-center gap-2 justify-end">
												<Button
													variant="outline"
													size="sm"
													onClick={() => {
														setEditingEvent(event);
														setShowEventForm(true);
													}}
												>
													<Edit className="w-4 h-4" />
												</Button>
												<Button variant="outline" size="sm" className="text-red-600 hover:text-brand_secondary hover:border-red-300" onClick={() => handleDeleteEvent(event._id)}>
													<Trash2 className="w-4 h-4" />
												</Button>
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				</div>

				{/* Empty State */}
				{filteredEvents.length === 0 && (
					<div className="text-center py-16">
						<div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-6">
							<Calendar className="w-10 h-10 text-gray-400" />
						</div>
						<h3 className="text-2xl font-semibold text-gray-900 mb-3">{searchTerm || filterStatus !== "all" ? "No Events Found" : "No Events Yet"}</h3>
						<p className="text-gray-600 max-w-md mx-auto mb-8">{searchTerm || filterStatus !== "all" ? "Try adjusting your search or filter criteria." : "Start by creating your first event to get started."}</p>
						{!searchTerm && filterStatus === "all" && (
							<Button onClick={() => setShowEventForm(true)} className="bg-brand_secondary hover:bg-red-800">
								<Plus className="w-4 h-4 mr-2" />
								Create Your First Event
							</Button>
						)}
					</div>
				)}

				{/* Event Form Modal */}
				{showEventForm && (
					<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
						<div className="bg-white rounded-lg p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
							<div className="flex justify-between items-center mb-4">
								<h3 className="text-xl font-semibold">{editingEvent ? "Edit Event" : "Create New Event"}</h3>
								<Button variant="outline" size="sm" onClick={handleCloseEventModal}>
									×
								</Button>
							</div>
							<EventForm
								handleCloseEventModal={handleCloseEventModal}
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								eventToEdit={editingEvent as any}
							/>
						</div>
					</div>
				)}
			</div>
		</DashboardPageLayout>
	);
}
