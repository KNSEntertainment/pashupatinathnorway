"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import {
	Loader2,
	Users,
	Calendar,
	CheckCircle2,
	Download,
	Search,
	QrCode,
	UserCheck,
	Trash2,
} from "lucide-react";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import UniversalLoader from "@/components/ui/UniversalLoader";
import AttendanceScanner from "@/components/AttendanceScanner";
import { hasAdminAccess } from "@/lib/roles";

interface EventItem {
	_id: string;
	eventname: string;
	eventdescription?: string;
	eventvenue?: string;
	eventdate?: string;
	eventtime?: string;
	enableAttendance: boolean;
	attendanceStatus: "not_started" | "active" | "closed";
	maxAttendees?: number;
	createdAt: string;
}

interface AttendanceRecord {
	_id: string;
	eventId: string;
	memberId?: string;
	registrationRef?: string;
	registrationCode?: string;
	membershipId?: string;
	attendeeType?: "member" | "guest";
	attendeeCount?: number;
	checkInSource?: string;
	memberName: string;
	memberEmail?: string;
	checkInTime: string;
	markedBy: string;
	scannerName?: string;
	scannerRole?: string;
	notes?: string;
	createdAt: string;
}

interface MemberSearchResult {
	_id: string;
	membershipId?: string;
	fullName: string;
	email: string;
	phone?: string;
	membershipStatus: string;
	createdAt: string;
}

interface PreRegisteredAttendee {
	_id: string;
	registrationId?: string;
	name: string;
	email: string;
	phone?: string;
	registrationType: "member" | "guest";
	registrationStatus: "registered" | "cancelled";
	paymentStatus: string;
	attendeeCount: number;
	checkedIn?: boolean;
	checkedInAt?: string;
	membershipRef?: {
		membershipId?: string;
	} | null;
	membershipId?: string;
}

const SOURCE_LABELS: Record<string, string> = {
	event_pass_qr: "Event QR",
	member_card_qr: "ID Card QR",
	manual_search: "Member Search",
	registration_manual: "Registration List",
};

function escapeCsvCell(value: unknown): string {
	const str = value == null ? "" : String(value);
	if (/[",\n\r]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export default function AttendanceDashboard() {
	const { data: session, status } = useSession();
	const canClearAttendance = hasAdminAccess(session?.user?.role);

	const [events, setEvents] = useState<EventItem[]>([]);
	const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
	const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
	const [totalCheckedInHeadcount, setTotalCheckedInHeadcount] = useState<number>(0);
	const [registrations, setRegistrations] = useState<PreRegisteredAttendee[]>([]);
	const [loading, setLoading] = useState(true);
	const [updatingEvent, setUpdatingEvent] = useState<string | null>(null);
	const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
	const [showExportModal, setShowExportModal] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [showClearRecordsDialog, setShowClearRecordsDialog] = useState(false);

	// Check-in tabs & search
	const [checkInTab, setCheckInTab] = useState<"registrations" | "members">("registrations");
	const [regSearch, setRegSearch] = useState("");
	const [memberSearchQuery, setMemberSearchQuery] = useState("");
	const [searchingMembers, setSearchingMembers] = useState(false);
	const [memberResults, setMemberResults] = useState<MemberSearchResult[]>([]);
	const [checkingInId, setCheckingInId] = useState<string | null>(null);

	const fetchEvents = useCallback(async () => {
		try {
			const response = await fetch("/api/events", { cache: "no-store" });
			if (response.ok) {
				const data = await response.json();
				setEvents(data.events || []);
			}
		} catch (error) {
			console.error("Error fetching events:", error);
			setFeedback({ type: "error", message: "Failed to fetch events" });
		} finally {
			setLoading(false);
		}
	}, []);

	const fetchAttendanceRecords = useCallback(async (eventId: string) => {
		try {
			const response = await fetch(`/api/attendance/mark?eventId=${encodeURIComponent(eventId)}`, {
				cache: "no-store",
			});
			if (response.ok) {
				const result = await response.json();
				setAttendanceRecords(result.attendance || []);
				setTotalCheckedInHeadcount(result.totalAttendees ?? (result.attendance || []).length);
			}
		} catch (error) {
			console.error("Error fetching attendance records:", error);
		}
	}, []);

	const fetchEventRegistrations = useCallback(async (eventId: string) => {
		try {
			const response = await fetch(`/api/event-registration?eventId=${encodeURIComponent(eventId)}`, {
				cache: "no-store",
			});
			if (response.ok) {
				const data = await response.json();
				setRegistrations(Array.isArray(data) ? data : []);
			}
		} catch (error) {
			console.error("Error fetching event registrations:", error);
		}
	}, []);

	useEffect(() => {
		if (status === "authenticated") {
			fetchEvents();
		}
	}, [status, fetchEvents]);

	useEffect(() => {
		if (selectedEvent) {
			fetchAttendanceRecords(selectedEvent._id);
			fetchEventRegistrations(selectedEvent._id);
		} else {
			setAttendanceRecords([]);
			setTotalCheckedInHeadcount(0);
			setRegistrations([]);
		}
	}, [selectedEvent, fetchAttendanceRecords, fetchEventRegistrations]);

	// Debounced walk-in member search
	useEffect(() => {
		const trimmed = memberSearchQuery.trim();
		if (!trimmed) {
			setMemberResults([]);
			return;
		}
		const handle = setTimeout(async () => {
			setSearchingMembers(true);
			try {
				const response = await fetch(`/api/members/search?query=${encodeURIComponent(trimmed)}`);
				if (response.ok) {
					const data = await response.json();
					setMemberResults(data.members || []);
				} else {
					setMemberResults([]);
				}
			} catch {
				setMemberResults([]);
			} finally {
				setSearchingMembers(false);
			}
		}, 300);
		return () => clearTimeout(handle);
	}, [memberSearchQuery]);

	const activeRegistrations = useMemo(
		() => registrations.filter((r) => r.registrationStatus === "registered"),
		[registrations]
	);

	const filteredRegistrations = useMemo(() => {
		const q = regSearch.trim().toLowerCase();
		if (!q) return activeRegistrations;
		return activeRegistrations.filter((r) => {
			const memberId = r.membershipRef?.membershipId || (r.registrationType === "member" ? r.membershipId : "");
			return [r.name, r.email, r.phone, r.registrationId, memberId]
				.filter(Boolean)
				.join(" ")
				.toLowerCase()
				.includes(q);
		});
	}, [activeRegistrations, regSearch]);

	const registrationStats = useMemo(() => {
		const totalRegisteredAttendees = activeRegistrations.reduce((s, r) => s + (r.attendeeCount || 1), 0);
		const checkedInRegs = activeRegistrations.filter((r) => r.checkedIn).length;
		return {
			totalRegistered: activeRegistrations.length,
			totalRegisteredAttendees,
			checkedInRegs,
		};
	}, [activeRegistrations]);

	const handleManualRegistrationCheckIn = async (reg: PreRegisteredAttendee) => {
		if (!selectedEvent) return;
		setCheckingInId(reg._id);
		setFeedback(null);

		try {
			const response = await fetch("/api/attendance/checkin", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					eventId: selectedEvent._id,
					registrationId: reg._id,
					notes: `Checked in from registration list at ${selectedEvent.eventname}`,
				}),
			});
			const result = await response.json();
			if (response.ok) {
				setFeedback({
					type: "success",
					message:
						(reg.attendeeCount || 1) > 1
							? `Checked in ${reg.name} (${reg.attendeeCount} attendees)`
							: `Checked in ${reg.name}`,
				});
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
			} else if (response.status === 409) {
				const time = result.checkInTime ? ` at ${new Date(result.checkInTime).toLocaleTimeString()}` : "";
				setFeedback({ type: "error", message: `Attendance already marked for ${reg.name}${time}` });
			} else {
				setFeedback({ type: "error", message: result.error || "Failed to mark attendance" });
			}
		} catch {
			setFeedback({ type: "error", message: "Network error while marking attendance" });
		} finally {
			setCheckingInId(null);
		}
	};

	const handleManualMemberCheckIn = async (member: MemberSearchResult) => {
		if (!selectedEvent) return;
		setCheckingInId(member._id);
		setFeedback(null);

		try {
			const response = await fetch("/api/attendance/checkin", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					eventId: selectedEvent._id,
					memberId: member._id,
					notes: `Manual member check-in at ${selectedEvent.eventname}`,
				}),
			});
			const result = await response.json();
			if (response.ok) {
				setFeedback({ type: "success", message: `Checked in ${member.fullName}` });
				setMemberResults([]);
				setMemberSearchQuery("");
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
			} else if (response.status === 409) {
				const time = result.checkInTime ? ` at ${new Date(result.checkInTime).toLocaleTimeString()}` : "";
				setFeedback({ type: "error", message: `Attendance already marked for ${member.fullName}${time}` });
			} else {
				setFeedback({ type: "error", message: result.error || "Failed to mark attendance" });
			}
		} catch {
			setFeedback({ type: "error", message: "Network error while marking attendance" });
		} finally {
			setCheckingInId(null);
		}
	};

	const updateEventAttendance = async (eventId: string, updates: Partial<EventItem>) => {
		setUpdatingEvent(eventId);
		try {
			const response = await fetch(`/api/events/${eventId}/attendance`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(updates),
			});
			if (response.ok) {
				setEvents((prev) => prev.map((ev) => (ev._id === eventId ? { ...ev, ...updates } : ev)));
				setSelectedEvent((prev) => (prev && prev._id === eventId ? { ...prev, ...updates } : prev));
			} else {
				const err = await response.json().catch(() => ({}));
				setFeedback({ type: "error", message: err.error || "Failed to update event attendance status" });
			}
		} catch {
			setFeedback({ type: "error", message: "Failed to update event attendance status" });
		} finally {
			setUpdatingEvent(null);
		}
	};

	const handleAttendanceToggle = async (event: EventItem) => {
		if (!event.enableAttendance) {
			await updateEventAttendance(event._id, { enableAttendance: true, attendanceStatus: "active" });
		} else if (event.attendanceStatus === "active") {
			await updateEventAttendance(event._id, { enableAttendance: false, attendanceStatus: "not_started" });
		} else {
			await updateEventAttendance(event._id, { attendanceStatus: "active" });
		}
	};

	const getAttendanceButtonText = (event: EventItem) => {
		if (!event.enableAttendance) return "Enable Attendance";
		if (event.attendanceStatus === "active") return "Stop Attendance";
		return "Start Attendance";
	};

	const clearAllAttendanceRecords = async () => {
		if (!selectedEvent) return;
		try {
			const response = await fetch(`/api/events/${selectedEvent._id}/attendance/clear`, {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
			});

			if (response.ok) {
				setAttendanceRecords([]);
				setTotalCheckedInHeadcount(0);
				fetchEventRegistrations(selectedEvent._id);
				setFeedback({ type: "success", message: `Cleared all attendance records for ${selectedEvent.eventname}` });
			} else {
				const errorData = await response.json();
				setFeedback({ type: "error", message: errorData.error || "Failed to clear attendance records" });
			}
		} catch {
			setFeedback({ type: "error", message: "Failed to clear attendance records" });
		}
	};

	const confirmExport = async () => {
		if (!selectedEvent || attendanceRecords.length === 0) return;
		setExporting(true);
		setShowExportModal(false);

		try {
			await fetch("/api/audit-logs", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "export_attendance",
					details: {
						eventId: selectedEvent._id,
						eventName: selectedEvent.eventname,
						recordCount: attendanceRecords.length,
						eventDate: selectedEvent.eventdate,
					},
				}),
			});

			const headers = [
				"Name",
				"Email",
				"Type",
				"Party Size",
				"Registration ID",
				"Membership ID",
				"Check-in Source",
				"Check-in Time",
				"Checked In By",
				"Scanner Role",
				"Notes",
			];

			const rows = attendanceRecords.map((record) =>
				[
					record.memberName,
					record.memberEmail || "",
					record.attendeeType || "member",
					record.attendeeCount || 1,
					record.registrationCode || "",
					record.membershipId || "",
					SOURCE_LABELS[record.checkInSource || ""] || record.checkInSource || "",
					new Date(record.checkInTime).toLocaleString(),
					record.scannerName || "Unknown",
					record.scannerRole || "",
					record.notes || "",
				]
					.map(escapeCsvCell)
					.join(",")
			);

			const csvContent = [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
			const blob = new Blob([`\uFEFF${csvContent}`], { type: "text/csv;charset=utf-8;" });
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `attendance-${selectedEvent.eventname.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.csv`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			window.URL.revokeObjectURL(url);

			await fetch("/api/audit-logs", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "export_attendance",
					status: "completed",
					details: {
						eventId: selectedEvent._id,
						eventName: selectedEvent.eventname,
						recordCount: attendanceRecords.length,
						eventDate: selectedEvent.eventdate,
					},
				}),
			});
		} catch (error) {
			console.error("Export failed:", error);
			setFeedback({ type: "error", message: "Failed to export attendance data" });
		} finally {
			setExporting(false);
		}
	};

	if (status === "loading" || loading) {
		return (
			<div className="flex items-center justify-center min-h-64">
				<UniversalLoader />
			</div>
		);
	}

	const isAttendanceActive = Boolean(
		selectedEvent && selectedEvent.enableAttendance && selectedEvent.attendanceStatus === "active"
	);

	return (
		<DashboardPageLayout
			title="Attendance Management"
			description="Scan Event QR passes or Member ID cards, check in pre-registered guests & members, and track live headcount"
			icon="QrCode"
		>
			{/* Event Selection & Controls */}
			<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
				<div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
					<div className="flex-1">
						<label htmlFor="attendance-event-select" className="block text-sm font-medium text-stone-700 mb-1.5">
							Select Event
						</label>
						{events.length === 0 ? (
							<p className="text-sm text-stone-500">No events available.</p>
						) : (
							<select
								id="attendance-event-select"
								value={selectedEvent?._id || ""}
								onChange={(e) => {
									const ev = events.find((item) => item._id === e.target.value) || null;
									setSelectedEvent(ev);
									setFeedback(null);
								}}
								className="w-full h-11 px-3 border border-stone-200 rounded-lg bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
							>
								<option value="">Choose an event to start check-in...</option>
								{events.map((event) => (
									<option key={event._id} value={event._id}>
										{event.eventname}
										{event.eventdate ? ` · ${event.eventdate}` : ""}
										{event.enableAttendance && event.attendanceStatus === "active" ? " (Active)" : ""}
									</option>
								))}
							</select>
						)}
					</div>

					{selectedEvent && (
						<div className="flex items-center gap-3">
							<span
								className={`inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium border ${
									isAttendanceActive
										? "bg-emerald-50 border-emerald-200 text-emerald-800"
										: "bg-stone-100 border-stone-200 text-stone-700"
								}`}
							>
								{isAttendanceActive ? "Check-in Active" : "Check-in Paused"}
							</span>
							<Button
								onClick={() => handleAttendanceToggle(selectedEvent)}
								disabled={updatingEvent === selectedEvent._id}
								className={`h-11 px-5 text-base font-medium ${
									isAttendanceActive
										? "bg-stone-800 hover:bg-stone-900 text-white"
										: "bg-brand_secondary hover:bg-red-800 text-white"
								}`}
							>
								{getAttendanceButtonText(selectedEvent)}
							</Button>
						</div>
					)}
				</div>

				{selectedEvent && (
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-stone-100">
						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
							<p className="text-sm text-stone-600">Checked-In Attendees</p>
							<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
								{totalCheckedInHeadcount}
								{selectedEvent.maxAttendees ? (
									<span className="text-sm font-normal text-stone-500"> / {selectedEvent.maxAttendees}</span>
								) : null}
							</p>
						</div>
						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
							<p className="text-sm text-stone-600">Pre-Registered Checked In</p>
							<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
								{registrationStats.checkedInRegs}{" "}
								<span className="text-sm font-normal text-stone-500">
									/ {registrationStats.totalRegistered} ({registrationStats.totalRegisteredAttendees} ppl)
								</span>
							</p>
						</div>
						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
							<p className="text-sm text-stone-600">Check-In Entries</p>
							<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
								{attendanceRecords.length}
							</p>
						</div>
					</div>
				)}
			</div>

			{feedback && (
				<Alert
					className={
						feedback.type === "success"
							? "border-emerald-200 bg-emerald-50"
							: "border-red-200 bg-red-50"
					}
				>
					<AlertDescription
						className={`text-sm font-medium ${
							feedback.type === "success" ? "text-emerald-800" : "text-red-800"
						}`}
					>
						{feedback.message}
					</AlertDescription>
				</Alert>
			)}

			{!selectedEvent ? (
				<div className="bg-white border border-stone-200 rounded-xl p-12 text-center shadow-sm">
					<Calendar className="w-10 h-10 text-stone-400 mx-auto mb-3" />
					<h2 className="text-lg font-semibold text-stone-900 mb-1">Select an Event</h2>
					<p className="text-sm text-stone-600">
						Choose an event above to start QR code scanning and attendee check-in.
					</p>
				</div>
			) : (
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
					{/* Left: QR Scanner + Manual Check-in */}
					<div className="lg:col-span-6 space-y-6">
						{/* QR Scanner Card */}
						<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
							<div className="flex items-center justify-between">
								<div>
									<h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
										<QrCode className="w-5 h-5 text-brand_secondary" />
										QR Pass &amp; ID Card Scanner
									</h2>
									<p className="text-sm text-stone-600 mt-0.5">
										Supports Event Registration QR passes (members &amp; guests) and Member ID cards.
									</p>
								</div>
							</div>

							{!isAttendanceActive ? (
								<div className="p-4 rounded-lg bg-amber-50 border border-amber-200/80 text-sm text-amber-900">
									Click <strong>{getAttendanceButtonText(selectedEvent)}</strong> above to activate QR scanning and check-in for this event.
								</div>
							) : (
								<AttendanceScanner
									eventId={selectedEvent._id}
									eventName={selectedEvent.eventname}
									disabled={!isAttendanceActive}
									onAttendanceMarked={() => {
										fetchAttendanceRecords(selectedEvent._id);
										fetchEventRegistrations(selectedEvent._id);
									}}
								/>
							)}
						</div>

						{/* Manual Check-In Tabs (Pre-Registered & Walk-In Members) */}
						<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
							<div className="flex border-b border-stone-200 gap-4">
								<button
									type="button"
									onClick={() => setCheckInTab("registrations")}
									className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
										checkInTab === "registrations"
											? "border-brand_secondary text-stone-900"
											: "border-transparent text-stone-500 hover:text-stone-800"
									}`}
								>
									Pre-Registered ({activeRegistrations.length})
								</button>
								<button
									type="button"
									onClick={() => setCheckInTab("members")}
									className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
										checkInTab === "members"
											? "border-brand_secondary text-stone-900"
											: "border-transparent text-stone-500 hover:text-stone-800"
									}`}
								>
									Walk-In Member Search
								</button>
							</div>

							{checkInTab === "registrations" ? (
								<div className="space-y-3">
									<div className="relative">
										<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
										<Input
											value={regSearch}
											onChange={(e) => setRegSearch(e.target.value)}
											placeholder="Search registered name, email, or REG ID..."
											className="pl-9 h-11 text-base border-stone-200"
										/>
									</div>

									{filteredRegistrations.length === 0 ? (
										<p className="text-sm text-stone-500 text-center py-6">
											{activeRegistrations.length === 0
												? "No pre-registrations for this event yet."
												: "No registered attendees match your search."}
										</p>
									) : (
										<div className="space-y-2 max-h-96 overflow-y-auto pr-1">
											{filteredRegistrations.map((reg) => (
												<div
													key={reg._id}
													className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 flex items-center justify-between gap-3"
												>
													<div className="min-w-0">
														<div className="flex flex-wrap items-center gap-2">
															<span className="font-medium text-base text-stone-900 truncate">
																{reg.name}
															</span>
															<span
																className={`text-xs px-2 py-0.5 rounded border font-medium ${
																	reg.registrationType === "member"
																		? "bg-amber-50 border-amber-200/80 text-amber-900"
																		: "bg-white border-stone-200 text-stone-700"
																}`}
															>
																{reg.registrationType === "member" ? "Member" : "Guest"}
															</span>
															{reg.attendeeCount > 1 && (
																<span className="text-xs px-2 py-0.5 rounded bg-stone-200/70 text-stone-800 tabular-nums">
																	{reg.attendeeCount} attendees
																</span>
															)}
														</div>
														<p className="text-sm text-stone-600 truncate">
															{reg.email}
															{reg.registrationId ? ` · ${reg.registrationId}` : ""}
														</p>
													</div>

													{reg.checkedIn ? (
														<span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0">
															<CheckCircle2 className="w-4 h-4" />
															Checked In
														</span>
													) : (
														<Button
															size="sm"
															disabled={!isAttendanceActive || checkingInId === reg._id}
															onClick={() => handleManualRegistrationCheckIn(reg)}
															className="bg-brand_secondary hover:bg-red-800 text-white shrink-0"
														>
															{checkingInId === reg._id ? "..." : "Check In"}
														</Button>
													)}
												</div>
											))}
										</div>
									)}
								</div>
							) : (
								<div className="space-y-3">
									<div className="relative">
										<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
										<Input
											value={memberSearchQuery}
											onChange={(e) => setMemberSearchQuery(e.target.value)}
											placeholder="Search approved member by name, email, phone, or ID..."
											className="pl-9 h-11 text-base border-stone-200"
										/>
										{searchingMembers && (
											<Loader2 className="w-4 h-4 animate-spin text-stone-500 absolute right-3 top-1/2 -translate-y-1/2" />
										)}
									</div>

									{memberResults.length > 0 ? (
										<div className="space-y-2 max-h-80 overflow-y-auto">
											{memberResults.map((member) => (
												<div
													key={member._id}
													className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 flex items-center justify-between gap-3"
												>
													<div className="min-w-0">
														<p className="font-medium text-base text-stone-900 truncate">
															{member.fullName}
														</p>
														<p className="text-sm text-stone-600 truncate">
															{member.email}
															{member.membershipId ? ` · ${member.membershipId}` : ""}
														</p>
													</div>
													<Button
														size="sm"
														disabled={!isAttendanceActive || checkingInId === member._id}
														onClick={() => handleManualMemberCheckIn(member)}
														className="bg-brand_secondary hover:bg-red-800 text-white shrink-0"
													>
														{checkingInId === member._id ? "..." : "Check In"}
													</Button>
												</div>
											))}
										</div>
									) : memberSearchQuery.trim() && !searchingMembers ? (
										<p className="text-sm text-stone-500 text-center py-6">No approved members found.</p>
									) : (
										<p className="text-sm text-stone-500 text-center py-6">
											Type a member&apos;s name, email, phone, or Membership ID for walk-in check-in.
										</p>
									)}
								</div>
							)}
						</div>
					</div>

					{/* Right: Live Check-in Log */}
					<div className="lg:col-span-6">
						<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div>
									<h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
										<UserCheck className="w-5 h-5 text-emerald-700" />
										Checked-In List ({totalCheckedInHeadcount})
									</h2>
									<p className="text-sm text-stone-600">
										{attendanceRecords.length} check-in record{attendanceRecords.length === 1 ? "" : "s"}
									</p>
								</div>
								<div className="flex items-center gap-2">
									{attendanceRecords.length > 0 && (
										<>
											{canClearAttendance && (
												<Button
													variant="outline"
													size="sm"
													onClick={() => setShowClearRecordsDialog(true)}
													disabled={updatingEvent === selectedEvent._id}
													className="border-red-200 text-red-700 hover:bg-red-50 gap-1.5"
												>
													<Trash2 className="w-4 h-4" />
													Clear
												</Button>
											)}
											<Button
												variant="outline"
												size="sm"
												onClick={() => setShowExportModal(true)}
												disabled={exporting}
												className="border-stone-200 gap-1.5"
											>
												{exporting ? (
													<Loader2 className="w-4 h-4 animate-spin" />
												) : (
													<Download className="w-4 h-4" />
												)}
												Export CSV
											</Button>
										</>
									)}
								</div>
							</div>

							{attendanceRecords.length === 0 ? (
								<div className="py-12 text-center">
									<Users className="w-10 h-10 text-stone-300 mx-auto mb-2" />
									<p className="text-base font-medium text-stone-700">No check-ins yet</p>
									<p className="text-sm text-stone-500 mt-1">
										Scan a QR pass or check in attendees from the left panel.
									</p>
								</div>
							) : (
								<div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
									{attendanceRecords.map((record) => (
										<div
											key={record._id}
											className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/70 flex items-start justify-between gap-3"
										>
											<div className="min-w-0">
												<div className="flex flex-wrap items-center gap-2">
													<span className="font-semibold text-base text-stone-900">
														{record.memberName}
													</span>
													<span
														className={`text-xs px-2 py-0.5 rounded border font-medium ${
															record.attendeeType === "guest"
																? "bg-white border-stone-200 text-stone-700"
																: "bg-amber-50 border-amber-200/80 text-amber-900"
														}`}
													>
														{record.attendeeType === "guest" ? "Guest" : "Member"}
													</span>
													{(record.attendeeCount || 1) > 1 && (
														<span className="text-xs px-2 py-0.5 rounded bg-stone-200/70 text-stone-800 tabular-nums">
															{record.attendeeCount} attendees
														</span>
													)}
												</div>
												<div className="text-sm text-stone-600 mt-0.5 tabular-nums">
													{new Date(record.checkInTime).toLocaleTimeString()}
													{record.checkInSource &&
														` · ${SOURCE_LABELS[record.checkInSource] || record.checkInSource}`}
													{record.scannerName && ` · By ${record.scannerName}`}
												</div>
											</div>
											<CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
										</div>
									))}
								</div>
							)}
						</div>
					</div>
				</div>
			)}

			{/* Export Confirmation Modal */}
			<AlertDialog open={showExportModal} onOpenChange={setShowExportModal}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Export Attendance Data</AlertDialogTitle>
						<AlertDialogDescription>
							Export {attendanceRecords.length} attendance records ({totalCheckedInHeadcount} total attendees) for &quot;{selectedEvent?.eventname}&quot;? This action is recorded in the audit log.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={exporting}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={confirmExport}
							disabled={exporting}
							className="bg-brand_secondary hover:bg-red-800 text-white"
						>
							{exporting ? "Exporting..." : "Export CSV"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Clear Records Confirmation Modal */}
			<AlertDialog open={showClearRecordsDialog} onOpenChange={setShowClearRecordsDialog}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Clear All Attendance Records</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently deletes {attendanceRecords.length} attendance records for &quot;{selectedEvent?.eventname}&quot; and resets checked-in flags on registrations. This action is logged in the audit system.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								clearAllAttendanceRecords();
								setShowClearRecordsDialog(false);
							}}
							className="bg-brand_secondary hover:bg-red-800 text-white"
						>
							Clear All Records
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</DashboardPageLayout>
	);
}
