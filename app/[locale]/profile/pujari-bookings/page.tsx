"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import {
	CheckCircle2,
	Clock,
	MapPin,
	MessageSquare,
	RefreshCw,
	XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface PujariBookingItem {
	_id: string;
	bookingRef: string;
	serviceTitle: string;
	hallTitle?: string;
	locationType: string;
	date: string;
	timeSlotLabel: string;
	customerName: string;
	customerEmail: string;
	customerPhone?: string;
	homeAddress?: string;
	gotraOrNotes?: string;
	includeSamagriKit: boolean;
	pujariId: string | null;
	pujariName: string;
	pujariStatus: "pending" | "accepted" | "declined" | "not_required";
	pujariDecisionReason?: string;
	pujariRemarks?: string;
}

export default function PujariBookingsPage() {
	const [loading, setLoading] = useState(true);
	const [pujariName, setPujariName] = useState("");
	const [bookings, setBookings] = useState<PujariBookingItem[]>([]);
	const [filter, setFilter] = useState<"all" | "pending" | "accepted" | "declined">("all");

	const [activeId, setActiveId] = useState<string | null>(null);
	const [actionMode, setActionMode] = useState<"accepted" | "declined" | "remarks_updated" | null>(null);
	const [reasonInput, setReasonInput] = useState("");
	const [remarksInput, setRemarksInput] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const fetchBookings = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/pujari/bookings");
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to load booking requests");
			setPujariName(data.pujariName || "");
			setBookings(data.bookings || []);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to load bookings");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchBookings();
	}, []);

	const filtered = useMemo(() => {
		if (filter === "all") return bookings;
		return bookings.filter((b) => b.pujariStatus === filter);
	}, [bookings, filter]);

	const openAction = (
		booking: PujariBookingItem,
		mode: "accepted" | "declined" | "remarks_updated"
	) => {
		setActiveId(booking._id);
		setActionMode(mode);
		setReasonInput(booking.pujariDecisionReason || "");
		if (mode === "declined" && booking.pujariStatus !== "declined") {
			setRemarksInput("");
		} else if (mode === "accepted" && booking.pujariStatus !== "accepted") {
			setRemarksInput("");
		} else {
			setRemarksInput(booking.pujariRemarks || "");
		}
	};

	const submitResponse = async (bookingId: string) => {
		if (!actionMode) return;
		if (actionMode === "declined" && !reasonInput.trim()) {
			toast.error("Please enter a reason for declining");
			return;
		}
		try {
			setSubmitting(true);
			const res = await fetch(`/api/pujari/bookings/${bookingId}/respond`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: actionMode,
					reason: reasonInput.trim(),
					remarks: remarksInput.trim(),
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to submit decision");

			toast.success("Decision saved! User and Admin have been notified by email.");
			setActiveId(null);
			setActionMode(null);
			fetchBookings();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to submit decision");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Pujari Booking Requests</h1>
					<p className="text-sm text-gray-600">
						Namaste <strong>{pujariName}</strong>. Accept or decline requests with a reason and optional remarks. Both the devotee and temple admin are notified automatically.
					</p>
				</div>
				<Button variant="outline" onClick={fetchBookings} className="gap-2">
					<RefreshCw className="w-4 h-4" /> Refresh
				</Button>
			</div>

			{/* Filter Pills */}
			<div className="flex flex-wrap gap-2">
				{(["all", "pending", "accepted", "declined"] as const).map((tab) => (
					<button
						key={tab}
						type="button"
						onClick={() => setFilter(tab)}
						className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize ${
							filter === tab
								? "bg-brand_secondary text-white"
								: "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
						}`}
					>
						{tab}
					</button>
				))}
			</div>

			{loading ? (
				<div className="p-8 flex justify-center bg-white rounded-xl border border-gray-200">
					<UniversalLoader text="Loading booking requests..." />
				</div>
			) : filtered.length === 0 ? (
				<div className="p-8 text-center text-sm text-gray-500 bg-white rounded-xl border border-gray-200">
					No booking requests in this view.
				</div>
			) : (
				<div className="space-y-4">
					{filtered.map((b) => (
						<div key={b._id} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 shadow-sm">
							<div className="flex flex-wrap items-start justify-between gap-3">
								<div className="space-y-1">
									<div className="flex flex-wrap items-center gap-2">
										<span className="font-mono font-bold text-gray-900">{b.bookingRef}</span>
										<span
											className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
												b.pujariStatus === "accepted"
													? "bg-emerald-50 text-emerald-700"
													: b.pujariStatus === "declined"
													? "bg-red-50 text-red-700"
													: "bg-amber-50 text-amber-800"
											}`}
										>
											{b.pujariStatus.toUpperCase()}
										</span>
										{!b.pujariId && (
											<span className="text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
												Open Pool (Any Pujari)
											</span>
										)}
									</div>
									<div className="text-base font-bold text-gray-900">
										{b.serviceTitle} {b.hallTitle ? `+ ${b.hallTitle}` : ""}
									</div>
									<div className="text-xs text-gray-600 flex flex-wrap items-center gap-3">
										<span className="inline-flex items-center gap-1">
											<Clock className="w-3.5 h-3.5 text-brand_secondary" /> {b.date} ({b.timeSlotLabel})
										</span>
										<span className="inline-flex items-center gap-1">
											<MapPin className="w-3.5 h-3.5 text-brand_secondary" />
											{b.locationType === "home_visit"
												? `Home Visit: ${b.homeAddress}`
												: "At Pashupatinath Temple"}
										</span>
									</div>
									<div className="text-xs text-gray-600">
										<strong>Devotee:</strong> {b.customerName} ({b.customerEmail}
										{b.customerPhone ? `, ${b.customerPhone}` : ""})
									</div>
									{b.includeSamagriKit && (
										<div className="text-xs text-amber-800 font-medium">
											Includes Temple Samagri Kit
										</div>
									)}
									{b.gotraOrNotes && (
										<div className="text-xs text-gray-700 bg-gray-50 p-2 rounded mt-1">
											<strong>Devotee Sankalpa / Notes:</strong> {b.gotraOrNotes}
										</div>
									)}
								</div>

								{/* Action Buttons */}
								<div className="flex flex-wrap gap-2">
									<Button
										size="sm"
										onClick={() => openAction(b, "accepted")}
										className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
									>
										<CheckCircle2 className="w-4 h-4" /> Accept
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => openAction(b, "declined")}
										className="text-red-600 border-red-200 hover:bg-red-50 gap-1"
									>
										<XCircle className="w-4 h-4" /> Decline
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => openAction(b, "remarks_updated")}
										className="gap-1"
									>
										<MessageSquare className="w-4 h-4" /> Remarks
									</Button>
								</div>
							</div>

							{(b.pujariDecisionReason || b.pujariRemarks) && (
								<div className="text-xs bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-1">
									{b.pujariDecisionReason && (
										<div className="text-red-700">
											<strong>Decline Reason:</strong> {b.pujariDecisionReason}
										</div>
									)}
									{b.pujariRemarks && (
										<div className="text-gray-800">
											<strong>Your Remarks:</strong> {b.pujariRemarks}
										</div>
									)}
								</div>
							)}

							{/* Inline Response Form */}
							{activeId === b._id && actionMode && (
								<div className="border-t border-gray-200 pt-4 space-y-3 bg-gray-50 p-4 rounded-xl">
									<div className="text-xs font-bold uppercase tracking-wider text-gray-700">
										{actionMode === "accepted"
											? "Accept Booking & Notify User + Admin"
											: actionMode === "declined"
											? "Decline Booking (Reason Required) & Notify User + Admin"
											: "Update Remarks & Notify User + Admin"}
									</div>

									{actionMode === "declined" && (
										<div>
											<Label className="text-xs font-semibold">
												Decline Reason <span className="text-red-600">*</span>
											</Label>
											<Input
												value={reasonInput}
												onChange={(e) => setReasonInput(e.target.value)}
												placeholder="e.g., Unavailable at this time due to another ritual"
												className="mt-1 bg-white"
											/>
										</div>
									)}

									<div>
										<Label className="text-xs font-semibold">
											Remarks for Devotee &amp; Admin (Optional)
										</Label>
										<Input
											value={remarksInput}
											onChange={(e) => setRemarksInput(e.target.value)}
											placeholder="e.g., Please arrive 15 minutes early and bring fresh flowers"
											className="mt-1 bg-white"
										/>
									</div>

									<div className="flex justify-end gap-2">
										<Button
											size="sm"
											variant="outline"
											onClick={() => {
												setActiveId(null);
												setActionMode(null);
											}}
										>
											Cancel
										</Button>
										<Button
											size="sm"
											disabled={submitting}
											onClick={() => submitResponse(b._id)}
											className="bg-brand_secondary text-white"
										>
											{submitting ? "Sending..." : "Confirm & Notify User + Admin"}
										</Button>
									</div>
								</div>
							)}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
