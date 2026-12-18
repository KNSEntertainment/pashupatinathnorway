"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
	Search,
	Download,
	RefreshCw,
	Users,
	UserCheck,
	UserPlus,
	CreditCard,
	Eye,
	CheckCircle2,
	XCircle,
	Trash2,
	RotateCcw,
	Video,
	Globe,
	MapPin,
	ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { toast } from "@/hooks/use-toast";
import { EventMode, getEventFormatLabel, getSafeMeetingLink, normalizeEventMode } from "@/lib/eventFormat";

interface EventSummary {
	_id: string;
	eventname: string;
	eventdate?: string;
	eventtime?: string;
	eventvenue?: string;
	eventMode?: EventMode;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
	memberPrice?: number;
	guestPrice?: number;
}

interface FamilyMemberEntry {
	name?: string;
	relationship?: string;
}

interface MembershipRefSummary {
	_id: string;
	firstName?: string;
	lastName?: string;
	email?: string;
	membershipId?: string;
}

export interface AdminEventRegistration {
	_id: string;
	registrationId?: string;
	eventId: EventSummary | string | null;
	registrationType: "member" | "guest";
	membershipRef?: MembershipRefSummary | null;
	membershipId?: string;
	attendeeCount: number;
	selectedFamilyMembers?: FamilyMemberEntry[];
	name: string;
	email: string;
	phone?: string;
	address?: string;
	donationAmount: number;
	paymentAmount: number;
	paymentStatus: "pending" | "completed" | "failed" | "free";
	registrationStatus: "registered" | "cancelled";
	checkedIn?: boolean;
	checkedInAt?: string;
	createdAt: string;
	updatedAt: string;
}

interface EventRegistrationsManagerProps {
	initialEventId?: string;
}

const PAYMENT_STATUS_STYLES: Record<AdminEventRegistration["paymentStatus"], string> = {
	completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
	free: "bg-stone-100 text-stone-700 border-stone-200",
	pending: "bg-amber-50 text-amber-900 border-amber-200/80",
	failed: "bg-red-50 text-red-700 border-red-200",
};

const REGISTRATION_STATUS_STYLES: Record<AdminEventRegistration["registrationStatus"], string> = {
	registered: "bg-emerald-50 text-emerald-800 border-emerald-200",
	cancelled: "bg-red-50 text-red-700 border-red-200",
};

function formatNOK(amount: number): string {
	return `${new Intl.NumberFormat("nb-NO").format(amount || 0)} NOK`;
}

function formatDate(dateString?: string): string {
	if (!dateString) return "—";
	const parsed = new Date(dateString);
	if (Number.isNaN(parsed.getTime())) return "—";
	return parsed.toLocaleDateString("en-GB", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
}

function getEventObj(eventId: AdminEventRegistration["eventId"]): EventSummary | null {
	if (eventId && typeof eventId === "object") return eventId;
	return null;
}

function escapeCsvCell(value: unknown): string {
	const str = value == null ? "" : String(value);
	if (/[",\n\r]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export default function EventRegistrationsManager({ initialEventId = "" }: EventRegistrationsManagerProps) {
	const [events, setEvents] = useState<EventSummary[]>([]);
	const [registrations, setRegistrations] = useState<AdminEventRegistration[]>([]);
	const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId);
	const [typeFilter, setTypeFilter] = useState<"all" | "member" | "guest">("all");
	const [statusFilter, setStatusFilter] = useState<"all" | "registered" | "cancelled">("all");
	const [paymentFilter, setPaymentFilter] = useState<"all" | "completed" | "pending" | "free" | "failed">("all");
	const [searchTerm, setSearchTerm] = useState("");
	const [loading, setLoading] = useState(true);
	const [updatingId, setUpdatingId] = useState<string | null>(null);
	const [detailItem, setDetailItem] = useState<AdminEventRegistration | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<AdminEventRegistration | null>(null);

	useEffect(() => {
		setSelectedEventId(initialEventId);
	}, [initialEventId]);

	const fetchEvents = useCallback(async () => {
		try {
			const response = await fetch("/api/events", { cache: "no-store" });
			const data = await response.json();
			if (data.success && Array.isArray(data.events)) {
				setEvents(data.events);
			}
		} catch (error) {
			console.error("Failed to fetch events:", error);
		}
	}, []);

	const fetchRegistrations = useCallback(async () => {
		try {
			setLoading(true);
			const params = new URLSearchParams();
			if (selectedEventId) {
				params.set("eventId", selectedEventId);
			}
			const url = `/api/event-registration${params.toString() ? `?${params.toString()}` : ""}`;
			const response = await fetch(url, { cache: "no-store" });
			if (!response.ok) {
				const err = await response.json().catch(() => ({}));
				throw new Error(err.error || "Failed to load registrations");
			}
			const data = await response.json();
			setRegistrations(Array.isArray(data) ? data : []);
		} catch (error) {
			console.error("Error fetching registrations:", error);
			toast({
				title: "Failed to load registrations",
				description: error instanceof Error ? error.message : "Please try again.",
				variant: "destructive",
			});
			setRegistrations([]);
		} finally {
			setLoading(false);
		}
	}, [selectedEventId]);

	useEffect(() => {
		fetchEvents();
	}, [fetchEvents]);

	useEffect(() => {
		fetchRegistrations();
	}, [fetchRegistrations]);

	const filteredRegistrations = useMemo(() => {
		const q = searchTerm.trim().toLowerCase();
		return registrations.filter((reg) => {
			if (typeFilter !== "all" && reg.registrationType !== typeFilter) return false;
			if (statusFilter !== "all" && reg.registrationStatus !== statusFilter) return false;
			if (paymentFilter !== "all" && reg.paymentStatus !== paymentFilter) return false;

			if (!q) return true;

			const eventObj = getEventObj(reg.eventId);
			const memberIdText = reg.membershipRef?.membershipId || (reg.registrationType === "member" ? reg.membershipId : "");
			const familyText = (reg.selectedFamilyMembers || [])
				.map((fm) => `${fm.name || ""} ${fm.relationship || ""}`)
				.join(" ");

			const searchable = [
				reg.name,
				reg.email,
				reg.phone,
				reg.address,
				memberIdText,
				eventObj?.eventname,
				familyText,
			]
				.filter(Boolean)
				.join(" ")
				.toLowerCase();

			return searchable.includes(q);
		});
	}, [registrations, typeFilter, statusFilter, paymentFilter, searchTerm]);

	const summary = useMemo(() => {
		const active = filteredRegistrations.filter((r) => r.registrationStatus === "registered");
		const totalAttendees = active.reduce((sum, r) => sum + (r.attendeeCount || 1), 0);
		const memberAttendees = active
			.filter((r) => r.registrationType === "member")
			.reduce((sum, r) => sum + (r.attendeeCount || 1), 0);
		const guestAttendees = active
			.filter((r) => r.registrationType === "guest")
			.reduce((sum, r) => sum + (r.attendeeCount || 1), 0);
		const totalFees = active.reduce((sum, r) => sum + (r.paymentAmount || 0), 0);
		const totalDonations = active.reduce((sum, r) => sum + (r.donationAmount || 0), 0);
		const pendingPayments = active.filter((r) => r.paymentStatus === "pending").length;

		return {
			activeCount: active.length,
			totalAttendees,
			memberAttendees,
			guestAttendees,
			totalFees,
			totalDonations,
			pendingPayments,
		};
	}, [filteredRegistrations]);

	const handleUpdateRegistration = async (
		id: string,
		updates: Partial<Pick<AdminEventRegistration, "paymentStatus" | "registrationStatus">>,
		successMessage: string
	) => {
		try {
			setUpdatingId(id);
			const response = await fetch("/api/event-registration", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ id, ...updates }),
			});

			if (!response.ok) {
				const err = await response.json().catch(() => ({}));
				throw new Error(err.error || "Update failed");
			}

			const updated: AdminEventRegistration = await response.json();
			setRegistrations((prev) => prev.map((item) => (item._id === id ? updated : item)));
			if (detailItem?._id === id) {
				setDetailItem(updated);
			}
			toast({ title: successMessage });
		} catch (error) {
			console.error("Failed to update registration:", error);
			toast({
				title: "Update failed",
				description: error instanceof Error ? error.message : "Could not update registration.",
				variant: "destructive",
			});
		} finally {
			setUpdatingId(null);
		}
	};

	const handleDeleteRegistration = async () => {
		if (!deleteTarget) return;
		const id = deleteTarget._id;

		try {
			setUpdatingId(id);
			const response = await fetch(`/api/event-registration?id=${encodeURIComponent(id)}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				const err = await response.json().catch(() => ({}));
				throw new Error(err.error || "Delete failed");
			}

			setRegistrations((prev) => prev.filter((item) => item._id !== id));
			if (detailItem?._id === id) {
				setDetailItem(null);
			}
			toast({ title: "Registration deleted" });
		} catch (error) {
			console.error("Failed to delete registration:", error);
			toast({
				title: "Delete failed",
				description: error instanceof Error ? error.message : "Could not delete registration.",
				variant: "destructive",
			});
		} finally {
			setUpdatingId(null);
			setDeleteTarget(null);
		}
	};

	const handleExportCsv = () => {
		if (filteredRegistrations.length === 0) {
			toast({ title: "No registrations to export" });
			return;
		}

		const headers = [
			"Event",
			"Event Date",
			"Name",
			"Email",
			"Phone",
			"Address",
			"Type",
			"Membership ID",
			"Attendees",
			"Family Members",
			"Fee (NOK)",
			"Donation (NOK)",
			"Payment Status",
			"Registration Status",
			"Checked In",
			"Registered At",
		];

		const rows = filteredRegistrations.map((reg) => {
			const eventObj = getEventObj(reg.eventId);
			const memberId =
				reg.registrationType === "member"
					? reg.membershipRef?.membershipId || reg.membershipId || ""
					: "";
			const familyList = (reg.selectedFamilyMembers || [])
				.map((fm) => (fm.relationship ? `${fm.name} (${fm.relationship})` : fm.name))
				.filter(Boolean)
				.join("; ");

			return [
				eventObj?.eventname || "",
				eventObj?.eventdate ? formatDate(eventObj.eventdate) : "",
				reg.name,
				reg.email,
				reg.phone || "",
				reg.address || "",
				reg.registrationType,
				memberId,
				reg.attendeeCount || 1,
				familyList,
				reg.paymentAmount || 0,
				reg.donationAmount || 0,
				reg.paymentStatus,
				reg.registrationStatus,
				reg.checkedIn ? "Yes" : "No",
				reg.createdAt ? new Date(reg.createdAt).toISOString() : "",
			]
				.map(escapeCsvCell)
				.join(",");
		});

		const csv = [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
		const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		const selectedEvent = events.find((e) => e._id === selectedEventId);
		const fileSlug = selectedEvent
			? selectedEvent.eventname.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
			: "all-events";
		link.href = url;
		link.download = `event-registrations-${fileSlug}.csv`;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		URL.revokeObjectURL(url);
	};

	return (
		<div className="space-y-6">
			{/* Summary Cards */}
			<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 shadow-sm">
					<div className="flex items-center justify-between mb-1">
						<span className="text-sm font-medium text-stone-600">Active Attendees</span>
						<Users className="w-4 h-4 text-stone-500" />
					</div>
					<p className="text-2xl font-bold text-stone-900 tabular-nums">{summary.totalAttendees}</p>
					<p className="text-sm text-stone-600 mt-1 tabular-nums">
						{summary.activeCount} registration{summary.activeCount === 1 ? "" : "s"}
					</p>
				</div>

				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 shadow-sm">
					<div className="flex items-center justify-between mb-1">
						<span className="text-sm font-medium text-stone-600">Members vs Guests</span>
						<UserCheck className="w-4 h-4 text-stone-500" />
					</div>
					<p className="text-2xl font-bold text-stone-900 tabular-nums">
						{summary.memberAttendees} <span className="text-stone-400 font-normal">/</span> {summary.guestAttendees}
					</p>
					<p className="text-sm text-stone-600 mt-1">Member · Guest attendees</p>
				</div>

				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 shadow-sm">
					<div className="flex items-center justify-between mb-1">
						<span className="text-sm font-medium text-stone-600">Fees &amp; Donations</span>
						<CreditCard className="w-4 h-4 text-brand_secondary" />
					</div>
					<p className="text-2xl font-bold text-brand_secondary tabular-nums">
						{formatNOK(summary.totalFees + summary.totalDonations)}
					</p>
					<p className="text-sm text-stone-600 mt-1 tabular-nums">
						Fees {formatNOK(summary.totalFees)} · Donations {formatNOK(summary.totalDonations)}
					</p>
				</div>

				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 shadow-sm">
					<div className="flex items-center justify-between mb-1">
						<span className="text-sm font-medium text-stone-600">Pending Payments</span>
						<UserPlus className="w-4 h-4 text-amber-700" />
					</div>
					<p className="text-2xl font-bold text-stone-900 tabular-nums">{summary.pendingPayments}</p>
					<p className="text-sm text-stone-600 mt-1">Awaiting confirmation</p>
				</div>
			</div>

			{/* Filters & Actions */}
			<div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm space-y-4">
				<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
					<div>
						<label htmlFor="event-filter" className="block text-sm font-medium text-stone-700 mb-1">
							Event
						</label>
						<select
							id="event-filter"
							value={selectedEventId}
							onChange={(e) => setSelectedEventId(e.target.value)}
							className="w-full h-11 px-3 rounded-md border border-stone-200 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
						>
							<option value="">All Events</option>
							{events.map((event) => (
								<option key={event._id} value={event._id}>
									{event.eventname} ({formatDate(event.eventdate)})
								</option>
							))}
						</select>
					</div>

					<div>
						<label htmlFor="search-registrations" className="block text-sm font-medium text-stone-700 mb-1">
							Search
						</label>
						<div className="relative">
							<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
							<Input
								id="search-registrations"
								value={searchTerm}
								onChange={(e) => setSearchTerm(e.target.value)}
								placeholder="Name, email, phone, ID..."
								className="pl-9 h-11 text-base border-stone-200"
							/>
						</div>
					</div>

					<div>
						<label htmlFor="type-filter" className="block text-sm font-medium text-stone-700 mb-1">
							Registration Type
						</label>
						<select
							id="type-filter"
							value={typeFilter}
							onChange={(e) => setTypeFilter(e.target.value as "all" | "member" | "guest")}
							className="w-full h-11 px-3 rounded-md border border-stone-200 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
						>
							<option value="all">All Types</option>
							<option value="member">Members</option>
							<option value="guest">Guests</option>
						</select>
					</div>

					<div className="grid grid-cols-2 gap-2">
						<div>
							<label htmlFor="status-filter" className="block text-sm font-medium text-stone-700 mb-1">
								Status
							</label>
							<select
								id="status-filter"
								value={statusFilter}
								onChange={(e) => setStatusFilter(e.target.value as "all" | "registered" | "cancelled")}
								className="w-full h-11 px-2.5 rounded-md border border-stone-200 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
							>
								<option value="all">All</option>
								<option value="registered">Registered</option>
								<option value="cancelled">Cancelled</option>
							</select>
						</div>

						<div>
							<label htmlFor="payment-filter" className="block text-sm font-medium text-stone-700 mb-1">
								Payment
							</label>
							<select
								id="payment-filter"
								value={paymentFilter}
								onChange={(e) =>
									setPaymentFilter(
										e.target.value as "all" | "completed" | "pending" | "free" | "failed"
									)
								}
								className="w-full h-11 px-2.5 rounded-md border border-stone-200 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
							>
								<option value="all">All</option>
								<option value="completed">Completed</option>
								<option value="pending">Pending</option>
								<option value="free">Free</option>
								<option value="failed">Failed</option>
							</select>
						</div>
					</div>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
					<p className="text-sm text-stone-600 tabular-nums">
						Showing <span className="font-semibold text-stone-900">{filteredRegistrations.length}</span> of{" "}
						<span className="font-semibold text-stone-900">{registrations.length}</span> registration
						{registrations.length === 1 ? "" : "s"}
					</p>
					<div className="flex items-center gap-2">
						<Button variant="outline" onClick={fetchRegistrations} className="gap-2 border-stone-200">
							<RefreshCw className="w-4 h-4" />
							Refresh
						</Button>
						<Button
							onClick={handleExportCsv}
							disabled={filteredRegistrations.length === 0}
							className="gap-2 bg-brand_secondary hover:bg-red-800 text-white"
						>
							<Download className="w-4 h-4" />
							Export CSV
						</Button>
					</div>
				</div>
			</div>

			{/* Registrations Table */}
			<div className="bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
				{loading ? (
					<div className="py-16 flex justify-center">
						<UniversalLoader text="Loading registrations..." />
					</div>
				) : filteredRegistrations.length === 0 ? (
					<div className="py-16 px-4 text-center">
						<Users className="w-10 h-10 text-stone-400 mx-auto mb-3" />
						<h3 className="text-lg font-semibold text-stone-900 mb-1">No Registrations Found</h3>
						<p className="text-sm text-stone-600 max-w-md mx-auto">
							{registrations.length === 0
								? "No one has registered for the selected event yet."
								: "Try clearing or adjusting your search and filters."}
						</p>
					</div>
				) : (
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow className="bg-stone-50/90 border-stone-200">
									<TableHead className="font-semibold text-stone-900">Registrant</TableHead>
									<TableHead className="font-semibold text-stone-900">Event</TableHead>
									<TableHead className="font-semibold text-stone-900">Type</TableHead>
									<TableHead className="font-semibold text-stone-900">Attendees</TableHead>
									<TableHead className="font-semibold text-stone-900">Amount</TableHead>
									<TableHead className="font-semibold text-stone-900">Status</TableHead>
									<TableHead className="font-semibold text-stone-900">Registered</TableHead>
									<TableHead className="font-semibold text-stone-900 text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{filteredRegistrations.map((reg) => {
									const eventObj = getEventObj(reg.eventId);
									const memberId =
										reg.registrationType === "member"
											? reg.membershipRef?.membershipId || reg.membershipId
											: null;
									const familyCount = reg.selectedFamilyMembers?.length || 0;
									const isBusy = updatingId === reg._id;

									return (
										<TableRow key={reg._id} className="hover:bg-stone-50/70 border-stone-200">
											<TableCell>
												<div className="font-medium text-base text-stone-900">{reg.name}</div>
												<div className="text-sm text-stone-600">
													{reg.email}
													{reg.phone ? ` · ${reg.phone}` : ""}
												</div>
											</TableCell>
											<TableCell>
												<div className="font-medium text-sm text-stone-900">
													{eventObj?.eventname || "Unknown Event"}
												</div>
												<div className="text-sm text-stone-500 tabular-nums flex flex-wrap items-center gap-1.5">
													<span>{formatDate(eventObj?.eventdate)}</span>
													{eventObj && (() => {
														const mode = normalizeEventMode(eventObj.eventMode);
														const label = getEventFormatLabel(eventObj);
														return (
															<span className="inline-flex items-center gap-1 text-stone-600">
																<span aria-hidden="true">·</span>
																{mode === "online" ? (
																	<Video className="w-3.5 h-3.5 text-amber-700" />
																) : mode === "hybrid" ? (
																	<Globe className="w-3.5 h-3.5 text-stone-600" />
																) : (
																	<MapPin className="w-3.5 h-3.5 text-stone-400" />
																)}
																{label}
															</span>
														);
													})()}
												</div>
											</TableCell>
											<TableCell>
												<span
													className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-medium border ${
														reg.registrationType === "member"
															? "bg-amber-50 border-amber-200/80 text-amber-900"
															: "bg-stone-100 border-stone-200 text-stone-700"
													}`}
												>
													{reg.registrationType === "member" ? "Member" : "Guest"}
												</span>
												{memberId && (
													<div className="text-sm text-stone-500 font-mono mt-1">{memberId}</div>
												)}
											</TableCell>
											<TableCell>
												<div className="text-base font-medium text-stone-900 tabular-nums">
													{reg.attendeeCount || 1}
												</div>
												{familyCount > 0 && (
													<div className="text-sm text-stone-600">
														+{familyCount} family member{familyCount === 1 ? "" : "s"}
													</div>
												)}
											</TableCell>
											<TableCell>
												<div className="text-base font-semibold text-stone-900 tabular-nums">
													{formatNOK((reg.paymentAmount || 0) + (reg.donationAmount || 0))}
												</div>
												{reg.donationAmount > 0 && (
													<div className="text-sm text-stone-600 tabular-nums">
														Incl. {formatNOK(reg.donationAmount)} donation
													</div>
												)}
											</TableCell>
											<TableCell>
												<div className="flex flex-col gap-1 items-start">
													<span
														className={`inline-flex items-center px-2 py-0.5 rounded-md text-sm font-medium border capitalize ${
															PAYMENT_STATUS_STYLES[reg.paymentStatus]
														}`}
													>
														Pay: {reg.paymentStatus}
													</span>
													<span
														className={`inline-flex items-center px-2 py-0.5 rounded-md text-sm font-medium border capitalize ${
															REGISTRATION_STATUS_STYLES[reg.registrationStatus]
														}`}
													>
														{reg.registrationStatus}
													</span>
													{reg.checkedIn && (
														<span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-medium border bg-emerald-50 text-emerald-800 border-emerald-200">
															Checked In
														</span>
													)}
												</div>
											</TableCell>
											<TableCell className="text-sm text-stone-600 tabular-nums whitespace-nowrap">
												{formatDate(reg.createdAt)}
											</TableCell>
											<TableCell className="text-right">
												<div className="flex items-center justify-end gap-1.5">
													<Button
														variant="outline"
														size="sm"
														onClick={() => setDetailItem(reg)}
														title="View registration details"
														className="border-stone-200"
													>
														<Eye className="w-4 h-4" />
													</Button>
													{reg.paymentStatus === "pending" && (
														<Button
															variant="outline"
															size="sm"
															disabled={isBusy}
															onClick={() =>
																handleUpdateRegistration(
																	reg._id,
																	{ paymentStatus: "completed" },
																	"Payment marked as completed"
																)
															}
															title="Mark payment completed"
															className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
														>
															<CheckCircle2 className="w-4 h-4" />
														</Button>
													)}
													{reg.registrationStatus === "registered" ? (
														<Button
															variant="outline"
															size="sm"
															disabled={isBusy}
															onClick={() =>
																handleUpdateRegistration(
																	reg._id,
																	{ registrationStatus: "cancelled" },
																	"Registration cancelled"
																)
															}
															title="Cancel registration"
															className="border-stone-200 text-stone-700 hover:bg-stone-100"
														>
															<XCircle className="w-4 h-4" />
														</Button>
													) : (
														<Button
															variant="outline"
															size="sm"
															disabled={isBusy}
															onClick={() =>
																handleUpdateRegistration(
																	reg._id,
																	{ registrationStatus: "registered" },
																	"Registration restored"
																)
															}
															title="Restore registration"
															className="border-stone-200 text-stone-700 hover:bg-stone-100"
														>
															<RotateCcw className="w-4 h-4" />
														</Button>
													)}
													<Button
														variant="outline"
														size="sm"
														disabled={isBusy}
														onClick={() => setDeleteTarget(reg)}
														title="Delete registration"
														className="border-stone-200 text-red-600 hover:bg-red-50 hover:border-red-200"
													>
														<Trash2 className="w-4 h-4" />
													</Button>
												</div>
											</TableCell>
										</TableRow>
									);
								})}
							</TableBody>
						</Table>
					</div>
				)}
			</div>

			{/* Registration Details Dialog */}
			<Dialog open={Boolean(detailItem)} onOpenChange={(open) => !open && setDetailItem(null)}>
				<DialogContent className="max-w-lg">
					{detailItem && (
						<>
							<DialogHeader>
								<DialogTitle className="text-xl font-semibold text-stone-900">
									{detailItem.name}
								</DialogTitle>
								<DialogDescription className="text-sm text-stone-600">
									{getEventObj(detailItem.eventId)?.eventname || "Event Registration"} ·{" "}
									{formatDate(detailItem.createdAt)}
								</DialogDescription>
							</DialogHeader>

							<div className="space-y-4 text-sm text-stone-700 mt-2">
								<div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-stone-50/70 border border-stone-200">
									<div>
										<span className="text-stone-500 block">Email</span>
										<span className="font-medium text-stone-900 break-all">{detailItem.email}</span>
									</div>
									<div>
										<span className="text-stone-500 block">Phone</span>
										<span className="font-medium text-stone-900">{detailItem.phone || "—"}</span>
									</div>
									<div className="col-span-2">
										<span className="text-stone-500 block">Address</span>
										<span className="font-medium text-stone-900">{detailItem.address || "—"}</span>
									</div>
									<div>
										<span className="text-stone-500 block">Type</span>
										<span className="font-medium text-stone-900 capitalize">
											{detailItem.registrationType}
											{detailItem.registrationType === "member" &&
											(detailItem.membershipRef?.membershipId || detailItem.membershipId)
												? ` (${detailItem.membershipRef?.membershipId || detailItem.membershipId})`
												: ""}
										</span>
									</div>
									<div>
										<span className="text-stone-500 block">Total Attendees</span>
										<span className="font-medium text-stone-900 tabular-nums">
											{detailItem.attendeeCount || 1}
										</span>
									</div>
									{(() => {
										const ev = getEventObj(detailItem.eventId);
										if (!ev) return null;
										const mode = normalizeEventMode(ev.eventMode);
										const safeLink = getSafeMeetingLink(ev);
										return (
											<div className="col-span-2 pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
												<div>
													<span className="text-stone-500 block">Event Format</span>
													<span className="font-medium text-stone-900">{getEventFormatLabel(ev)}</span>
													{mode !== "online" && ev.eventvenue ? (
														<span className="block text-stone-600 mt-0.5">{ev.eventvenue}</span>
													) : null}
												</div>
												{safeLink && (
													<a
														href={safeLink}
														target="_blank"
														rel="noopener noreferrer"
														className="inline-flex items-center gap-1.5 text-sm font-medium text-brand_secondary hover:underline"
													>
														<ExternalLink className="w-4 h-4" />
														Open meeting link
													</a>
												)}
											</div>
										);
									})()}
								</div>

								{detailItem.selectedFamilyMembers && detailItem.selectedFamilyMembers.length > 0 && (
									<div className="p-3.5 rounded-lg bg-stone-50/70 border border-stone-200">
										<span className="font-semibold text-stone-900 block mb-2">
											Included Family Members
										</span>
										<ul className="space-y-1">
											{detailItem.selectedFamilyMembers.map((fm, idx) => (
												<li key={idx} className="flex justify-between text-stone-700">
													<span>{fm.name || "Unnamed"}</span>
													{fm.relationship && (
														<span className="text-stone-500 capitalize">{fm.relationship}</span>
													)}
												</li>
											))}
										</ul>
									</div>
								)}

								<div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-stone-50/70 border border-stone-200">
									<div>
										<span className="text-stone-500 block">Registration Fee</span>
										<span className="font-semibold text-stone-900 tabular-nums">
											{formatNOK(detailItem.paymentAmount || 0)}
										</span>
									</div>
									<div>
										<span className="text-stone-500 block">Donation</span>
										<span className="font-semibold text-stone-900 tabular-nums">
											{formatNOK(detailItem.donationAmount || 0)}
										</span>
									</div>
									<div>
										<span className="text-stone-500 block">Payment Status</span>
										<span className="font-medium text-stone-900 capitalize">
											{detailItem.paymentStatus}
										</span>
									</div>
									<div>
										<span className="text-stone-500 block">Registration Status</span>
										<span className="font-medium text-stone-900 capitalize">
											{detailItem.registrationStatus}
										</span>
									</div>
									<div>
										<span className="text-stone-500 block">Attendance</span>
										<span className="font-medium text-stone-900">
											{detailItem.checkedIn
												? `Checked in${detailItem.checkedInAt ? ` (${formatDate(detailItem.checkedInAt)})` : ""}`
												: "Not checked in"}
										</span>
									</div>
								</div>

								<div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-stone-200">
									{detailItem.paymentStatus === "pending" && (
										<Button
											size="sm"
											disabled={updatingId === detailItem._id}
											onClick={() =>
												handleUpdateRegistration(
													detailItem._id,
													{ paymentStatus: "completed" },
													"Payment marked as completed"
												)
											}
											className="bg-emerald-700 hover:bg-emerald-800 text-white"
										>
											Mark Payment Completed
										</Button>
									)}
									{detailItem.registrationStatus === "registered" ? (
										<Button
											variant="outline"
											size="sm"
											disabled={updatingId === detailItem._id}
											onClick={() =>
												handleUpdateRegistration(
													detailItem._id,
													{ registrationStatus: "cancelled" },
													"Registration cancelled"
												)
											}
										>
											Cancel Registration
										</Button>
									) : (
										<Button
											variant="outline"
											size="sm"
											disabled={updatingId === detailItem._id}
											onClick={() =>
												handleUpdateRegistration(
													detailItem._id,
													{ registrationStatus: "registered" },
													"Registration restored"
												)
											}
										>
											Restore Registration
										</Button>
									)}
								</div>
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>

			{/* Delete Confirmation Dialog */}
			<AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete event registration?</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently removes {deleteTarget?.name}&apos;s registration record. If you want to keep a
							record of the cancellation instead, use Cancel Registration.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep</AlertDialogCancel>
						<AlertDialogAction
							onClick={handleDeleteRegistration}
							className="bg-brand_secondary hover:bg-red-800 text-white"
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
