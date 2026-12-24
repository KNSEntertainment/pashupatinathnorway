"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
	Building2,
	Edit,
	Flame,
	Image as ImageIcon,
	Plus,
	RefreshCw,
	Save,
	Settings,
	Trash2,
	Upload,
	X,
} from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UniversalLoader from "@/components/ui/UniversalLoader";

type LocaleCode = "en" | "no" | "ne";

interface LocalizedField {
	en: string;
	no: string;
	ne: string;
}

interface LocalizedListField {
	en: string[];
	no: string[];
	ne: string[];
}

interface PujaItem {
	_id?: string;
	slug?: string;
	title: LocalizedField;
	subtitle: LocalizedField;
	badge: LocalizedField;
	durationMinutes: number;
	priceNOK: number;
	allowsHomeVisit: boolean;
	imageUrl?: string;
	samagriItems: LocalizedListField;
	order: number;
	isActive: boolean;
}

interface HallItem {
	_id?: string;
	slug?: string;
	title: LocalizedField;
	subtitle: LocalizedField;
	capacity: LocalizedField;
	durationHours: number;
	priceNOK: number;
	includesKeyboxPin: boolean;
	highlights: LocalizedListField;
	order: number;
	isActive: boolean;
}

interface TimeSlotItem {
	id: string;
	label: string;
	startHour: string;
	endHour: string;
}

interface ConfigItem {
	isDemoMode: boolean;
	homeVisitTravelFeeNOK: number;
	samagriKitPriceNOK: number;
	memberDiscountPercent: number;
	defaultTimeSlots: TimeSlotItem[];
	badgeText: LocalizedField;
	sectionTitle: LocalizedField;
	sectionSubtitle: LocalizedField;
	keyboxNotice: LocalizedField;
}

const EMPTY_LOCALIZED: LocalizedField = { en: "", no: "", ne: "" };
const EMPTY_LIST: LocalizedListField = { en: [], no: [], ne: [] };

const LOCALES: Array<{ code: LocaleCode; label: string }> = [
	{ code: "en", label: "English" },
	{ code: "no", label: "Norwegian" },
	{ code: "ne", label: "Nepali" },
];

export default function BookingCatalogAdmin() {
	const [activeTab, setActiveTab] = useState<"pujas" | "halls" | "config">("pujas");
	const [langTab, setLangTab] = useState<LocaleCode>("en");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [uploadingImage, setUploadingImage] = useState(false);

	const [pujas, setPujas] = useState<PujaItem[]>([]);
	const [halls, setHalls] = useState<HallItem[]>([]);
	const [config, setConfig] = useState<ConfigItem | null>(null);

	const [editingPuja, setEditingPuja] = useState<PujaItem | null>(null);
	const [editingHall, setEditingHall] = useState<HallItem | null>(null);
	const [newSlotStart, setNewSlotStart] = useState("09:00");
	const [newSlotEnd, setNewSlotEnd] = useState("11:00");

	const fetchCatalog = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/admin/booking-catalog");
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to load catalog");
			setPujas(data.pujas || []);
			setHalls(data.halls || []);
			setConfig(data.config || null);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to fetch catalog");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchCatalog();
	}, []);

	const uploadPujaImage = async (file: File) => {
		try {
			setUploadingImage(true);
			const formData = new FormData();
			formData.append("file", file);
			formData.append("folder", "rituals_images");
			const res = await fetch("/api/upload", {
				method: "POST",
				body: formData,
			});
			const data = await res.json();
			if (!res.ok || !data.url) {
				throw new Error(data?.error || "Failed to upload image");
			}
			setEditingPuja((prev) => (prev ? { ...prev, imageUrl: data.url } : prev));
			toast.success("Image uploaded");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to upload image");
		} finally {
			setUploadingImage(false);
		}
	};

	const savePuja = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editingPuja) return;
		if (!editingPuja.title.en.trim()) {
			toast.error("English title is required");
			return;
		}
		try {
			setSaving(true);
			const isNew = !editingPuja._id;
			const res = await fetch("/api/admin/booking-catalog", {
				method: isNew ? "POST" : "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					kind: "puja",
					id: editingPuja._id,
					data: editingPuja,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to save puja");
			toast.success(isNew ? "Puja service created" : "Puja service updated");
			setEditingPuja(null);
			fetchCatalog();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save puja");
		} finally {
			setSaving(false);
		}
	};

	const deletePuja = async (id: string) => {
		if (!confirm("Delete this puja service?")) return;
		try {
			const res = await fetch(`/api/admin/booking-catalog?kind=puja&id=${id}`, {
				method: "DELETE",
			});
			if (!res.ok) throw new Error("Failed to delete puja");
			toast.success("Puja service deleted");
			fetchCatalog();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Delete failed");
		}
	};

	const saveHall = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editingHall) return;
		if (!editingHall.title.en.trim()) {
			toast.error("English title is required");
			return;
		}
		try {
			setSaving(true);
			const isNew = !editingHall._id;
			const res = await fetch("/api/admin/booking-catalog", {
				method: isNew ? "POST" : "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					kind: "hall",
					id: editingHall._id,
					data: editingHall,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to save temple area");
			toast.success(isNew ? "Temple area created" : "Temple area updated");
			setEditingHall(null);
			fetchCatalog();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save temple area");
		} finally {
			setSaving(false);
		}
	};

	const deleteHall = async (id: string) => {
		if (!confirm("Delete this temple area / hall?")) return;
		try {
			const res = await fetch(`/api/admin/booking-catalog?kind=hall&id=${id}`, {
				method: "DELETE",
			});
			if (!res.ok) throw new Error("Failed to delete temple area");
			toast.success("Temple area deleted");
			fetchCatalog();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Delete failed");
		}
	};

	const saveConfig = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!config) return;
		try {
			setSaving(true);
			const res = await fetch("/api/admin/booking-catalog", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					kind: "config",
					data: config,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to save settings");
			toast.success("Booking rates & UI content saved");
			setConfig(data.config);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save settings");
		} finally {
			setSaving(false);
		}
	};

	const renderLangTabs = () => (
		<div className="flex gap-2 border-b border-gray-200 pb-2 mb-4">
			{LOCALES.map((loc) => (
				<button
					key={loc.code}
					type="button"
					onClick={() => setLangTab(loc.code)}
					className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
						langTab === loc.code
							? "bg-brand_secondary text-white"
							: "bg-gray-100 text-gray-700 hover:bg-gray-200"
					}`}
				>
					{loc.label} ({loc.code.toUpperCase()})
				</button>
			))}
		</div>
	);

	if (loading) {
		return (
			<div className="flex items-center justify-center h-64">
				<UniversalLoader />
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Booking UI, Catalog &amp; Rates</h1>
					<p className="text-sm text-gray-600">
						Manage Temple Puja types, Samagri checklists, Temple Areas/Halls, Rates, and localized UI labels.
					</p>
				</div>
				<Button variant="outline" onClick={fetchCatalog} className="gap-2">
					<RefreshCw className="w-4 h-4" /> Refresh
				</Button>
			</div>

			{/* Top Tabs */}
			<div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
				<button
					type="button"
					onClick={() => setActiveTab("pujas")}
					className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
						activeTab === "pujas"
							? "bg-brand_secondary text-white"
							: "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
					}`}
				>
					<Flame className="w-4 h-4" /> Puja Types &amp; Samagri ({pujas.length})
				</button>
				<button
					type="button"
					onClick={() => setActiveTab("halls")}
					className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
						activeTab === "halls"
							? "bg-brand_secondary text-white"
							: "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
					}`}
				>
					<Building2 className="w-4 h-4" /> Temple Areas / Halls ({halls.length})
				</button>
				<button
					type="button"
					onClick={() => setActiveTab("config")}
					className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
						activeTab === "config"
							? "bg-brand_secondary text-white"
							: "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
					}`}
				>
					<Settings className="w-4 h-4" /> Rates &amp; UI Content
				</button>
			</div>

			{/* TAB 1: PUJA SERVICES */}
			{activeTab === "pujas" && (
				<div className="space-y-4">
					<div className="flex justify-end">
						<Button
							onClick={() =>
								setEditingPuja({
									title: { ...EMPTY_LOCALIZED },
									subtitle: { ...EMPTY_LOCALIZED },
									badge: { ...EMPTY_LOCALIZED },
									durationMinutes: 90,
									priceNOK: 1100,
									allowsHomeVisit: true,
									imageUrl: "",
									samagriItems: { ...EMPTY_LIST },
									order: pujas.length + 1,
									isActive: true,
								})
							}
							className="bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2"
						>
							<Plus className="w-4 h-4" /> Add Puja Type
						</Button>
					</div>

					{editingPuja && (
						<form
							onSubmit={savePuja}
							className="bg-white rounded-xl border border-amber-300 shadow-md p-6 space-y-4"
						>
							<div className="flex items-center justify-between">
								<h2 className="text-lg font-bold text-gray-900">
									{editingPuja._id ? "Edit Puja Service" : "New Puja Service"}
								</h2>
								<button type="button" onClick={() => setEditingPuja(null)} className="text-gray-500 hover:text-gray-800">
									<X className="w-5 h-5" />
								</button>
							</div>

							{renderLangTabs()}

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<Label>Title ({langTab.toUpperCase()})</Label>
									<Input
										value={editingPuja.title[langTab] || ""}
										onChange={(e) =>
											setEditingPuja({
												...editingPuja,
												title: { ...editingPuja.title, [langTab]: e.target.value },
											})
										}
										placeholder="e.g., Satyanarayan Puja"
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Badge ({langTab.toUpperCase()}, Optional)</Label>
									<Input
										value={editingPuja.badge?.[langTab] || ""}
										onChange={(e) =>
											setEditingPuja({
												...editingPuja,
												badge: { ...editingPuja.badge, [langTab]: e.target.value },
											})
										}
										placeholder="e.g., Most Popular"
										className="mt-1"
									/>
								</div>
							</div>

							<div>
								<Label>Subtitle / Description ({langTab.toUpperCase()})</Label>
								<Input
									value={editingPuja.subtitle?.[langTab] || ""}
									onChange={(e) =>
										setEditingPuja({
											...editingPuja,
											subtitle: { ...editingPuja.subtitle, [langTab]: e.target.value },
										})
									}
									placeholder="Short description shown on booking card"
									className="mt-1"
								/>
							</div>

							<div>
								<Label>Samagri Items ({langTab.toUpperCase()}) — comma separated</Label>
								<Input
									value={(editingPuja.samagriItems?.[langTab] || []).join(", ")}
									onChange={(e) =>
										setEditingPuja({
											...editingPuja,
											samagriItems: {
												...editingPuja.samagriItems,
												[langTab]: e.target.value
													.split(",")
													.map((s) => s.trim())
													.filter(Boolean),
											},
										})
									}
									placeholder="Kalash & Coconut, Panchamrit, Fruits & Sweets"
									className="mt-1"
								/>
							</div>

							<div className="space-y-2">
								<Label>Ritual Photo (shown on /rituals page)</Label>
								<div className="flex flex-wrap items-center gap-3">
									<input
										type="file"
										accept="image/jpeg,image/png,image/webp,image/gif"
										id="puja-image-upload"
										className="hidden"
										onChange={(e) => {
											const file = e.target.files?.[0];
											if (file) uploadPujaImage(file);
											e.target.value = "";
										}}
									/>
									<label
										htmlFor="puja-image-upload"
										className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
									>
										<Upload className="w-4 h-4" />
										{uploadingImage ? "Uploading..." : "Upload Image"}
									</label>
									<Input
										value={editingPuja.imageUrl || ""}
										onChange={(e) => setEditingPuja({ ...editingPuja, imageUrl: e.target.value })}
										placeholder="Or paste image URL..."
										className="flex-1 min-w-[220px]"
									/>
									{editingPuja.imageUrl && (
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => setEditingPuja({ ...editingPuja, imageUrl: "" })}
											className="text-red-600 hover:text-red-700"
										>
											Remove
										</Button>
									)}
								</div>
								{editingPuja.imageUrl && (
									<div className="relative w-32 h-24 rounded-lg overflow-hidden border border-gray-200">
										<Image
											src={editingPuja.imageUrl}
											alt={editingPuja.title.en || "Puja preview"}
											fill
											className="object-cover"
											sizes="128px"
										/>
									</div>
								)}
							</div>

							<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
								<div>
									<Label>Rate (NOK)</Label>
									<Input
										type="number"
										min={0}
										value={editingPuja.priceNOK}
										onChange={(e) => setEditingPuja({ ...editingPuja, priceNOK: Number(e.target.value) })}
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Duration (minutes)</Label>
									<Input
										type="number"
										min={15}
										value={editingPuja.durationMinutes}
										onChange={(e) =>
											setEditingPuja({ ...editingPuja, durationMinutes: Number(e.target.value) })
										}
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Display Order</Label>
									<Input
										type="number"
										value={editingPuja.order}
										onChange={(e) => setEditingPuja({ ...editingPuja, order: Number(e.target.value) })}
										className="mt-1"
									/>
								</div>
								<div className="flex flex-col justify-end gap-2 pb-1">
									<label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
										<input
											type="checkbox"
											checked={editingPuja.allowsHomeVisit}
											onChange={(e) =>
												setEditingPuja({ ...editingPuja, allowsHomeVisit: e.target.checked })
											}
										/>
										Allows Home Visit
									</label>
									<label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
										<input
											type="checkbox"
											checked={editingPuja.isActive}
											onChange={(e) => setEditingPuja({ ...editingPuja, isActive: e.target.checked })}
										/>
										Active in UI
									</label>
								</div>
							</div>

							<div className="flex justify-end gap-2 pt-2">
								<Button type="button" variant="outline" onClick={() => setEditingPuja(null)}>
									Cancel
								</Button>
								<Button type="submit" disabled={saving} className="bg-brand_secondary text-white gap-2">
									<Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Puja"}
								</Button>
							</div>
						</form>
					)}

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						{pujas.map((p) => (
							<div
								key={p._id}
								className={`bg-white rounded-xl border p-4 space-y-2 ${
									p.isActive ? "border-gray-200" : "border-gray-200 opacity-60"
								}`}
							>
								<div className="flex items-start justify-between gap-3">
									<div className="flex items-start gap-3 min-w-0">
										{p.imageUrl ? (
											<div className="relative w-14 h-14 rounded-lg overflow-hidden border border-gray-200 flex-shrink-0">
												<Image src={p.imageUrl} alt={p.title.en} fill className="object-cover" sizes="56px" />
											</div>
										) : (
											<div className="w-14 h-14 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center flex-shrink-0 text-stone-400">
												<ImageIcon className="w-5 h-5" />
											</div>
										)}
										<div className="min-w-0">
											<div className="font-bold text-gray-900 truncate">{p.title.en}</div>
											<div className="text-xs text-gray-500">
												NO: {p.title.no || "—"} | NE: {p.title.ne || "—"}
											</div>
										</div>
									</div>
									<span className="font-bold text-brand_secondary text-sm whitespace-nowrap">{p.priceNOK} NOK</span>
								</div>
								<p className="text-xs text-gray-600">{p.subtitle?.en}</p>
								<div className="flex flex-wrap gap-1.5 text-[11px]">
									<span className="bg-gray-100 px-2 py-0.5 rounded">{p.durationMinutes} min</span>
									<span className="bg-gray-100 px-2 py-0.5 rounded">
										{p.allowsHomeVisit ? "Temple & Home" : "Temple Only"}
									</span>
									<span
										className={`px-2 py-0.5 rounded ${
											p.isActive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
										}`}
									>
										{p.isActive ? "Active" : "Hidden"}
									</span>
								</div>
								<div className="text-[11px] text-gray-500">
									<strong>Samagri:</strong> {(p.samagriItems?.en || []).join(", ") || "None"}
								</div>
								<div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
									<Button size="sm" variant="outline" onClick={() => setEditingPuja(p)} className="gap-1">
										<Edit className="w-3.5 h-3.5" /> Edit
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => p._id && deletePuja(p._id)}
										className="text-red-600 hover:text-red-700 gap-1"
									>
										<Trash2 className="w-3.5 h-3.5" /> Delete
									</Button>
								</div>
							</div>
						))}
					</div>
				</div>
			)}

			{/* TAB 2: TEMPLE AREAS / HALLS */}
			{activeTab === "halls" && (
				<div className="space-y-4">
					<div className="flex justify-end">
						<Button
							onClick={() =>
								setEditingHall({
									title: { ...EMPTY_LOCALIZED },
									subtitle: { ...EMPTY_LOCALIZED },
									capacity: { en: "Up to 60 guests", no: "Opptil 60 gjester", ne: "६० जनासम्म" },
									durationHours: 4,
									priceNOK: 2000,
									includesKeyboxPin: true,
									highlights: { ...EMPTY_LIST },
									order: halls.length + 1,
									isActive: true,
								})
							}
							className="bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2"
						>
							<Plus className="w-4 h-4" /> Add Temple Area / Hall
						</Button>
					</div>

					{editingHall && (
						<form
							onSubmit={saveHall}
							className="bg-white rounded-xl border border-amber-300 shadow-md p-6 space-y-4"
						>
							<div className="flex items-center justify-between">
								<h2 className="text-lg font-bold text-gray-900">
									{editingHall._id ? "Edit Temple Area / Hall" : "New Temple Area / Hall"}
								</h2>
								<button type="button" onClick={() => setEditingHall(null)} className="text-gray-500 hover:text-gray-800">
									<X className="w-5 h-5" />
								</button>
							</div>

							{renderLangTabs()}

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<Label>Area / Hall Name ({langTab.toUpperCase()})</Label>
									<Input
										value={editingHall.title[langTab] || ""}
										onChange={(e) =>
											setEditingHall({
												...editingHall,
												title: { ...editingHall.title, [langTab]: e.target.value },
											})
										}
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Capacity Label ({langTab.toUpperCase()})</Label>
									<Input
										value={editingHall.capacity?.[langTab] || ""}
										onChange={(e) =>
											setEditingHall({
												...editingHall,
												capacity: { ...editingHall.capacity, [langTab]: e.target.value },
											})
										}
										placeholder="Up to 80 guests"
										className="mt-1"
									/>
								</div>
							</div>

							<div>
								<Label>Description ({langTab.toUpperCase()})</Label>
								<Input
									value={editingHall.subtitle?.[langTab] || ""}
									onChange={(e) =>
										setEditingHall({
											...editingHall,
											subtitle: { ...editingHall.subtitle, [langTab]: e.target.value },
										})
									}
									className="mt-1"
								/>
							</div>

							<div>
								<Label>Highlights ({langTab.toUpperCase()}) — comma separated</Label>
								<Input
									value={(editingHall.highlights?.[langTab] || []).join(", ")}
									onChange={(e) =>
										setEditingHall({
											...editingHall,
											highlights: {
												...editingHall.highlights,
												[langTab]: e.target.value
													.split(",")
													.map((s) => s.trim())
													.filter(Boolean),
											},
										})
									}
									className="mt-1"
								/>
							</div>

							<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
								<div>
									<Label>Rate (NOK)</Label>
									<Input
										type="number"
										min={0}
										value={editingHall.priceNOK}
										onChange={(e) => setEditingHall({ ...editingHall, priceNOK: Number(e.target.value) })}
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Duration (hours)</Label>
									<Input
										type="number"
										min={1}
										value={editingHall.durationHours}
										onChange={(e) =>
											setEditingHall({ ...editingHall, durationHours: Number(e.target.value) })
										}
										className="mt-1"
									/>
								</div>
								<div>
									<Label>Display Order</Label>
									<Input
										type="number"
										value={editingHall.order}
										onChange={(e) => setEditingHall({ ...editingHall, order: Number(e.target.value) })}
										className="mt-1"
									/>
								</div>
								<div className="flex flex-col justify-end gap-2 pb-1">
									<label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
										<input
											type="checkbox"
											checked={editingHall.includesKeyboxPin}
											onChange={(e) =>
												setEditingHall({ ...editingHall, includesKeyboxPin: e.target.checked })
											}
										/>
										Includes 6-Digit Keybox PIN
									</label>
									<label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
										<input
											type="checkbox"
											checked={editingHall.isActive}
											onChange={(e) => setEditingHall({ ...editingHall, isActive: e.target.checked })}
										/>
										Active in UI
									</label>
								</div>
							</div>

							<div className="flex justify-end gap-2 pt-2">
								<Button type="button" variant="outline" onClick={() => setEditingHall(null)}>
									Cancel
								</Button>
								<Button type="submit" disabled={saving} className="bg-brand_secondary text-white gap-2">
									<Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Temple Area"}
								</Button>
							</div>
						</form>
					)}

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						{halls.map((h) => (
							<div
								key={h._id}
								className={`bg-white rounded-xl border p-4 space-y-2 ${
									h.isActive ? "border-gray-200" : "border-gray-200 opacity-60"
								}`}
							>
								<div className="flex items-start justify-between gap-2">
									<div>
										<div className="font-bold text-gray-900">{h.title.en}</div>
										<div className="text-xs text-gray-500">
											NO: {h.title.no || "—"} | NE: {h.title.ne || "—"}
										</div>
									</div>
									<span className="font-bold text-brand_secondary text-sm">{h.priceNOK} NOK</span>
								</div>
								<p className="text-xs text-gray-600">{h.subtitle?.en}</p>
								<div className="flex flex-wrap gap-1.5 text-[11px]">
									<span className="bg-gray-100 px-2 py-0.5 rounded">{h.capacity?.en}</span>
									<span className="bg-gray-100 px-2 py-0.5 rounded">{h.durationHours} hrs</span>
									{h.includesKeyboxPin && (
										<span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded">6-Digit Keybox PIN</span>
									)}
								</div>
								<div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
									<Button size="sm" variant="outline" onClick={() => setEditingHall(h)} className="gap-1">
										<Edit className="w-3.5 h-3.5" /> Edit
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => h._id && deleteHall(h._id)}
										className="text-red-600 hover:text-red-700 gap-1"
									>
										<Trash2 className="w-3.5 h-3.5" /> Delete
									</Button>
								</div>
							</div>
						))}
					</div>
				</div>
			)}

			{/* TAB 3: GLOBAL RATES & UI CONTENT */}
			{activeTab === "config" && config && (
				<form onSubmit={saveConfig} className="bg-white rounded-xl border border-gray-200 p-6 space-y-6">
					<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
						<div>
							<Label>Home Visit Travel Fee (NOK)</Label>
							<Input
								type="number"
								min={0}
								value={config.homeVisitTravelFeeNOK}
								onChange={(e) =>
									setConfig({ ...config, homeVisitTravelFeeNOK: Number(e.target.value) })
								}
								className="mt-1"
							/>
						</div>
						<div>
							<Label>Temple Samagri Kit Rate (NOK)</Label>
							<Input
								type="number"
								min={0}
								value={config.samagriKitPriceNOK}
								onChange={(e) =>
									setConfig({ ...config, samagriKitPriceNOK: Number(e.target.value) })
								}
								className="mt-1"
							/>
						</div>
						<div>
							<Label>Member Discount (%)</Label>
							<Input
								type="number"
								min={0}
								max={100}
								value={config.memberDiscountPercent}
								onChange={(e) =>
									setConfig({ ...config, memberDiscountPercent: Number(e.target.value) })
								}
								className="mt-1"
							/>
						</div>
						<div className="flex flex-col justify-end pb-1">
							<label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
								<input
									type="checkbox"
									checked={config.isDemoMode}
									onChange={(e) => setConfig({ ...config, isDemoMode: e.target.checked })}
								/>
								Show as Demo Mode
							</label>
							<p className="text-xs text-gray-500 mt-1">
								Demo bookings are not synced to Temple Income. Uncheck when going live to auto-record paid bookings.
							</p>
						</div>
					</div>

					{/* Default Fallback / Hall Slots */}
					<div className="border-t border-gray-100 pt-4 space-y-3">
						<Label className="text-sm font-bold">Default Time Slots (used for Hall Hire &amp; Fallback)</Label>
						<div className="flex flex-wrap gap-2">
							{config.defaultTimeSlots.map((slot) => (
								<span
									key={slot.id}
									className="inline-flex items-center gap-2 bg-gray-100 px-3 py-1.5 rounded-lg text-xs font-medium"
								>
									{slot.label}
									<button
										type="button"
										onClick={() =>
											setConfig({
												...config,
												defaultTimeSlots: config.defaultTimeSlots.filter((s) => s.id !== slot.id),
											})
										}
										className="text-red-600 hover:text-red-800"
									>
										<X className="w-3.5 h-3.5" />
									</button>
								</span>
							))}
						</div>
						<div className="flex flex-wrap items-end gap-2">
							<div>
								<Label className="text-xs">Start</Label>
								<Input type="time" value={newSlotStart} onChange={(e) => setNewSlotStart(e.target.value)} className="w-32 h-9" />
							</div>
							<div>
								<Label className="text-xs">End</Label>
								<Input type="time" value={newSlotEnd} onChange={(e) => setNewSlotEnd(e.target.value)} className="w-32 h-9" />
							</div>
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									const label = `${newSlotStart} – ${newSlotEnd}`;
									const id = `${newSlotStart}-${newSlotEnd}`;
									if (config.defaultTimeSlots.some((s) => s.id === id)) return;
									setConfig({
										...config,
										defaultTimeSlots: [
											...config.defaultTimeSlots,
											{ id, label, startHour: newSlotStart, endHour: newSlotEnd },
										],
									});
								}}
								className="h-9 gap-1"
							>
								<Plus className="w-4 h-4" /> Add Slot
							</Button>
						</div>
					</div>

					{/* Customizable Localized UI Texts */}
					<div className="border-t border-gray-100 pt-4 space-y-4">
						<div className="font-bold text-sm text-gray-900">Homepage Booking UI Headings</div>
						{renderLangTabs()}

						<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
							<div>
								<Label>Top Badge Text ({langTab.toUpperCase()})</Label>
								<Input
									value={config.badgeText?.[langTab] || ""}
									onChange={(e) =>
										setConfig({
											...config,
											badgeText: { ...config.badgeText, [langTab]: e.target.value },
										})
									}
									className="mt-1"
								/>
							</div>
							<div>
								<Label>Section Heading ({langTab.toUpperCase()})</Label>
								<Input
									value={config.sectionTitle?.[langTab] || ""}
									onChange={(e) =>
										setConfig({
											...config,
											sectionTitle: { ...config.sectionTitle, [langTab]: e.target.value },
										})
									}
									className="mt-1"
								/>
							</div>
						</div>

						<div>
							<Label>Section Subtitle ({langTab.toUpperCase()})</Label>
							<Input
								value={config.sectionSubtitle?.[langTab] || ""}
								onChange={(e) =>
									setConfig({
										...config,
										sectionSubtitle: { ...config.sectionSubtitle, [langTab]: e.target.value },
									})
								}
								className="mt-1"
							/>
						</div>

						<div>
							<Label>Keybox PIN Notice ({langTab.toUpperCase()})</Label>
							<Input
								value={config.keyboxNotice?.[langTab] || ""}
								onChange={(e) =>
									setConfig({
										...config,
										keyboxNotice: { ...config.keyboxNotice, [langTab]: e.target.value },
									})
								}
								className="mt-1"
							/>
						</div>
					</div>

					<div className="flex justify-end">
						<Button type="submit" disabled={saving} className="bg-brand_secondary text-white gap-2">
							<Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Rates & UI Settings"}
						</Button>
					</div>
				</form>
			)}
		</div>
	);
}
