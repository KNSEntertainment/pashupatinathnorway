"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";
import QRCode from "qrcode";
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
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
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
	UserPlus,
	Copy,
	Check,
	Printer,
	RefreshCw,
	Globe,
	Minus,
	Plus,
} from "lucide-react";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import UniversalLoader from "@/components/ui/UniversalLoader";
import AttendanceScanner from "@/components/AttendanceScanner";
import { hasAdminAccess } from "@/lib/roles";
import { hasOnlineAccess, isPaidEvent, normalizeEventMode } from "@/lib/eventFormat";

interface EventItem {
	_id: string;
	eventname: string;
	eventdescription?: string;
	eventvenue?: string;
	eventdate?: string;
	eventtime?: string;
	eventMode?: "physical" | "online" | "hybrid";
	onlinePlatform?: string;
	memberPrice?: number;
	guestPrice?: number;
	enableAttendance: boolean;
	attendanceStatus: "not_started" | "active" | "closed";
	maxAttendees?: number;
	createdAt: string;
}

interface AttendanceRecord {
	_id: string;
	eventId: string;
	memberId?: string | { _id?: string; membershipId?: string; email?: string; phone?: string };
	registrationRef?: string;
	registrationCode?: string;
	membershipId?: string;
	attendeeType?: "member" | "guest";
	attendeeCount?: number;
	attendanceMode?: "in_person" | "online";
	checkInSource?: string;
	memberName: string;
	memberEmail?: string;
	memberPhone?: string;
	normalizedEmail?: string;
	normalizedPhone?: string;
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
		_id?: string;
		membershipId?: string;
	} | null;
	membershipId?: string;
}

const SOURCE_LABELS: Record<string, string> = {
	event_pass_qr: "Event QR",
	member_card_qr: "ID Card QR",
	manual_search: "Member Search",
	registration_manual: "Registration List",
	walk_in_guest: "Walk-In Guest",
	self_qr_checkin: "Self QR",
	online_join: "Online Join",
};

function escapeCsvCell(value: unknown): string {
	const str = value == null ? "" : String(value);
	if (/[",\n\r]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

function clientNormEmail(email?: string | null): string {
	if (!email) return "";
	const trimmed = email.trim().toLowerCase();
	return trimmed.includes("@") ? trimmed : "";
}

function clientNormPhone(phone?: string | null): string {
	if (!phone) return "";
	const digits = phone.replace(/\D/g, "");
	if (digits.length === 8) return `+47${digits}`;
	if (digits.length === 10 && digits.startsWith("47")) return `+${digits}`;
	if (digits.length === 12 && digits.startsWith("0047")) return `+${digits.slice(2)}`;
	return digits.length >= 6 ? digits : "";
}

function getRecordMemberId(record: AttendanceRecord): string {
	if (!record.memberId) return "";
	return typeof record.memberId === "string" ? record.memberId : record.memberId._id || "";
}

function formatTimeShort(iso?: string): string {
	if (!iso) return "";
	return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function AttendanceDashboard() {
	const { data: session, status } = useSession();
	const locale = useLocale();
	const canClearAttendance = hasAdminAccess(session?.user?.role);

	const [events, setEvents] = useState<EventItem[]>([]);
	const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
	const [selfCheckInCode, setSelfCheckInCode] = useState<string>("");
	const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
	const [totalCheckedInHeadcount, setTotalCheckedInHeadcount] = useState<number>(0);
	const [registrations, setRegistrations] = useState<PreRegisteredAttendee[]>([]);
	const [loading, setLoading] = useState(true);
	const [updatingEvent, setUpdatingEvent] = useState<string | null>(null);
	const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
	const [showExportModal, setShowExportModal] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [showClearRecordsDialog, setShowClearRecordsDialog] = useState(false);

	// Unified check-in search & filters
	const [searchQuery, setSearchQuery] = useState("");
	const [regFilter, setRegFilter] = useState<"all" | "pending" | "checked_in">("all");
	const [logModeFilter, setLogModeFilter] = useState<"all" | "in_person" | "online">("all");
	const [searchingMembers, setSearchingMembers] = useState(false);
	const [memberResults, setMemberResults] = useState<MemberSearchResult[]>([]);
	const [checkingInId, setCheckingInId] = useState<string | null>(null);

	// Walk-in guest modal
	const [showGuestModal, setShowGuestModal] = useState(false);
	const [guestName, setGuestName] = useState("");
	const [guestPhone, setGuestPhone] = useState("");
	const [guestEmail, setGuestEmail] = useState("");
	const [guestCount, setGuestCount] = useState(1);
	const [guestMode, setGuestMode] = useState<"in_person" | "online">("in_person");
	const [submittingGuest, setSubmittingGuest] = useState(false);
	const [guestError, setGuestError] = useState("");

	// Venue Self-Check-In QR Poster modal
	const [showQrPosterModal, setShowQrPosterModal] = useState(false);
	const [posterQrDataUrl, setPosterQrDataUrl] = useState("");
	const [regeneratingCode, setRegeneratingCode] = useState(false);
	const [copiedPosterLink, setCopiedPosterLink] = useState(false);
	const [copiedOnlineLink, setCopiedOnlineLink] = useState(false);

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

	const fetchEventAttendanceConfig = useCallback(async (eventId: string) => {
		try {
			const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/attendance`, {
				cache: "no-store",
			});
			if (response.ok) {
				const data = await response.json();
				setSelfCheckInCode(data.event?.selfCheckInCode || "");
			}
		} catch (error) {
			console.error("Error fetching attendance config:", error);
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
			fetchEventAttendanceConfig(selectedEvent._id);
			setSearchQuery("");
			setMemberResults([]);
			setLogModeFilter("all");
			setRegFilter("all");
		} else {
			setAttendanceRecords([]);
			setTotalCheckedInHeadcount(0);
			setRegistrations([]);
			setSelfCheckInCode("");
		}
	}, [selectedEvent, fetchAttendanceRecords, fetchEventRegistrations, fetchEventAttendanceConfig]);

	// Debounced member search driven by the unified search bar
	useEffect(() => {
		const trimmed = searchQuery.trim();
		if (!selectedEvent || trimmed.length < 2) {
			setMemberResults([]);
			setSearchingMembers(false);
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
		}, 280);
		return () => clearTimeout(handle);
	}, [searchQuery, selectedEvent]);

	// Build fast lookup maps from checked-in records so UI never offers duplicate check-in
	const attendanceLookups = useMemo(() => {
		const byRegId = new Map<string, AttendanceRecord>();
		const byMemberId = new Map<string, AttendanceRecord>();
		const byEmail = new Map<string, AttendanceRecord>();
		const byPhone = new Map<string, AttendanceRecord>();

		for (const rec of attendanceRecords) {
			if (rec.registrationRef) byRegId.set(String(rec.registrationRef), rec);
			const mId = getRecordMemberId(rec);
			if (mId) byMemberId.set(mId, rec);
			const email = rec.normalizedEmail || clientNormEmail(rec.memberEmail);
			if (email) byEmail.set(email, rec);
			const phone = rec.normalizedPhone || clientNormPhone(rec.memberPhone);
			if (phone) byPhone.set(phone, rec);
		}
		return { byRegId, byMemberId, byEmail, byPhone };
	}, [attendanceRecords]);

	const findCheckedInRecordForReg = useCallback(
		(reg: PreRegisteredAttendee): AttendanceRecord | null => {
			const byReg = attendanceLookups.byRegId.get(reg._id);
			if (byReg) return byReg;
			const linkedMemberId = reg.membershipRef?._id || "";
			if (linkedMemberId) {
				const byMem = attendanceLookups.byMemberId.get(linkedMemberId);
				if (byMem) return byMem;
			}
			const email = clientNormEmail(reg.email);
			if (email) {
				const byMail = attendanceLookups.byEmail.get(email);
				if (byMail) return byMail;
			}
			const phone = clientNormPhone(reg.phone);
			if (phone) {
				const byPh = attendanceLookups.byPhone.get(phone);
				if (byPh) return byPh;
			}
			return null;
		},
		[attendanceLookups]
	);

	const findCheckedInRecordForMember = useCallback(
		(member: MemberSearchResult): AttendanceRecord | null => {
			const byMem = attendanceLookups.byMemberId.get(member._id);
			if (byMem) return byMem;
			const email = clientNormEmail(member.email);
			if (email) {
				const byMail = attendanceLookups.byEmail.get(email);
				if (byMail) return byMail;
			}
			const phone = clientNormPhone(member.phone);
			if (phone) {
				const byPh = attendanceLookups.byPhone.get(phone);
				if (byPh) return byPh;
			}
			return null;
		},
		[attendanceLookups]
	);

	const activeRegistrations = useMemo(
		() => registrations.filter((r) => r.registrationStatus === "registered"),
		[registrations]
	);

	const preRegContactSets = useMemo(() => {
		const memberIds = new Set<string>();
		const membershipCodes = new Set<string>();
		const emails = new Set<string>();
		const phones = new Set<string>();

		for (const reg of activeRegistrations) {
			if (reg.membershipRef?._id) memberIds.add(reg.membershipRef._id);
			if (reg.membershipRef?.membershipId) membershipCodes.add(reg.membershipRef.membershipId);
			if (reg.membershipId && !reg.membershipId.startsWith("GUEST_")) membershipCodes.add(reg.membershipId);
			const email = clientNormEmail(reg.email);
			if (email) emails.add(email);
			const phone = clientNormPhone(reg.phone);
			if (phone) phones.add(phone);
		}
		return { memberIds, membershipCodes, emails, phones };
	}, [activeRegistrations]);

	const filteredRegistrations = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		let list = activeRegistrations;

		if (q) {
			list = list.filter((r) => {
				const memberCode = r.membershipRef?.membershipId || (r.registrationType === "member" ? r.membershipId : "");
				return [r.name, r.email, r.phone, r.registrationId, memberCode]
					.filter(Boolean)
					.join(" ")
					.toLowerCase()
					.includes(q);
			});
		} else if (regFilter === "pending") {
			list = list.filter((r) => !r.checkedIn && !findCheckedInRecordForReg(r));
		} else if (regFilter === "checked_in") {
			list = list.filter((r) => Boolean(r.checkedIn || findCheckedInRecordForReg(r)));
		}

		// Show not-yet-checked-in first for quick door scanning
		return [...list].sort((a, b) => {
			const aDone = Boolean(a.checkedIn || findCheckedInRecordForReg(a));
			const bDone = Boolean(b.checkedIn || findCheckedInRecordForReg(b));
			if (aDone !== bDone) return aDone ? 1 : -1;
			return a.name.localeCompare(b.name);
		});
	}, [activeRegistrations, searchQuery, regFilter, findCheckedInRecordForReg]);

	// Deduplicate walk-in member results against pre-registrations so each person appears once
	const walkInMemberResults = useMemo(() => {
		if (!searchQuery.trim() || searchQuery.trim().length < 2) return [];
		return memberResults.filter((m) => {
			if (preRegContactSets.memberIds.has(m._id)) return false;
			if (m.membershipId && preRegContactSets.membershipCodes.has(m.membershipId)) return false;
			const email = clientNormEmail(m.email);
			if (email && preRegContactSets.emails.has(email)) return false;
			const phone = clientNormPhone(m.phone);
			if (phone && preRegContactSets.phones.has(phone)) return false;
			return true;
		});
	}, [memberResults, preRegContactSets, searchQuery]);

	const modeStats = useMemo(() => {
		let inPerson = 0;
		let online = 0;
		for (const rec of attendanceRecords) {
			const count = rec.attendeeCount || 1;
			if (rec.attendanceMode === "online") online += count;
			else inPerson += count;
		}
		return { inPerson, online };
	}, [attendanceRecords]);

	const registrationStats = useMemo(() => {
		const totalRegisteredAttendees = activeRegistrations.reduce((s, r) => s + (r.attendeeCount || 1), 0);
		const checkedInRegs = activeRegistrations.filter((r) => Boolean(r.checkedIn || findCheckedInRecordForReg(r))).length;
		return {
			totalRegistered: activeRegistrations.length,
			totalRegisteredAttendees,
			checkedInRegs,
		};
	}, [activeRegistrations, findCheckedInRecordForReg]);

	const filteredLogRecords = useMemo(() => {
		if (logModeFilter === "all") return attendanceRecords;
		if (logModeFilter === "online") return attendanceRecords.filter((r) => r.attendanceMode === "online");
		return attendanceRecords.filter((r) => r.attendanceMode !== "online");
	}, [attendanceRecords, logModeFilter]);

	const selectedEventMode = normalizeEventMode(selectedEvent?.eventMode);
	const eventHasOnline = hasOnlineAccess(selectedEvent);
	const eventIsPaid = isPaidEvent(selectedEvent);

	const selfCheckInUrl = useMemo(() => {
		if (!selectedEvent || !selfCheckInCode || typeof window === "undefined") return "";
		return `${window.location.origin}/${locale}/checkin/${selectedEvent._id}?code=${encodeURIComponent(selfCheckInCode)}`;
	}, [selectedEvent, selfCheckInCode, locale]);

	const trackedOnlineJoinUrl = useMemo(() => {
		if (!selectedEvent || !eventHasOnline || typeof window === "undefined") return "";
		return `${window.location.origin}/${locale}/events/${selectedEvent._id}/join`;
	}, [selectedEvent, eventHasOnline, locale]);

	useEffect(() => {
		if (!showQrPosterModal || !selfCheckInUrl) {
			setPosterQrDataUrl("");
			return;
		}
		QRCode.toDataURL(selfCheckInUrl, {
			width: 360,
			margin: 2,
			color: { dark: "#1c1917", light: "#FFFFFF" },
		})
			.then(setPosterQrDataUrl)
			.catch((err) => console.error("QR generation failed:", err));
	}, [showQrPosterModal, selfCheckInUrl]);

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
				const time = result.checkInTime ? ` at ${formatTimeShort(result.checkInTime)}` : "";
				setFeedback({ type: "error", message: `Attendance already marked for ${reg.name}${time}` });
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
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
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
			} else if (response.status === 409) {
				const time = result.checkInTime ? ` at ${formatTimeShort(result.checkInTime)}` : "";
				setFeedback({ type: "error", message: `Attendance already marked for ${member.fullName}${time}` });
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
			} else {
				setFeedback({ type: "error", message: result.error || "Failed to mark attendance" });
			}
		} catch {
			setFeedback({ type: "error", message: "Network error while marking attendance" });
		} finally {
			setCheckingInId(null);
		}
	};

	const openWalkInGuestModal = () => {
		const trimmed = searchQuery.trim();
		setGuestName(trimmed && !/\d{5,}/.test(trimmed) && !trimmed.includes("@") ? trimmed : "");
		setGuestPhone(trimmed && /\d{6,}/.test(trimmed.replace(/\D/g, "")) ? trimmed : "");
		setGuestEmail(trimmed.includes("@") ? trimmed : "");
		setGuestCount(1);
		setGuestMode("in_person");
		setGuestError("");
		setShowGuestModal(true);
	};

	const handleWalkInGuestSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedEvent) return;
		setGuestError("");

		if (guestName.trim().length < 2) {
			setGuestError("Please enter the guest's full name.");
			return;
		}
		if (guestMode === "in_person" && guestPhone.trim().length < 6) {
			setGuestError("Please enter a valid phone number.");
			return;
		}
		if (guestMode === "online" && guestPhone.trim().length < 6 && !guestEmail.includes("@")) {
			setGuestError("Please enter a phone number or email address.");
			return;
		}

		setSubmittingGuest(true);
		try {
			const response = await fetch("/api/attendance/checkin", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					eventId: selectedEvent._id,
					attendanceMode: guestMode,
					guest: {
						name: guestName.trim(),
						phone: guestPhone.trim(),
						email: guestEmail.trim() || undefined,
						attendeeCount: guestCount,
						attendanceMode: guestMode,
					},
					notes: `Walk-in ${guestMode === "online" ? "online " : ""}guest check-in at ${selectedEvent.eventname}`,
				}),
			});
			const result = await response.json();
			if (response.ok) {
				const resolvedName = result.attendance?.memberName || guestName.trim();
				const count = result.attendance?.attendeeCount || guestCount;
				setFeedback({
					type: "success",
					message:
						count > 1
							? `Checked in ${resolvedName} (${count} attendees)`
							: `Checked in ${resolvedName}`,
				});
				setShowGuestModal(false);
				setSearchQuery("");
				fetchAttendanceRecords(selectedEvent._id);
				fetchEventRegistrations(selectedEvent._id);
			} else if (response.status === 409) {
				const time = result.checkInTime ? ` at ${formatTimeShort(result.checkInTime)}` : "";
				const existingName = result.member?.fullName || guestName.trim();
				setGuestError(`Already checked in: ${existingName}${time}`);
				fetchAttendanceRecords(selectedEvent._id);
			} else {
				setGuestError(result.error || "Failed to check in guest.");
			}
		} catch {
			setGuestError("Network error while checking in guest.");
		} finally {
			setSubmittingGuest(false);
		}
	};

	const updateEventAttendance = async (
		eventId: string,
		updates: Partial<EventItem> & { regenerateSelfCheckInCode?: boolean }
	) => {
		setUpdatingEvent(eventId);
		try {
			const response = await fetch(`/api/events/${eventId}/attendance`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(updates),
			});
			if (response.ok) {
				const data = await response.json();
				const eventUpdates: Partial<EventItem> = { ...updates };
				delete (eventUpdates as { regenerateSelfCheckInCode?: boolean }).regenerateSelfCheckInCode;
				setEvents((prev) => prev.map((ev) => (ev._id === eventId ? { ...ev, ...eventUpdates } : ev)));
				setSelectedEvent((prev) => (prev && prev._id === eventId ? { ...prev, ...eventUpdates } : prev));
				if (data.event?.selfCheckInCode) {
					setSelfCheckInCode(data.event.selfCheckInCode);
				}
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

	const handleRegeneratePosterCode = async () => {
		if (!selectedEvent) return;
		setRegeneratingCode(true);
		await updateEventAttendance(selectedEvent._id, { regenerateSelfCheckInCode: true });
		setRegeneratingCode(false);
	};

	const handlePrintPoster = () => {
		if (!selectedEvent || !posterQrDataUrl) return;
		const win = window.open("", "_blank", "width=700,height=900");
		if (!win) return;
		const dateStr = selectedEvent.eventdate
			? new Date(selectedEvent.eventdate).toLocaleDateString("en-GB", {
					weekday: "long",
					day: "numeric",
					month: "long",
					year: "numeric",
				})
			: "";
		win.document.write(`<!doctype html>
<html>
<head>
<title>Check-In QR — ${selectedEvent.eventname}</title>
<style>
	body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 48px 32px; text-align: center; color: #1c1917; background: #fff; }
	.eyebrow { text-transform: uppercase; letter-spacing: 0.12em; font-size: 13px; color: #57534e; font-weight: 600; }
	.bar { width: 64px; height: 3px; background: #d97706; margin: 14px auto 22px; }
	h1 { font-size: 32px; margin: 0 0 8px; }
	h2 { font-size: 20px; font-weight: 600; color: #CC0000; margin: 0 0 8px; }
	.meta { font-size: 15px; color: #57534e; margin-bottom: 32px; }
	.qr-box { display: inline-block; padding: 24px; border: 2px solid #e7e5e4; border-radius: 16px; background: #fafaf9; }
	.qr-box img { display: block; width: 320px; height: 320px; }
	.instructions { margin-top: 28px; font-size: 18px; font-weight: 600; }
	.sub { margin-top: 8px; font-size: 14px; color: #57534e; }
	@media print { body { padding: 24px; } }
</style>
</head>
<body>
	<div class="eyebrow">Pashupatinath Norway Temple</div>
	<div class="bar"></div>
	<h1>Scan to Check In</h1>
	<h2>${selectedEvent.eventname}</h2>
	<div class="meta">${[dateStr, selectedEvent.eventtime, selectedEvent.eventvenue].filter(Boolean).join(" · ")}</div>
	<div class="qr-box"><img src="${posterQrDataUrl}" alt="Event Check-In QR" /></div>
	<div class="instructions">Point your phone camera at this QR code</div>
	<div class="sub">Enter your name and phone number to mark attendance — no login needed.</div>
	<script>window.onload = function(){ window.print(); }</script>
</body>
</html>`);
		win.document.close();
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

	const handleCopy = async (text: string, type: "poster" | "online") => {
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			if (type === "poster") {
				setCopiedPosterLink(true);
				setTimeout(() => setCopiedPosterLink(false), 2000);
			} else {
				setCopiedOnlineLink(true);
				setTimeout(() => setCopiedOnlineLink(false), 2000);
			}
		} catch {
			setFeedback({ type: "error", message: "Could not copy link to clipboard" });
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
				"Phone",
				"Type",
				"Mode",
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
					record.memberPhone || "",
					record.attendeeType || "member",
					record.attendanceMode === "online" ? "Online" : "In-Person",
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
	const isSearching = searchQuery.trim().length > 0;

	return (
		<DashboardPageLayout
			title="Attendance Management"
			description="Scan QR passes, share a venue self-check-in QR poster, check in walk-in guests & members, and track hybrid online attendees"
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
										{event.eventMode && event.eventMode !== "physical" ? ` · ${event.eventMode === "hybrid" ? "Hybrid" : "Online"}` : ""}
										{event.enableAttendance && event.attendanceStatus === "active" ? " (Active)" : ""}
									</option>
								))}
							</select>
						)}
					</div>

					{selectedEvent && (
						<div className="flex flex-wrap items-center gap-2.5">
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
							<p className="text-sm text-stone-600">Total Checked-In</p>
							<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
								{totalCheckedInHeadcount}
								{selectedEvent.maxAttendees && selectedEventMode !== "online" ? (
									<span className="text-sm font-normal text-stone-500"> / {selectedEvent.maxAttendees}</span>
								) : null}
							</p>
							{eventHasOnline && (
								<p className="text-sm text-stone-600 mt-0.5 tabular-nums">
									{modeStats.inPerson} in-person · {modeStats.online} online
								</p>
							)}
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

				{/* Tracked Online Join Link banner for Hybrid/Online events */}
				{selectedEvent && eventHasOnline && trackedOnlineJoinUrl && (
					<div className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div className="min-w-0">
							<p className="text-sm font-semibold text-amber-900 flex items-center gap-1.5">
								<Globe className="w-4 h-4 shrink-0" />
								Tracked Online Join Link
							</p>
							<p className="text-sm text-stone-600 truncate mt-0.5">{trackedOnlineJoinUrl}</p>
						</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => handleCopy(trackedOnlineJoinUrl, "online")}
							className="border-amber-300 bg-white text-stone-900 hover:bg-amber-50 shrink-0 gap-1.5 h-10"
						>
							{copiedOnlineLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
							{copiedOnlineLink ? "Copied" : "Copy Link"}
						</Button>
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
						Choose an event above to start QR code scanning, self-check-in, and attendee tracking.
					</p>
				</div>
			) : (
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
					{/* Left: QR Scanner + Unified Manual Check-In */}
					<div className="lg:col-span-6 space-y-6">
						{/* QR Scanner Card */}
						<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
							<div className="flex flex-wrap items-start justify-between gap-3">
								<div>
									<h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
										<QrCode className="w-5 h-5 text-brand_secondary" />
										QR Pass &amp; ID Card Scanner
									</h2>
									<p className="text-sm text-stone-600 mt-0.5">
										Scan Event Registration QR passes or Member ID cards.
									</p>
								</div>
								{selectedEventMode !== "online" && (
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => setShowQrPosterModal(true)}
										disabled={!selfCheckInCode}
										className="border-stone-300 text-stone-900 hover:bg-stone-100 h-10 gap-1.5 shrink-0"
									>
										<Printer className="w-4 h-4" />
										Venue Check-In QR
									</Button>
								)}
							</div>

							{!isAttendanceActive ? (
								<div className="p-4 rounded-lg bg-amber-50 border border-amber-200/80 text-sm text-amber-900">
									Click <strong>{getAttendanceButtonText(selectedEvent)}</strong> above to activate QR scanning and in-person check-in for this event.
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

						{/* Unified Check-In Search Card */}
						<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div>
									<h2 className="text-lg font-semibold text-stone-900">Find &amp; Check In</h2>
									<p className="text-sm text-stone-600">
										Searches pre-registered attendees first, then approved members.
									</p>
								</div>
								<Button
									type="button"
									onClick={openWalkInGuestModal}
									disabled={!isAttendanceActive && !eventHasOnline}
									className="h-10 bg-stone-800 hover:bg-stone-900 text-white text-sm font-medium gap-1.5 shrink-0"
								>
									<UserPlus className="w-4 h-4" />
									Walk-In Guest
								</Button>
							</div>

							<div className="relative">
								<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
								<Input
									value={searchQuery}
									onChange={(e) => setSearchQuery(e.target.value)}
									placeholder="Search name, phone, email, REG ID, or Member ID…"
									className="pl-9 pr-9 h-11 text-base border-stone-200"
								/>
								{searchingMembers && (
									<Loader2 className="w-4 h-4 animate-spin text-stone-500 absolute right-3 top-1/2 -translate-y-1/2" />
								)}
							</div>

							{/* Filter pills when browsing pre-registrations */}
							{!isSearching && activeRegistrations.length > 0 && (
								<div className="flex items-center gap-2 text-sm">
									{(
										[
											{ id: "all", label: `All (${activeRegistrations.length})` },
											{
												id: "pending",
												label: `Pending (${Math.max(0, registrationStats.totalRegistered - registrationStats.checkedInRegs)})`,
											},
											{ id: "checked_in", label: `Checked In (${registrationStats.checkedInRegs})` },
										] as const
									).map((tab) => (
										<button
											key={tab.id}
											type="button"
											onClick={() => setRegFilter(tab.id)}
											className={`px-3 py-1.5 rounded-md border font-medium transition-colors tabular-nums ${
												regFilter === tab.id
													? "border-brand_secondary bg-amber-50/40 text-stone-900"
													: "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
											}`}
										>
											{tab.label}
										</button>
									))}
								</div>
							)}

							<div className="space-y-4 max-h-[28rem] overflow-y-auto pr-1">
								{/* Group 1: Pre-Registered */}
								{(filteredRegistrations.length > 0 || (!isSearching && activeRegistrations.length > 0)) && (
									<div className="space-y-2">
										{isSearching && (
											<p className="text-sm font-semibold text-stone-700">
												Pre-Registered ({filteredRegistrations.length})
											</p>
										)}
										{filteredRegistrations.length === 0 ? (
											<p className="text-sm text-stone-500 text-center py-4">
												No attendees in this filter.
											</p>
										) : (
											filteredRegistrations.map((reg) => {
												const matchedRecord = findCheckedInRecordForReg(reg);
												const isDone = Boolean(reg.checkedIn || matchedRecord);
												const doneTime = matchedRecord?.checkInTime || reg.checkedInAt;

												return (
													<div
														key={reg._id}
														className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
															isDone
																? "border-emerald-200/80 bg-emerald-50/40"
																: "border-stone-200 bg-stone-50/70"
														}`}
													>
														<div className="min-w-0">
															<div className="flex flex-wrap items-center gap-2">
																<span className="font-medium text-base text-stone-900 truncate">
																	{reg.name}
																</span>
																<span
																	className={`text-sm px-2 py-0.5 rounded border font-medium ${
																		reg.registrationType === "member"
																			? "bg-amber-50 border-amber-200/80 text-amber-900"
																			: "bg-white border-stone-200 text-stone-700"
																	}`}
																>
																	{reg.registrationType === "member" ? "Member" : "Guest"}
																</span>
																{reg.attendeeCount > 1 && (
																	<span className="text-sm text-stone-600 tabular-nums">
																		· {reg.attendeeCount} ppl
																	</span>
																)}
															</div>
															<p className="text-sm text-stone-600 truncate tabular-nums">
																{[reg.phone, reg.email, reg.registrationId].filter(Boolean).join(" · ")}
															</p>
														</div>

														{isDone ? (
															<span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0 tabular-nums">
																<CheckCircle2 className="w-4 h-4" />
																{doneTime ? `In · ${formatTimeShort(doneTime)}` : "Checked In"}
															</span>
														) : (
															<Button
																size="sm"
																disabled={!isAttendanceActive || checkingInId === reg._id}
																onClick={() => handleManualRegistrationCheckIn(reg)}
																className="h-9 px-3.5 bg-brand_secondary hover:bg-red-800 text-white shrink-0"
															>
																{checkingInId === reg._id ? "…" : "Check In"}
															</Button>
														)}
													</div>
												);
											})
										)}
									</div>
								)}

								{/* Group 2: Walk-In Approved Members (deduplicated against pre-registered) */}
								{isSearching && walkInMemberResults.length > 0 && (
									<div className="space-y-2 pt-2 border-t border-stone-100">
										<p className="text-sm font-semibold text-stone-700">
											Approved Members ({walkInMemberResults.length})
										</p>
										{walkInMemberResults.map((member) => {
											const matchedRecord = findCheckedInRecordForMember(member);
											const isDone = Boolean(matchedRecord);

											return (
												<div
													key={member._id}
													className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
														isDone
															? "border-emerald-200/80 bg-emerald-50/40"
															: "border-stone-200 bg-stone-50/70"
													}`}
												>
													<div className="min-w-0">
														<div className="flex flex-wrap items-center gap-2">
															<span className="font-medium text-base text-stone-900 truncate">
																{member.fullName}
															</span>
															<span className="text-sm px-2 py-0.5 rounded border font-medium bg-amber-50 border-amber-200/80 text-amber-900">
																Member
															</span>
														</div>
														<p className="text-sm text-stone-600 truncate tabular-nums">
															{[member.phone, member.email, member.membershipId].filter(Boolean).join(" · ")}
														</p>
													</div>

													{isDone ? (
														<span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0 tabular-nums">
															<CheckCircle2 className="w-4 h-4" />
															{matchedRecord?.checkInTime
																? `In · ${formatTimeShort(matchedRecord.checkInTime)}`
																: "Checked In"}
														</span>
													) : (
														<Button
															size="sm"
															disabled={!isAttendanceActive || checkingInId === member._id}
															onClick={() => handleManualMemberCheckIn(member)}
															className="h-9 px-3.5 bg-brand_secondary hover:bg-red-800 text-white shrink-0"
														>
															{checkingInId === member._id ? "…" : "Check In"}
														</Button>
													)}
												</div>
											);
										})}
									</div>
								)}

								{/* Empty states */}
								{!isSearching && activeRegistrations.length === 0 && (
									<p className="text-sm text-stone-500 text-center py-6">
										No pre-registrations yet. Search for a member or click <strong>Walk-In Guest</strong> to check someone in.
									</p>
								)}

								{isSearching &&
									!searchingMembers &&
									filteredRegistrations.length === 0 &&
									walkInMemberResults.length === 0 && (
										<div className="text-center py-6 space-y-3">
											<p className="text-sm text-stone-600">
												No pre-registered attendee or member found for &ldquo;{searchQuery.trim()}&rdquo;.
											</p>
											<Button
												type="button"
												variant="outline"
												onClick={openWalkInGuestModal}
												disabled={!isAttendanceActive && !eventHasOnline}
												className="border-stone-300 text-stone-900 hover:bg-stone-100 gap-1.5"
											>
												<UserPlus className="w-4 h-4" />
												Check In as Walk-In Guest
											</Button>
										</div>
									)}
							</div>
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
									<p className="text-sm text-stone-600 tabular-nums">
										{attendanceRecords.length} record{attendanceRecords.length === 1 ? "" : "s"}
										{eventHasOnline ? ` · ${modeStats.inPerson} in-person · ${modeStats.online} online` : ""}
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

							{eventHasOnline && attendanceRecords.length > 0 && (
								<div className="flex items-center gap-2 text-sm">
									{(
										[
											{ id: "all", label: `All (${totalCheckedInHeadcount})` },
											{ id: "in_person", label: `In-Person (${modeStats.inPerson})` },
											{ id: "online", label: `Online (${modeStats.online})` },
										] as const
									).map((tab) => (
										<button
											key={tab.id}
											type="button"
											onClick={() => setLogModeFilter(tab.id)}
											className={`px-3 py-1.5 rounded-md border font-medium transition-colors tabular-nums ${
												logModeFilter === tab.id
													? "border-brand_secondary bg-amber-50/40 text-stone-900"
													: "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
											}`}
										>
											{tab.label}
										</button>
									))}
								</div>
							)}

							{filteredLogRecords.length === 0 ? (
								<div className="py-12 text-center">
									<Users className="w-10 h-10 text-stone-300 mx-auto mb-2" />
									<p className="text-base font-medium text-stone-700">
										{attendanceRecords.length === 0 ? "No check-ins yet" : "No records match this filter"}
									</p>
									<p className="text-sm text-stone-500 mt-1">
										Scan a QR pass, use the search bar, or share the venue check-in QR poster.
									</p>
								</div>
							) : (
								<div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
									{filteredLogRecords.map((record) => (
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
														className={`text-sm px-2 py-0.5 rounded border font-medium ${
															record.attendeeType === "guest"
																? "bg-white border-stone-200 text-stone-700"
																: "bg-amber-50 border-amber-200/80 text-amber-900"
														}`}
													>
														{record.attendeeType === "guest" ? "Guest" : "Member"}
													</span>
													{record.attendanceMode === "online" && (
														<span className="text-sm px-2 py-0.5 rounded border font-medium bg-stone-100 border-stone-300 text-stone-800">
															Online
														</span>
													)}
													{(record.attendeeCount || 1) > 1 && (
														<span className="text-sm text-stone-600 tabular-nums">
															· {record.attendeeCount} ppl
														</span>
													)}
												</div>
												<div className="text-sm text-stone-600 mt-0.5 tabular-nums">
													{[
														formatTimeShort(record.checkInTime),
														record.memberPhone,
														record.checkInSource
															? SOURCE_LABELS[record.checkInSource] || record.checkInSource
															: "",
														record.scannerName ? `By ${record.scannerName}` : "",
													]
														.filter(Boolean)
														.join(" · ")}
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

			{/* Walk-In Guest Check-In Modal */}
			<Dialog open={showGuestModal} onOpenChange={setShowGuestModal}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Quick Walk-In Guest Check-In</DialogTitle>
						<DialogDescription>
							Enter the guest&apos;s name and phone number. If they match an existing registration or member, it links automatically to prevent duplicates.
						</DialogDescription>
					</DialogHeader>
					<form onSubmit={handleWalkInGuestSubmit} className="space-y-4">
						{guestError && (
							<Alert className="border-red-200 bg-red-50">
								<AlertDescription className="text-red-800 text-sm">{guestError}</AlertDescription>
							</Alert>
						)}

						<div>
							<label htmlFor="guest-name" className="block text-sm font-medium text-stone-700 mb-1.5">
								Full Name <span className="text-brand_secondary">*</span>
							</label>
							<Input
								id="guest-name"
								required
								value={guestName}
								onChange={(e) => setGuestName(e.target.value)}
								placeholder="e.g. Hari Thapa"
								className="h-11 text-base border-stone-300"
							/>
						</div>

						<div>
							<label htmlFor="guest-phone" className="block text-sm font-medium text-stone-700 mb-1.5">
								Phone Number {guestMode === "in_person" && <span className="text-brand_secondary">*</span>}
							</label>
							<Input
								id="guest-phone"
								type="tel"
								required={guestMode === "in_person"}
								value={guestPhone}
								onChange={(e) => setGuestPhone(e.target.value)}
								placeholder="e.g. 98765432"
								className="h-11 text-base border-stone-300 tabular-nums"
							/>
						</div>

						<div>
							<label htmlFor="guest-email" className="block text-sm font-medium text-stone-700 mb-1.5">
								Email <span className="text-stone-400 font-normal">(optional)</span>
							</label>
							<Input
								id="guest-email"
								type="email"
								value={guestEmail}
								onChange={(e) => setGuestEmail(e.target.value)}
								placeholder="guest@example.com"
								className="h-11 text-base border-stone-300"
							/>
						</div>

						<div className="flex flex-wrap items-end justify-between gap-4">
							<div>
								<span className="block text-sm font-medium text-stone-700 mb-1.5">People</span>
								<div className="inline-flex items-center border border-stone-300 rounded-lg overflow-hidden bg-white">
									<button
										type="button"
										onClick={() => setGuestCount((c) => Math.max(1, c - 1))}
										className="h-11 w-10 flex items-center justify-center text-stone-700 hover:bg-stone-100"
										aria-label="Decrease guest count"
									>
										<Minus className="w-4 h-4" />
									</button>
									<span className="w-10 text-center text-base font-semibold tabular-nums">{guestCount}</span>
									<button
										type="button"
										onClick={() => setGuestCount((c) => Math.min(20, c + 1))}
										className="h-11 w-10 flex items-center justify-center text-stone-700 hover:bg-stone-100"
										aria-label="Increase guest count"
									>
										<Plus className="w-4 h-4" />
									</button>
								</div>
							</div>

							{eventHasOnline && (
								<div>
									<span className="block text-sm font-medium text-stone-700 mb-1.5">Mode</span>
									<div className="inline-flex border border-stone-300 rounded-lg overflow-hidden">
										<button
											type="button"
											onClick={() => setGuestMode("in_person")}
											className={`h-11 px-3 text-sm font-medium ${
												guestMode === "in_person"
													? "bg-stone-900 text-white"
													: "bg-white text-stone-700 hover:bg-stone-50"
											}`}
										>
											In-Person
										</button>
										<button
											type="button"
											onClick={() => setGuestMode("online")}
											className={`h-11 px-3 text-sm font-medium border-l border-stone-300 ${
												guestMode === "online"
													? "bg-stone-900 text-white"
													: "bg-white text-stone-700 hover:bg-stone-50"
											}`}
										>
											Online
										</button>
									</div>
								</div>
							)}
						</div>

						<DialogFooter className="pt-2">
							<Button type="button" variant="outline" onClick={() => setShowGuestModal(false)}>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={submittingGuest}
								className="bg-brand_secondary hover:bg-red-800 text-white"
							>
								{submittingGuest ? "Checking In…" : "Check In Guest"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Venue Self-Check-In QR Poster Modal */}
			<Dialog open={showQrPosterModal} onOpenChange={setShowQrPosterModal}>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Venue Self-Check-In QR Poster</DialogTitle>
						<DialogDescription>
							Display or print this QR at the temple entrance. Walk-in attendees scan it and enter only their name and phone number — no login needed.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4">
						{eventIsPaid && (
							<Alert className="border-amber-200 bg-amber-50">
								<AlertDescription className="text-amber-900 text-sm">
									This is a paid event, so public self-check-in is disabled. Use the scanner above to verify each attendee&apos;s email QR pass instead.
								</AlertDescription>
							</Alert>
						)}

						{!isAttendanceActive && !eventIsPaid && (
							<Alert className="border-amber-200 bg-amber-50">
								<AlertDescription className="text-amber-900 text-sm">
									Attendance is currently paused. Click <strong>{selectedEvent ? getAttendanceButtonText(selectedEvent) : "Start Attendance"}</strong> when doors open so devotees can check in.
								</AlertDescription>
							</Alert>
						)}

						<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-6 text-center space-y-3">
							<p className="text-base font-semibold text-stone-900">{selectedEvent?.eventname}</p>
							{posterQrDataUrl ? (
								<div className="inline-block bg-white p-4 rounded-xl border border-stone-200 shadow-sm">
									{/* eslint-disable-next-line @next/next/no-img-element */}
									<img
										src={posterQrDataUrl}
										alt="Venue Self-Check-In QR Code"
										className="w-56 h-56 mx-auto"
									/>
								</div>
							) : (
								<div className="h-56 flex items-center justify-center">
									<Loader2 className="w-6 h-6 animate-spin text-stone-500" />
								</div>
							)}
							<p className="text-sm text-stone-500 break-all">{selfCheckInUrl}</p>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
							<Button
								type="button"
								onClick={handlePrintPoster}
								disabled={!posterQrDataUrl}
								className="bg-brand_secondary hover:bg-red-800 text-white gap-1.5"
							>
								<Printer className="w-4 h-4" />
								Print
							</Button>
							{posterQrDataUrl && (
								<a
									href={posterQrDataUrl}
									download={`checkin-qr-${selectedEvent?.eventname.replace(/\s+/g, "-") || "event"}.png`}
									className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-md border border-stone-300 bg-white text-sm font-medium text-stone-900 hover:bg-stone-100"
								>
									<Download className="w-4 h-4" />
									PNG
								</a>
							)}
							<Button
								type="button"
								variant="outline"
								onClick={() => handleCopy(selfCheckInUrl, "poster")}
								className="border-stone-300 gap-1.5"
							>
								{copiedPosterLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
								{copiedPosterLink ? "Copied" : "Copy"}
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={handleRegeneratePosterCode}
								disabled={regeneratingCode}
								className="border-stone-300 gap-1.5"
								title="Invalidates the old QR poster and creates a new one"
							>
								<RefreshCw className={`w-4 h-4 ${regeneratingCode ? "animate-spin" : ""}`} />
								Reset QR
							</Button>
						</div>
					</div>
				</DialogContent>
			</Dialog>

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
