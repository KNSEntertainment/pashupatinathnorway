"use client";

import { useMemo, useState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import CancelBookingPanel from "@/components/CancelBookingPanel";
import {
	Calendar,
	CheckCircle2,
	Clock,
	CreditCard,
	Flame,
	Home,
	Info,
	KeyRound,
	Lock,
	Mail,
	MapPin,
	Sparkles,
	UserCheck,
	Users,
	Building2,
	AlertCircle,
	Loader2,
	XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UniversalLoader from "@/components/ui/UniversalLoader";

type BookingCategory = "pujari" | "hall" | "combined";
type ActiveTabMode = BookingCategory | "cancel";
type LocationType = "temple" | "home_visit";

interface CatalogPuja {
	id: string;
	slug: string;
	title: string;
	subtitle: string;
	badge?: string;
	durationMinutes: number;
	priceNOK: number;
	allowsHomeVisit: boolean;
	samagriItems: string[];
}

interface CatalogHall {
	id: string;
	slug: string;
	title: string;
	subtitle: string;
	capacity: string;
	durationHours: number;
	priceNOK: number;
	includesKeyboxPin: boolean;
	highlights: string[];
}

interface CatalogPujari {
	id: string;
	name: string;
	title: string;
	languages: string[];
	supportsHomeVisit: boolean;
	availableDateCount: number;
}

interface AvailableSlot {
	id: string;
	label: string;
	startHour: string;
	endHour: string;
	availablePujaris: string[];
}

interface CatalogConfig {
	isDemoMode: boolean;
	homeVisitTravelFeeNOK: number;
	samagriKitPriceNOK: number;
	memberDiscountPercent: number;
	badgeText?: string;
	sectionTitle?: string;
	sectionSubtitle?: string;
	keyboxNotice?: string;
}

function getTomorrowIsoDate(): string {
	const d = new Date();
	d.setDate(d.getDate() + 1);
	return d.toISOString().split("T")[0];
}

function getTodayIsoDate(): string {
	return new Date().toISOString().split("T")[0];
}

export default function DemoBookingSection() {
	const locale = useLocale();
	const t = useTranslations("booking");

	const [catalogLoading, setCatalogLoading] = useState(true);
	const [pujas, setPujas] = useState<CatalogPuja[]>([]);
	const [halls, setHalls] = useState<CatalogHall[]>([]);
	const [pujaris, setPujaris] = useState<CatalogPujari[]>([]);
	const [config, setConfig] = useState<CatalogConfig>({
		isDemoMode: true,
		homeVisitTravelFeeNOK: 400,
		samagriKitPriceNOK: 350,
		memberDiscountPercent: 20,
	});

	const [category, setCategory] = useState<BookingCategory>("pujari");
	const [activeMode, setActiveMode] = useState<ActiveTabMode>("pujari");
	const [pujaId, setPujaId] = useState<string>("");
	const [hallId, setHallId] = useState<string>("");
	const [locationType, setLocationType] = useState<LocationType>("temple");
	const [pujariId, setPujariId] = useState<string>("any");
	const [date, setDate] = useState<string>(getTomorrowIsoDate);

	const [slotsLoading, setSlotsLoading] = useState(false);
	const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([]);
	const [upcomingDates, setUpcomingDates] = useState<string[]>([]);
	const [timeSlotId, setTimeSlotId] = useState<string>("");

	const [includeSamagriKit, setIncludeSamagriKit] = useState<boolean>(false);
	const [isTempleMember, setIsTempleMember] = useState<boolean>(false);

	const [customerName, setCustomerName] = useState<string>("");
	const [customerEmail, setCustomerEmail] = useState<string>("");
	const [customerPhone, setCustomerPhone] = useState<string>("");
	const [homeAddress, setHomeAddress] = useState<string>("");
	const [gotraOrNotes, setGotraOrNotes] = useState<string>("");

	const [submitting, setSubmitting] = useState<boolean>(false);
	const [errorMsg, setErrorMsg] = useState<string>("");
	const [canceledNotice, setCanceledNotice] = useState<boolean>(false);

	useEffect(() => {
		if (typeof window !== "undefined") {
			const params = new URLSearchParams(window.location.search);
			if (params.get("demo_booking_canceled") === "true") {
				setCanceledNotice(true);
			}
		}
	}, []);

	// Fetch live Admin-managed catalog & rates in current locale
	useEffect(() => {
		let active = true;
		const loadCatalog = async () => {
			try {
				setCatalogLoading(true);
				const res = await fetch(`/api/booking/catalog?locale=${locale}`, { cache: "no-store" });
				const data = await res.json();
				if (!res.ok || !active) return;

				const loadedPujas: CatalogPuja[] = data.pujas || [];
				const loadedHalls: CatalogHall[] = data.halls || [];
				setPujas(loadedPujas);
				setHalls(loadedHalls);
				setPujaris(data.pujaris || []);
				if (data.config) setConfig(data.config);

				if (loadedPujas.length > 0) {
					setPujaId((prev) => (loadedPujas.some((p) => p.id === prev) ? prev : loadedPujas[0].id));
				}
				if (loadedHalls.length > 0) {
					setHallId((prev) => (loadedHalls.some((h) => h.id === prev) ? prev : loadedHalls[0].id));
				}
			} catch (err) {
				console.error("Failed loading booking catalog:", err);
			} finally {
				if (active) setCatalogLoading(false);
			}
		};
		loadCatalog();
		return () => {
			active = false;
		};
	}, [locale]);

	const selectedPuja = useMemo(
		() => pujas.find((p) => p.id === pujaId) || pujas[0],
		[pujas, pujaId]
	);

	const selectedHall = useMemo(
		() => halls.find((h) => h.id === hallId) || halls[0],
		[halls, hallId]
	);

	const effectiveLocation: LocationType =
		category === "hall" || !selectedPuja?.allowsHomeVisit ? "temple" : locationType;

	const visiblePujaris = useMemo(
		() =>
			effectiveLocation === "home_visit"
				? pujaris.filter((p) => p.supportsHomeVisit)
				: pujaris,
		[pujaris, effectiveLocation]
	);

	useEffect(() => {
		if (!catalogLoading && pujariId !== "any" && !visiblePujaris.some((p) => p.id === pujariId)) {
			setPujariId("any");
		}
	}, [catalogLoading, pujariId, visiblePujaris]);

	// Fetch real date-based Pujari / Hall availability whenever date, pujariId, category, or location changes
	useEffect(() => {
		if (!date) return;
		let active = true;
		const loadSlots = async () => {
			try {
				setSlotsLoading(true);
				const params = new URLSearchParams({
					date,
					pujariId,
					category,
					locationType: effectiveLocation,
				});
				const res = await fetch(`/api/booking/availability?${params.toString()}`, {
					cache: "no-store",
				});
				const data = await res.json();
				if (!res.ok || !active) return;

				const slots: AvailableSlot[] = data.slots || [];
				setAvailableSlots(slots);
				setUpcomingDates(data.upcomingDates || []);
				setTimeSlotId((prev) => (slots.some((s) => s.id === prev) ? prev : slots[0]?.id || ""));
			} catch (err) {
				console.error("Failed checking availability:", err);
			} finally {
				if (active) setSlotsLoading(false);
			}
		};
		loadSlots();
		return () => {
			active = false;
		};
	}, [date, pujariId, category, effectiveLocation]);

	const pricing = useMemo(() => {
		const includePuja = category === "pujari" || category === "combined";
		const includeHall = category === "hall" || category === "combined";

		const basePriceNOK = includePuja && selectedPuja ? selectedPuja.priceNOK : 0;
		const hallPriceNOK = includeHall && selectedHall ? selectedHall.priceNOK : 0;
		const travelFeeNOK =
			includePuja &&
			effectiveLocation === "home_visit" &&
			selectedPuja?.slug !== "griha-pravesh"
				? config.homeVisitTravelFeeNOK
				: 0;
		const samagriKitNOK = includePuja && includeSamagriKit ? config.samagriKitPriceNOK : 0;

		const subtotal = basePriceNOK + hallPriceNOK + travelFeeNOK + samagriKitNOK;
		const memberDiscountNOK = isTempleMember
			? Math.round((subtotal * config.memberDiscountPercent) / 100)
			: 0;
		const totalNOK = Math.max(50, subtotal - memberDiscountNOK);

		return {
			serviceTitle: includePuja ? selectedPuja?.title || "" : selectedHall?.title || "",
			hallTitle: includeHall ? selectedHall?.title || "" : "",
			basePriceNOK,
			hallPriceNOK,
			travelFeeNOK,
			samagriKitNOK,
			memberDiscountNOK,
			totalNOK,
		};
	}, [
		category,
		selectedPuja,
		selectedHall,
		effectiveLocation,
		includeSamagriKit,
		isTempleMember,
		config,
	]);

	const selectedSlot = useMemo(
		() => availableSlots.find((s) => s.id === timeSlotId) || availableSlots[0],
		[availableSlots, timeSlotId]
	);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg("");

		if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
			setErrorMsg(t("error_name_email_phone"));
			return;
		}
		if (category !== "hall" && effectiveLocation === "home_visit" && !homeAddress.trim()) {
			setErrorMsg(t("error_home_address"));
			return;
		}
		if (!selectedSlot) {
			setErrorMsg(t("error_no_slot"));
			return;
		}

		setSubmitting(true);
		try {
			const res = await fetch("/api/demo-booking/checkout", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					category,
					pujaId: selectedPuja?.id,
					hallId: selectedHall?.id,
					locationType: effectiveLocation,
					pujariId,
					date,
					timeSlotId: selectedSlot.id,
					timeSlotLabel: selectedSlot.label,
					includeSamagriKit,
					isTempleMember,
					customerName: customerName.trim(),
					customerEmail: customerEmail.trim(),
					customerPhone: customerPhone.trim(),
					homeAddress: homeAddress.trim(),
					gotraOrNotes: gotraOrNotes.trim(),
					locale,
				}),
			});

			const data = await res.json();
			if (!res.ok || !data?.url) {
				throw new Error(data?.error || "Could not start Stripe checkout");
			}

			window.location.href = data.url;
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
			setSubmitting(false);
		}
	};

	return (
		<section
			id="demo-booking"
			className="relative w-screen left-1/2 right-1/2 -translate-x-1/2 py-14 sm:py-20 bg-gradient-to-b from-amber-50/80 via-white to-orange-50/40 border-b border-amber-200/70"
		>
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Section Heading */}
				<div className="text-center max-w-3xl mx-auto mb-10">
					{config.isDemoMode && (
						<div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold uppercase tracking-wider mb-4 shadow-sm">
							<Sparkles className="w-3.5 h-3.5 text-brand_secondary" />
							{config.badgeText || t("badge_demo")}
						</div>
					)}
					<h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">
						{config.sectionTitle || t("title")}
					</h2>
					<p className="text-gray-600 text-base sm:text-lg">
						{config.sectionSubtitle || t("subtitle")}
					</p>
				</div>

				{canceledNotice && (
					<div className="max-w-4xl mx-auto mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-amber-900">
						<div className="flex items-center gap-2">
							<AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
							<span>{t("canceled_notice")}</span>
						</div>
						<button
							type="button"
							onClick={() => setCanceledNotice(false)}
							className="text-xs font-semibold underline hover:no-underline"
						>
							{t("dismiss")}
						</button>
					</div>
				)}

				{/* Category Mode Switcher + Cancel Booking Tab */}
				<div className="flex flex-wrap justify-center gap-2.5 mb-8">
					{[
						{
							id: "pujari" as const,
							label: t("tab_pujari"),
							sub: t("tab_pujari_sub"),
							icon: Flame,
						},
						{
							id: "hall" as const,
							label: t("tab_hall"),
							sub: t("tab_hall_sub"),
							icon: Building2,
						},
						{
							id: "combined" as const,
							label: t("tab_combined"),
							sub: t("tab_combined_sub"),
							icon: KeyRound,
						},
						{
							id: "cancel" as const,
							label: t("tab_cancel"),
							sub: t("tab_cancel_sub"),
							icon: XCircle,
						},
					].map((tab) => {
						const Icon = tab.icon;
						const active = activeMode === tab.id;
						return (
							<button
								key={tab.id}
								type="button"
								onClick={() => {
									setActiveMode(tab.id);
									if (tab.id !== "cancel") {
										setCategory(tab.id);
									}
								}}
								className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${
									active
										? "bg-brand_secondary text-white border-brand_secondary shadow-lg shadow-red-900/15"
										: "bg-white text-gray-800 border-gray-200 hover:border-amber-400 hover:bg-amber-50/50"
								}`}
							>
								<div
									className={`p-2 rounded-lg ${
										active ? "bg-white/15 text-brand_primary" : "bg-amber-100 text-brand_secondary"
									}`}
								>
									<Icon className="w-5 h-5" />
								</div>
								<div>
									<div className="font-semibold text-sm leading-tight">{tab.label}</div>
									<div className={`text-xs mt-0.5 ${active ? "text-white/80" : "text-gray-500"}`}>
										{tab.sub}
									</div>
								</div>
							</button>
						);
					})}
				</div>

				{activeMode === "cancel" ? (
					<CancelBookingPanel />
				) : catalogLoading ? (
					<div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-gray-500 flex flex-col items-center">
						<UniversalLoader text={t("loading_catalog")} />
					</div>
				) : (
					<form
						onSubmit={handleSubmit}
						className="bg-white rounded-2xl shadow-xl border border-gray-200/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12"
					>
						{/* Left Column: Service, Hall, Date & Slot */}
						<div className="lg:col-span-7 p-6 sm:p-8 space-y-7 border-b lg:border-b-0 lg:border-r border-gray-100">
							{category !== "hall" && selectedPuja && (
								<div>
									<div className="flex items-center justify-between mb-3">
										<h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
											<span className="w-6 h-6 rounded-full bg-brand_secondary text-white text-xs flex items-center justify-center font-bold">
												1
											</span>
											{t("step_puja")}
										</h3>
										<span className="text-xs text-gray-500">{t("pricing_nok")}</span>
									</div>

									<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
										{pujas.map((puja) => {
											const selected = puja.id === selectedPuja.id;
											return (
												<button
													key={puja.id}
													type="button"
													onClick={() => {
														setPujaId(puja.id);
														if (!puja.allowsHomeVisit) {
															setLocationType("temple");
														}
													}}
													className={`p-3.5 rounded-xl border text-left transition-all relative ${
														selected
															? "border-brand_secondary bg-red-50/40 ring-2 ring-brand_secondary/20"
															: "border-gray-200 hover:border-amber-300 bg-white"
													}`}
												>
													<div className="flex items-start justify-between gap-2">
														<span className="font-semibold text-sm text-gray-900">{puja.title}</span>
														<span className="text-sm font-bold text-brand_secondary shrink-0">
															{puja.priceNOK} kr
														</span>
													</div>
													<p className="text-xs text-gray-500 mt-1 line-clamp-2">{puja.subtitle}</p>
													<div className="flex flex-wrap items-center gap-2 mt-2.5 text-[11px] text-gray-600">
														<span className="inline-flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded-md">
															<Clock className="w-3 h-3" /> {puja.durationMinutes} {t("minutes")}
														</span>
														{puja.allowsHomeVisit ? (
															<span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md">
																{t("temple_or_home")}
															</span>
														) : (
															<span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md">
																{t("temple_only")}
															</span>
														)}
														{puja.badge && (
															<span className="inline-flex items-center gap-1 bg-brand_primary/30 text-gray-900 px-2 py-0.5 rounded-md font-medium">
																{puja.badge}
															</span>
														)}
													</div>
												</button>
											);
										})}
									</div>

									{/* Samagri Preview */}
									<div className="mt-3 rounded-xl bg-amber-50/70 border border-amber-200/70 p-3.5">
										<div className="flex flex-wrap items-center justify-between gap-2 mb-2">
											<span className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
												<Info className="w-3.5 h-3.5 text-amber-700" />
												{t("samagri_for", { title: selectedPuja.title })}
											</span>
											<label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
												<input
													type="checkbox"
													checked={includeSamagriKit}
													onChange={(e) => setIncludeSamagriKit(e.target.checked)}
													className="rounded border-gray-300 text-brand_secondary focus:ring-brand_secondary"
												/>
												{t("add_samagri_kit", { price: config.samagriKitPriceNOK })}
											</label>
										</div>
										<div className="flex flex-wrap gap-1.5">
											{selectedPuja.samagriItems.map((item) => (
												<span
													key={item}
													className="text-[11px] bg-white border border-amber-200 text-amber-900 px-2 py-0.5 rounded-full"
												>
													{item}
												</span>
											))}
										</div>
									</div>
								</div>
							)}

							{/* Hall / Temple Area Selection */}
							{(category === "hall" || category === "combined") && selectedHall && (
								<div>
									<div className="flex items-center justify-between mb-3">
										<h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
											<span className="w-6 h-6 rounded-full bg-brand_secondary text-white text-xs flex items-center justify-center font-bold">
												{category === "hall" ? "1" : "2"}
											</span>
											{t("step_hall")}
										</h3>
									</div>

									<div className="space-y-2.5">
										{halls.map((hall) => {
											const selected = hall.id === selectedHall.id;
											return (
												<button
													key={hall.id}
													type="button"
													onClick={() => setHallId(hall.id)}
													className={`w-full p-3.5 rounded-xl border text-left transition-all ${
														selected
															? "border-brand_secondary bg-red-50/40 ring-2 ring-brand_secondary/20"
															: "border-gray-200 hover:border-amber-300 bg-white"
													}`}
												>
													<div className="flex items-start justify-between gap-3">
														<div>
															<div className="font-semibold text-sm text-gray-900">{hall.title}</div>
															<p className="text-xs text-gray-500 mt-0.5">{hall.subtitle}</p>
														</div>
														<div className="text-right shrink-0">
															<div className="text-sm font-bold text-brand_secondary">{hall.priceNOK} kr</div>
															<div className="text-[11px] text-gray-500">
																{hall.durationHours} {t("hours")}
															</div>
														</div>
													</div>
													<div className="flex flex-wrap items-center gap-2 mt-2.5">
														<span className="inline-flex items-center gap-1 text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md">
															<Users className="w-3 h-3" /> {hall.capacity}
														</span>
														{hall.includesKeyboxPin && (
															<span className="inline-flex items-center gap-1 text-[11px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md font-medium">
																<KeyRound className="w-3 h-3" /> {t("keybox_pin_badge")}
															</span>
														)}
														{hall.highlights.map((hl) => (
															<span
																key={hl}
																className="text-[11px] bg-gray-50 border border-gray-200 text-gray-600 px-2 py-0.5 rounded-md"
															>
																{hl}
															</span>
														))}
													</div>
												</button>
											);
										})}
									</div>
								</div>
							)}

							{/* Location, Pujari, Date & Dynamic Time Slots */}
							<div className="space-y-4">
								<h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
									<span className="w-6 h-6 rounded-full bg-brand_secondary text-white text-xs flex items-center justify-center font-bold">
										{category === "combined" ? "3" : "2"}
									</span>
									{t("step_schedule")}
								</h3>

								{category !== "hall" && (
									<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
										<div>
											<Label className="text-xs font-semibold text-gray-700 mb-1.5 block">
												{t("ceremony_location")}
											</Label>
											<div className="grid grid-cols-2 gap-2">
												<button
													type="button"
													onClick={() => setLocationType("temple")}
													className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 ${
														effectiveLocation === "temple"
															? "bg-gray-900 text-white border-gray-900"
															: "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
													}`}
												>
													<Building2 className="w-3.5 h-3.5" /> {t("at_temple")}
												</button>
												<button
													type="button"
													disabled={!selectedPuja?.allowsHomeVisit}
													onClick={() => setLocationType("home_visit")}
													className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 ${
														!selectedPuja?.allowsHomeVisit
															? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
															: effectiveLocation === "home_visit"
															? "bg-gray-900 text-white border-gray-900"
															: "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
													}`}
												>
													<Home className="w-3.5 h-3.5" /> {t("home_visit")}
												</button>
											</div>
										</div>

										<div>
											<Label htmlFor="demo-pujari" className="text-xs font-semibold text-gray-700 mb-1.5 block">
												{t("preferred_pujari")}
											</Label>
											<select
												id="demo-pujari"
												value={pujariId}
												onChange={(e) => setPujariId(e.target.value)}
												className="w-full h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand_secondary/30"
											>
												<option value="any">{t("any_pujari")}</option>
												{visiblePujaris.map((p) => (
													<option key={p.id} value={p.id}>
														{p.name} ({p.languages.join(", ")})
													</option>
												))}
											</select>
										</div>
									</div>
								)}

								<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
									<div>
										<Label htmlFor="demo-date" className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center gap-1">
											<Calendar className="w-3.5 h-3.5 text-brand_secondary" /> {t("preferred_date")}
										</Label>
										<Input
											id="demo-date"
											type="date"
											min={getTodayIsoDate()}
											value={date}
											onChange={(e) => setDate(e.target.value)}
											required
											className="h-9 text-sm"
										/>
										{upcomingDates.length > 0 && (
											<div className="mt-2">
												<div className="text-[11px] text-gray-500 mb-1">{t("available_dates_hint")}</div>
												<div className="flex flex-wrap gap-1">
													{upcomingDates.slice(0, 5).map((dStr) => (
														<button
															key={dStr}
															type="button"
															onClick={() => setDate(dStr)}
															className={`text-[11px] px-2 py-0.5 rounded border ${
																date === dStr
																	? "bg-brand_secondary text-white border-brand_secondary"
																	: "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
															}`}
														>
															{dStr}
														</button>
													))}
												</div>
											</div>
										)}
									</div>

									<div>
										<Label className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center gap-1">
											<Clock className="w-3.5 h-3.5 text-brand_secondary" /> {t("time_slot")}
										</Label>
										{slotsLoading ? (
											<div className="text-xs text-gray-500 py-2 flex items-center gap-1.5">
												<Loader2 className="w-3.5 h-3.5 animate-spin" /> {t("loading_slots")}
											</div>
										) : availableSlots.length === 0 ? (
											<div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
												{t("no_slots_date")}
											</div>
										) : (
											<div className="grid grid-cols-2 gap-1.5">
												{availableSlots.map((slot) => (
													<button
														key={slot.id}
														type="button"
														onClick={() => setTimeSlotId(slot.id)}
														className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
															selectedSlot?.id === slot.id
																? "bg-brand_primary/30 border-amber-500 text-gray-900"
																: "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
														}`}
													>
														{slot.label}
													</button>
												))}
											</div>
										)}
									</div>
								</div>

								{/* Member Discount Toggle */}
								<label className="flex items-center justify-between p-3 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer">
									<span className="flex items-center gap-2 text-xs font-medium text-gray-800">
										<UserCheck className="w-4 h-4 text-emerald-600" />
										{t("member_discount_label", { percent: config.memberDiscountPercent })}
									</span>
									<input
										type="checkbox"
										checked={isTempleMember}
										onChange={(e) => setIsTempleMember(e.target.checked)}
										className="rounded border-gray-300 text-brand_secondary focus:ring-brand_secondary"
									/>
								</label>
							</div>
						</div>

						{/* Right Column: Contact, Summary & Stripe CTA */}
						<div className="lg:col-span-5 p-6 sm:p-8 bg-gray-50/70 flex flex-col justify-between space-y-6">
							<div className="space-y-4">
								<h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
									<Mail className="w-4 h-4 text-brand_secondary" />
									{t("contact_heading")}
								</h3>

								<div className="space-y-3">
									<div>
										<Label htmlFor="demo-name" className="text-xs font-semibold text-gray-700">
											{t("full_name")} <span className="text-brand_secondary">*</span>
										</Label>
										<Input
											id="demo-name"
											placeholder={t("full_name_placeholder")}
											value={customerName}
											onChange={(e) => setCustomerName(e.target.value)}
											required
											className="mt-1 bg-white"
										/>
									</div>

									<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
										<div>
											<Label htmlFor="demo-email" className="text-xs font-semibold text-gray-700">
												{t("email")} <span className="text-brand_secondary">*</span>
											</Label>
											<Input
												id="demo-email"
												type="email"
												placeholder={t("email_placeholder")}
												value={customerEmail}
												onChange={(e) => setCustomerEmail(e.target.value)}
												required
												className="mt-1 bg-white"
											/>
										</div>
										<div>
											<Label htmlFor="demo-phone" className="text-xs font-semibold text-gray-700">
												{t("phone")} <span className="text-brand_secondary">*</span>
											</Label>
											<Input
												id="demo-phone"
												type="tel"
												placeholder={t("phone_placeholder")}
												value={customerPhone}
												onChange={(e) => setCustomerPhone(e.target.value)}
												required
												className="mt-1 bg-white"
											/>
										</div>
									</div>

									{category !== "hall" && effectiveLocation === "home_visit" && (
										<div>
											<Label htmlFor="demo-address" className="text-xs font-semibold text-gray-700 flex items-center gap-1">
												<MapPin className="w-3.5 h-3.5 text-brand_secondary" /> {t("home_address")}{" "}
												<span className="text-brand_secondary">*</span>
											</Label>
											<Input
												id="demo-address"
												placeholder={t("home_address_placeholder")}
												value={homeAddress}
												onChange={(e) => setHomeAddress(e.target.value)}
												required
												className="mt-1 bg-white"
											/>
										</div>
									)}

									<div>
										<Label htmlFor="demo-notes" className="text-xs font-semibold text-gray-700">
											{t("notes_label")}
										</Label>
										<Input
											id="demo-notes"
											placeholder={t("notes_placeholder")}
											value={gotraOrNotes}
											onChange={(e) => setGotraOrNotes(e.target.value)}
											className="mt-1 bg-white"
										/>
									</div>
								</div>

								{/* Price Breakdown */}
								<div className="rounded-xl bg-white border border-gray-200 p-4 space-y-2 text-sm">
									<div className="font-bold text-xs uppercase tracking-wider text-gray-500">
										{t("summary_title")}
									</div>
									{pricing.basePriceNOK > 0 && (
										<div className="flex justify-between text-gray-700">
											<span>{pricing.serviceTitle}</span>
											<span className="font-medium">{pricing.basePriceNOK} NOK</span>
										</div>
									)}
									{pricing.hallPriceNOK > 0 && pricing.hallTitle && (
										<div className="flex justify-between text-gray-700">
											<span>{pricing.hallTitle}</span>
											<span className="font-medium">{pricing.hallPriceNOK} NOK</span>
										</div>
									)}
									{pricing.travelFeeNOK > 0 && (
										<div className="flex justify-between text-gray-700">
											<span>{t("travel_fee")}</span>
											<span className="font-medium">{pricing.travelFeeNOK} NOK</span>
										</div>
									)}
									{pricing.samagriKitNOK > 0 && (
										<div className="flex justify-between text-gray-700">
											<span>{t("samagri_kit_line")}</span>
											<span className="font-medium">{pricing.samagriKitNOK} NOK</span>
										</div>
									)}
									{pricing.memberDiscountNOK > 0 && (
										<div className="flex justify-between text-emerald-700 font-medium">
											<span>{t("member_discount_line", { percent: config.memberDiscountPercent })}</span>
											<span>-{pricing.memberDiscountNOK} NOK</span>
										</div>
									)}
									<div className="pt-2 border-t border-gray-200 flex justify-between items-center text-base font-bold text-gray-900">
										<span>{t("total_stripe")}</span>
										<span className="text-brand_secondary">{pricing.totalNOK} NOK</span>
									</div>
								</div>

								<div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-3">
									<KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
									<p className="text-xs text-amber-950 leading-relaxed">
										<strong>{t("keybox_title")}</strong> {config.keyboxNotice || t("keybox_desc")}
									</p>
								</div>
							</div>

							<div className="space-y-3">
								{errorMsg && (
									<div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
										<AlertCircle className="w-4 h-4 shrink-0" />
										<span>{errorMsg}</span>
									</div>
								)}

								<Button
									type="submit"
									disabled={submitting || !selectedSlot}
									className="w-full h-12 rounded-xl bg-brand_secondary hover:bg-brand_secondary/90 text-white font-bold text-sm sm:text-base shadow-lg shadow-red-900/15 flex items-center justify-center gap-2"
								>
									{submitting ? (
										<>
											<Loader2 className="w-4 h-4 animate-spin" />
											{t("redirecting")}
										</>
									) : (
										<>
											<CreditCard className="w-4 h-4" />
											{t("pay_button", { amount: pricing.totalNOK })}
										</>
									)}
								</Button>

								<div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-gray-500">
									<span className="inline-flex items-center gap-1">
										<Lock className="w-3 h-3" /> {t("stripe_footer")}
									</span>
									<Link href="/cancellation-policy" className="text-brand_secondary font-semibold hover:underline">
										{t("cancellation_policy_link")}
									</Link>
									{config.isDemoMode && (
										<span className="inline-flex items-center gap-1">
											<CheckCircle2 className="w-3 h-3 text-emerald-600" /> {t("badge_demo")}
										</span>
									)}
								</div>
							</div>
						</div>
					</form>
				)}
			</div>
		</section>
	);
}
