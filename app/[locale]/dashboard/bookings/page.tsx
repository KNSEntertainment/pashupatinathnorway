"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface AdminBookingItem {
	_id: string;
	bookingRef: string;
	isDemo: boolean;
	category: string;
	serviceTitle: string;
	hallTitle?: string;
	locationType: string;
	pujariName: string;
	date: string;
	timeSlotLabel: string;
	customerName: string;
	customerEmail: string;
	customerPhone?: string;
	totalNOK: number;
	paymentStatus: string;
	status: string;
	pujariStatus: string;
	pujariDecisionReason?: string;
	pujariRemarks?: string;
	incomeSynced?: boolean;
	syncedIncomeAmount?: number;
	syncedIncomeSourceType?: string;
	pinMasked: string;
	pinCodeDecrypted: string;
}

export default function AdminBookingsPage() {
	const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

	const fetchBookings = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/admin/bookings");
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to load bookings");
			setBookings(data.bookings || []);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to fetch bookings");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchBookings();
	}, []);

	const togglePin = (id: string) => {
		setRevealedIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">All Bookings</h1>
					<p className="text-sm text-gray-600">
						View Pujari &amp; Hall bookings, Stripe payment status, Pujari accept/decline remarks, and gate keybox PINs.
					</p>
				</div>
				<Button variant="outline" onClick={fetchBookings} className="gap-2">
					<RefreshCw className="w-4 h-4" /> Refresh
				</Button>
			</div>

			{!loading && bookings.length > 0 && (
				<div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
					<span>
						<strong>Income Sync Policy:</strong> Bookings marked <strong>Demo</strong> are kept separate and are <strong>not</strong> recorded in Temple Income. Once you turn off Demo Mode in Booking Catalog settings, paid live bookings automatically sync to Income.
					</span>
					<span className="font-mono font-semibold">
						Demo: {bookings.filter((b) => b.isDemo).length} · Live: {bookings.filter((b) => !b.isDemo).length}
					</span>
				</div>
			)}

			{loading ? (
				<div className="p-10 flex justify-center bg-white rounded-xl border border-gray-200">
					<UniversalLoader text="Loading bookings..." />
				</div>
			) : bookings.length === 0 ? (
				<div className="p-10 text-center text-sm text-gray-500 bg-white rounded-xl border border-gray-200">
					No bookings recorded yet.
				</div>
			) : (
				<div className="space-y-3">
					{bookings.map((b) => {
						const isRevealed = revealedIds.has(b._id);
						return (
							<div key={b._id} className="bg-white rounded-xl border border-gray-200 p-5 space-y-3 shadow-sm">
								<div className="flex flex-wrap items-start justify-between gap-3">
									<div>
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-mono font-bold text-gray-900">{b.bookingRef}</span>
											{b.isDemo ? (
												<span className="text-[11px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-semibold">
													Demo · Not synced to Income
												</span>
											) : b.incomeSynced ? (
												<span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
													Live · Synced to Income ({b.syncedIncomeAmount} NOK)
												</span>
											) : (
												<span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-semibold">
													Live · Not in Income
												</span>
											)}
											<span
												className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
													b.paymentStatus === "paid"
														? "bg-emerald-50 text-emerald-700"
														: "bg-gray-100 text-gray-700"
												}`}
											>
												Payment: {b.paymentStatus.toUpperCase()} ({b.totalNOK} NOK)
											</span>
											<span
												className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
													b.pujariStatus === "accepted"
														? "bg-emerald-50 text-emerald-700"
														: b.pujariStatus === "declined"
														? "bg-red-50 text-red-700"
														: "bg-amber-50 text-amber-800"
												}`}
											>
												Pujari: {b.pujariStatus}
											</span>
										</div>
										<div className="text-sm font-semibold text-gray-900 mt-1">
											{b.serviceTitle} {b.hallTitle ? `+ ${b.hallTitle}` : ""}
										</div>
										<div className="text-xs text-gray-600">
											{b.date} ({b.timeSlotLabel}) • {b.locationType === "home_visit" ? "Home Visit" : "At Temple"} • Pujari: {b.pujariName}
										</div>
										<div className="text-xs text-gray-500 mt-0.5">
											Devotee: {b.customerName} ({b.customerEmail}{b.customerPhone ? `, ${b.customerPhone}` : ""})
										</div>
									</div>

									<div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
										<KeyRound className="w-4 h-4 text-amber-700" />
										<span className="font-mono text-sm font-bold text-gray-900">
											{isRevealed && b.pinCodeDecrypted ? b.pinCodeDecrypted : b.pinMasked}
										</span>
										{b.pinCodeDecrypted && (
											<button
												type="button"
												onClick={() => togglePin(b._id)}
												className="text-gray-600 hover:text-gray-900"
												title={isRevealed ? "Hide PIN" : "Reveal PIN"}
											>
												{isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
											</button>
										)}
									</div>
								</div>

								{(b.pujariDecisionReason || b.pujariRemarks) && (
									<div className="text-xs bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1">
										{b.pujariDecisionReason && (
											<div className="text-red-700">
												<strong>Decline Reason:</strong> {b.pujariDecisionReason}
											</div>
										)}
										{b.pujariRemarks && (
											<div className="text-gray-800">
												<strong>Pujari Remarks:</strong> {b.pujariRemarks}
											</div>
										)}
									</div>
								)}
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
}
