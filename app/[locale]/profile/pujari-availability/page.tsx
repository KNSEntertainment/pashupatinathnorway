"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Calendar, Clock, Plus, RefreshCw, Save, Trash2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SlotItem {
	id: string;
	label: string;
	startHour: string;
	endHour: string;
}

interface DateEntry {
	date: string;
	slots: SlotItem[];
	note?: string;
}

function getTodayIso(): string {
	return new Date().toISOString().split("T")[0];
}

export default function PujariAvailabilityPage() {
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [pujariName, setPujariName] = useState("");
	const [supportsHomeVisit, setSupportsHomeVisit] = useState(true);
	const [defaultSlots, setDefaultSlots] = useState<SlotItem[]>([]);
	const [availableDates, setAvailableDates] = useState<DateEntry[]>([]);

	const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
	const [customStart, setCustomStart] = useState("10:00");
	const [customEnd, setCustomEnd] = useState("12:00");
	const [dateNote, setDateNote] = useState("");

	const [bulkEndDate, setBulkEndDate] = useState<string>("");

	const loadAvailability = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/pujari/availability");
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Access denied or failed to load");
			setPujariName(data.pujari?.name || "");
			setSupportsHomeVisit(Boolean(data.pujari?.supportsHomeVisit));
			setAvailableDates(data.pujari?.availableDates || []);
			setDefaultSlots(data.defaultTimeSlots || []);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to load availability");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		loadAvailability();
	}, []);

	const currentEntry = useMemo(
		() => availableDates.find((d) => d.date === selectedDate) || { date: selectedDate, slots: [], note: "" },
		[availableDates, selectedDate]
	);

	useEffect(() => {
		setDateNote(currentEntry.note || "");
	}, [selectedDate, currentEntry.note]);

	const persistDates = async (nextDates: DateEntry[], nextHomeVisit = supportsHomeVisit) => {
		try {
			setSaving(true);
			const res = await fetch("/api/pujari/availability", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					availableDates: nextDates,
					supportsHomeVisit: nextHomeVisit,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to save");
			setAvailableDates(data.availableDates || []);
			setSupportsHomeVisit(Boolean(data.supportsHomeVisit));
			toast.success("Availability updated! Now visible in the booking UI.");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Save failed");
		} finally {
			setSaving(false);
		}
	};

	const upsertDateSlots = (date: string, slots: SlotItem[], note?: string): DateEntry[] => {
		const filtered = availableDates.filter((d) => d.date !== date);
		if (slots.length === 0) return filtered;
		return [...filtered, { date, slots, note: note ?? dateNote }].sort((a, b) =>
			a.date.localeCompare(b.date)
		);
	};

	const toggleSlotForSelectedDate = (slot: SlotItem) => {
		const exists = currentEntry.slots.some(
			(s) => s.startHour === slot.startHour && s.endHour === slot.endHour
		);
		const nextSlots = exists
			? currentEntry.slots.filter((s) => !(s.startHour === slot.startHour && s.endHour === slot.endHour))
			: [...currentEntry.slots, slot].sort((a, b) => a.startHour.localeCompare(b.startHour));

		const nextDates = upsertDateSlots(selectedDate, nextSlots);
		setAvailableDates(nextDates);
	};

	const addCustomSlot = () => {
		if (!customStart || !customEnd || customStart >= customEnd) {
			toast.error("End time must be after start time");
			return;
		}
		const newSlot: SlotItem = {
			id: `${customStart}-${customEnd}`,
			label: `${customStart} – ${customEnd}`,
			startHour: customStart,
			endHour: customEnd,
		};
		if (currentEntry.slots.some((s) => s.startHour === newSlot.startHour && s.endHour === newSlot.endHour)) {
			toast.error("That time slot is already added for this date");
			return;
		}
		const nextSlots = [...currentEntry.slots, newSlot].sort((a, b) =>
			a.startHour.localeCompare(b.startHour)
		);
		setAvailableDates(upsertDateSlots(selectedDate, nextSlots));
	};

	const applyCurrentSlotsToRange = () => {
		if (!bulkEndDate || bulkEndDate < selectedDate) {
			toast.error("Please choose an end date on or after the selected date");
			return;
		}
		if (currentEntry.slots.length === 0) {
			toast.error("Select at least one time slot on the start date first");
			return;
		}

		const nextMap = new Map(availableDates.map((d) => [d.date, d]));
		const cursor = new Date(`${selectedDate}T12:00:00Z`);
		const end = new Date(`${bulkEndDate}T12:00:00Z`);
		let count = 0;

		while (cursor <= end && count < 60) {
			const iso = cursor.toISOString().split("T")[0];
			nextMap.set(iso, { date: iso, slots: [...currentEntry.slots], note: dateNote });
			cursor.setUTCDate(cursor.getUTCDate() + 1);
			count++;
		}

		const merged = Array.from(nextMap.values()).sort((a, b) => a.date.localeCompare(b.date));
		setAvailableDates(merged);
		persistDates(merged);
	};

	if (loading) {
		return (
			<div className="p-8 text-center text-gray-500">
				<RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand_secondary" />
				Loading Pujari schedule...
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Pujari Availability Schedule</h1>
					<p className="text-sm text-gray-600">
						Namaste <strong>{pujariName}</strong>. Pick dates and time slots below — devotees will see these exact open slots when they select a date in the booking form.
					</p>
				</div>
				<Button
					onClick={() => persistDates(availableDates)}
					disabled={saving}
					className="bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2"
				>
					<Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Schedule"}
				</Button>
			</div>

			{/* Home Visit Preference */}
			<div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between">
				<div>
					<div className="font-semibold text-sm text-gray-900">Available for Home Visits</div>
					<div className="text-xs text-gray-500">Allow devotees to book you for home ceremonies</div>
				</div>
				<input
					type="checkbox"
					checked={supportsHomeVisit}
					onChange={(e) => {
						const val = e.target.checked;
						setSupportsHomeVisit(val);
						persistDates(availableDates, val);
					}}
					className="h-4 w-4"
				/>
			</div>

			{/* Date & Slots Editor */}
			<div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5 shadow-sm">
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div>
						<Label className="flex items-center gap-1.5 font-semibold">
							<Calendar className="w-4 h-4 text-brand_secondary" /> Select Date to Configure
						</Label>
						<Input
							type="date"
							min={getTodayIso()}
							value={selectedDate}
							onChange={(e) => setSelectedDate(e.target.value)}
							className="mt-1.5"
						/>
					</div>
					<div>
						<Label>Optional Note for {selectedDate}</Label>
						<Input
							value={dateNote}
							onChange={(e) => {
								setDateNote(e.target.value);
								if (currentEntry.slots.length > 0) {
									setAvailableDates(upsertDateSlots(selectedDate, currentEntry.slots, e.target.value));
								}
							}}
							placeholder="e.g., Available for morning rudrabhishekam"
							className="mt-1.5"
						/>
					</div>
				</div>

				{/* Preset Slots */}
				<div>
					<Label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-2">
						Toggle Temple Time Slots for {selectedDate}
					</Label>
					<div className="flex flex-wrap gap-2">
						{defaultSlots.map((slot) => {
							const active = currentEntry.slots.some(
								(s) => s.startHour === slot.startHour && s.endHour === slot.endHour
							);
							return (
								<button
									key={slot.id}
									type="button"
									onClick={() => toggleSlotForSelectedDate(slot)}
									className={`px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all ${
										active
											? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
											: "bg-white text-gray-700 border-gray-200 hover:border-amber-400"
									}`}
								>
									{active && <CheckCircle2 className="w-3.5 h-3.5" />}
									<Clock className="w-3.5 h-3.5" />
									{slot.label}
								</button>
							);
						})}
					</div>
				</div>

				{/* Custom Time Slot */}
				<div className="border-t border-gray-100 pt-4">
					<Label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-2">
						Or Add Custom Time Slot for {selectedDate}
					</Label>
					<div className="flex flex-wrap items-end gap-2">
						<div>
							<Label className="text-xs">From</Label>
							<Input type="time" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="w-32 h-9" />
						</div>
						<div>
							<Label className="text-xs">To</Label>
							<Input type="time" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="w-32 h-9" />
						</div>
						<Button type="button" variant="outline" onClick={addCustomSlot} className="h-9 gap-1">
							<Plus className="w-4 h-4" /> Add Slot
						</Button>
					</div>
				</div>

				{/* Selected Date Active Slots */}
				{currentEntry.slots.length > 0 && (
					<div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-3">
						<div className="text-xs font-bold text-amber-950">
							Open Slots on {selectedDate} ({currentEntry.slots.length})
						</div>
						<div className="flex flex-wrap gap-2">
							{currentEntry.slots.map((s) => (
								<span
									key={`${s.startHour}-${s.endHour}`}
									className="inline-flex items-center gap-2 bg-white border border-amber-300 px-3 py-1 rounded-full text-xs font-semibold text-gray-800"
								>
									{s.label}
									<button
										type="button"
										onClick={() => toggleSlotForSelectedDate(s)}
										className="text-red-600 hover:text-red-800"
									>
										×
									</button>
								</span>
							))}
						</div>

						{/* Bulk Copy to Date Range */}
						<div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-end gap-3">
							<div>
								<Label className="text-xs text-amber-950">Copy these slots daily until date:</Label>
								<Input
									type="date"
									min={selectedDate}
									value={bulkEndDate}
									onChange={(e) => setBulkEndDate(e.target.value)}
									className="h-9 w-44 bg-white mt-1"
								/>
							</div>
							<Button type="button" variant="outline" size="sm" onClick={applyCurrentSlotsToRange}>
								Apply to Date Range &amp; Save
							</Button>
						</div>
					</div>
				)}
			</div>

			{/* Overview of All Configured Dates */}
			<div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
				<div className="px-6 py-4 border-b border-gray-200 font-bold text-gray-900">
					Your Published Available Dates ({availableDates.length})
				</div>
				{availableDates.length === 0 ? (
					<div className="p-8 text-center text-sm text-gray-500">
						No dates published yet. Select a date above, toggle time slots, and click &ldquo;Save Schedule&rdquo;.
					</div>
				) : (
					<div className="divide-y divide-gray-100">
						{availableDates.map((entry) => (
							<div key={entry.date} className="p-4 flex flex-wrap items-center justify-between gap-3">
								<div>
									<button
										type="button"
										onClick={() => setSelectedDate(entry.date)}
										className="font-bold text-sm text-brand_secondary hover:underline"
									>
										{entry.date}
									</button>
									{entry.note && <div className="text-xs text-gray-500">{entry.note}</div>}
									<div className="flex flex-wrap gap-1.5 mt-1.5">
										{entry.slots.map((s) => (
											<span key={s.label} className="text-[11px] bg-gray-100 px-2 py-0.5 rounded">
												{s.label}
											</span>
										))}
									</div>
								</div>
								<Button
									size="sm"
									variant="outline"
									onClick={() => {
										const next = availableDates.filter((d) => d.date !== entry.date);
										setAvailableDates(next);
										persistDates(next);
									}}
									className="text-red-600 hover:text-red-700"
								>
									<Trash2 className="w-3.5 h-3.5" />
								</Button>
							</div>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
