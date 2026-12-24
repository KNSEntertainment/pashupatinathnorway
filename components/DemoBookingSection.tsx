"use client";

import { useMemo, useState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import CancelBookingPanel from "@/components/CancelBookingPanel";
import { ArrowLeft, ArrowRight, Calendar, Check, Clock, CreditCard, Flame, Home, KeyRound, Lock, MapPin, Users, Building2, AlertCircle, Loader2, XCircle } from "lucide-react";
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

export type BookingTabMode = ActiveTabMode;

interface DemoBookingSectionProps {
	headingAs?: "h1" | "h2";
	returnPath?: "" | "/booking" | "/booking/pujari" | "/booking/hall" | "/booking/combined";
	initialMode?: ActiveTabMode;
}

export default function DemoBookingSection({
	headingAs = "h2",
	returnPath = "",
	initialMode = "pujari",
}: DemoBookingSectionProps = {}) {
	const HeadingTag = headingAs;
	const locale = useLocale();
	const t = useTranslations("booking");

	const initialCategory: BookingCategory = initialMode === "cancel" ? "pujari" : initialMode;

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

	const [category, setCategory] = useState<BookingCategory>(initialCategory);
	const [activeMode, setActiveMode] = useState<ActiveTabMode>(initialMode);
	const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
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
		setActiveMode(initialMode);
		setErrorMsg("");
		if (initialMode !== "cancel") {
			setCategory(initialMode);
			setCurrentStep(1);
		}
	}, [initialMode]);

	useEffect(() => {
		if (typeof window !== "undefined") {
			const params = new URLSearchParams(window.location.search);
			if (params.get("demo_booking_canceled") === "true") {
				setCanceledNotice(true);
			}
			const typeParam = params.get("type");
			if (typeParam === "pujari" || typeParam === "hall" || typeParam === "combined" || typeParam === "cancel") {
				setActiveMode(typeParam);
				if (typeParam !== "cancel") {
					setCategory(typeParam);
					setCurrentStep(1);
				}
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
					const serviceParam =
						typeof window !== "undefined"
							? new URLSearchParams(window.location.search).get("service")?.trim()
							: null;
					const matchedPuja = serviceParam
						? loadedPujas.find((p) => p.slug === serviceParam || p.id === serviceParam)
						: null;
					if (matchedPuja) {
						setPujaId(matchedPuja.id);
					} else {
						setPujaId((prev) => (loadedPujas.some((p) => p.id === prev) ? prev : loadedPujas[0].id));
					}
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

	const selectedPuja = useMemo(() => pujas.find((p) => p.id === pujaId) || pujas[0], [pujas, pujaId]);

	const selectedHall = useMemo(() => halls.find((h) => h.id === hallId) || halls[0], [halls, hallId]);

	const effectiveLocation: LocationType = category === "hall" || !selectedPuja?.allowsHomeVisit ? "temple" : locationType;

	const visiblePujaris = useMemo(() => (effectiveLocation === "home_visit" ? pujaris.filter((p) => p.supportsHomeVisit) : pujaris), [pujaris, effectiveLocation]);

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
		const travelFeeNOK = includePuja && effectiveLocation === "home_visit" && selectedPuja?.slug !== "griha-pravesh" ? config.homeVisitTravelFeeNOK : 0;
		const samagriKitNOK = includePuja && includeSamagriKit ? config.samagriKitPriceNOK : 0;

		const subtotal = basePriceNOK + hallPriceNOK + travelFeeNOK + samagriKitNOK;
		const memberDiscountNOK = isTempleMember ? Math.round((subtotal * config.memberDiscountPercent) / 100) : 0;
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
	}, [category, selectedPuja, selectedHall, effectiveLocation, includeSamagriKit, isTempleMember, config]);

	const selectedSlot = useMemo(() => availableSlots.find((s) => s.id === timeSlotId) || availableSlots[0], [availableSlots, timeSlotId]);

	const selectedPujariName = useMemo(() => {
		if (pujariId === "any") return t("any_pujari");
		return visiblePujaris.find((p) => p.id === pujariId)?.name || t("any_pujari");
	}, [pujariId, visiblePujaris, t]);

	const goToStep = (targetStep: 1 | 2 | 3) => {
		setErrorMsg("");
		if (targetStep === 3 && !selectedSlot) {
			setErrorMsg(t("error_no_slot"));
			setCurrentStep(2);
			return;
		}
		setCurrentStep(targetStep);
	};

	const handleNextStep = () => {
		if (currentStep === 1) {
			goToStep(2);
		} else if (currentStep === 2) {
			goToStep(3);
		}
	};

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
					returnPath: returnPath ? (activeMode === "cancel" ? "/booking" : `/booking/${activeMode}`) : "",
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
		<section id="demo-booking" className="w-full py-14 sm:py-20 bg-stone-50/70 border-b border-stone-200">
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Section Heading */}
				<div className="text-center max-w-3xl mx-auto mb-10">
					{config.isDemoMode && <p className="text-sm font-semibold uppercase tracking-widest text-brand_secondary mb-2.5">{config.badgeText || t("badge_demo")}</p>}
					<HeadingTag className="text-3xl sm:text-4xl font-bold text-stone-900 tracking-tight mb-3">{config.sectionTitle || t("title")}</HeadingTag>
					<div className="w-12 h-0.5 bg-amber-500/80 mx-auto mb-3.5" aria-hidden="true" />
					<p className="text-base sm:text-lg text-stone-600 leading-relaxed">{config.sectionSubtitle || t("subtitle")}</p>
				</div>

				{canceledNotice && (
					<div className="max-w-4xl mx-auto mb-6 rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3.5 flex items-center justify-between gap-3 text-base text-stone-800">
						<div className="flex items-center gap-2.5">
							<AlertCircle className="w-5 h-5 shrink-0 text-amber-700" />
							<span>{t("canceled_notice")}</span>
						</div>
						<button type="button" onClick={() => setCanceledNotice(false)} className="text-sm font-medium text-stone-700 underline underline-offset-2 hover:text-stone-900 shrink-0">
							{t("dismiss")}
						</button>
					</div>
				)}

				{/* Category Mode Switcher + Cancel Booking Tab */}
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 p-1.5 rounded-xl border border-stone-200 bg-stone-200/60 mb-8">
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
									setErrorMsg("");
									if (tab.id !== "cancel") {
										setCategory(tab.id);
										setCurrentStep(1);
									}
								}}
								className={`flex items-center gap-3 px-4 py-3.5 rounded-lg text-left transition-colors ${active ? "bg-white text-stone-900 shadow-sm border border-stone-300/80 border-b-2 border-b-brand_secondary" : "bg-transparent text-stone-600 border border-transparent hover:text-stone-900 hover:bg-white/70"}`}
							>
								<Icon className={`w-5 h-5 shrink-0 ${active ? "text-brand_secondary" : "text-stone-500"}`} />
								<div className="min-w-0">
									<div className="font-semibold text-base leading-snug truncate">{tab.label}</div>
									<div className="text-sm text-stone-500 mt-0.5 truncate">{tab.sub}</div>
								</div>
							</button>
						);
					})}
				</div>

				{activeMode === "cancel" ? (
					<CancelBookingPanel />
				) : catalogLoading ? (
					<div className="bg-white rounded-xl border border-stone-200 p-12 text-center text-stone-500 flex flex-col items-center">
						<UniversalLoader text={t("loading_catalog")} />
					</div>
				) : (
					<form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-stone-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
						{/* Left Column: Guided 3-Step Flow */}
						<div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-stone-200">
							<div>
								{/* Step Navigation Bar */}
								<nav aria-label="Booking steps" className="grid grid-cols-3 border-b border-stone-200 mb-8 gap-2">
									{[
										{ num: 1 as const, label: t("nav_service") },
										{ num: 2 as const, label: t("nav_schedule") },
										{ num: 3 as const, label: t("nav_details") },
									].map((step) => {
										const isCurrent = currentStep === step.num;
										const isCompleted = currentStep > step.num;
										return (
											<button key={step.num} type="button" onClick={() => goToStep(step.num)} className={`pb-3.5 text-left border-b-2 transition-colors flex items-center gap-2 ${isCurrent ? "border-brand_secondary text-stone-900" : isCompleted ? "border-transparent text-stone-800 hover:text-stone-900" : "border-transparent text-stone-400 hover:text-stone-700"}`}>
												<span className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums ${isCurrent ? "bg-brand_secondary text-white" : isCompleted ? "bg-amber-50 border border-amber-300 text-amber-800" : "bg-stone-100 text-stone-500"}`}>{isCompleted ? <Check className="w-3.5 h-3.5" /> : step.num}</span>
												<span className="text-sm sm:text-base font-semibold truncate">{step.label}</span>
											</button>
										);
									})}
								</nav>

								{/* STEP 1: SERVICE & HALL SELECTION */}
								{currentStep === 1 && (
									<div className="space-y-8">
										{category !== "hall" && selectedPuja && (
											<div>
												<div className="flex items-center justify-between mb-4">
													<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{t("step_puja")}</h3>
													{/* <span className="text-sm text-gray-500">{t("pricing_nok")}</span> */}
												</div>

												<div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
																className={`p-4 sm:p-5 rounded-lg border text-left transition-colors ${selected ? "border-brand_secondary/80 bg-amber-50/35 ring-1 ring-brand_secondary/40" : "border-stone-200 hover:border-stone-400 bg-white"}`}
															>
																<div className="flex items-start justify-between gap-3">
																	<span className="font-semibold text-base text-stone-900 leading-snug">{puja.title}</span>
																	<span className={`text-base font-semibold tabular-nums shrink-0 ${selected ? "text-brand_secondary" : "text-stone-900"}`}>{puja.priceNOK} kr</span>
																</div>
																<p className="text-sm text-stone-600 mt-1.5 line-clamp-2 leading-relaxed">{puja.subtitle}</p>
																<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-3.5 text-sm text-stone-500">
																	<span className="inline-flex items-center gap-1.5 tabular-nums">
																		<Clock className="w-3.5 h-3.5 text-stone-400" /> {puja.durationMinutes} {t("minutes")}
																	</span>
																	<span className="text-stone-300" aria-hidden="true">
																		·
																	</span>
																	<span>{puja.allowsHomeVisit ? t("temple_or_home") : t("temple_only")}</span>
																	{puja.badge && (
																		<>
																			<span className="text-stone-300" aria-hidden="true">
																				·
																			</span>
																			<span className="bg-amber-50 border border-amber-200/80 text-amber-900 px-2 py-0.5 rounded text-xs font-medium">{puja.badge}</span>
																		</>
																	)}
																</div>
															</button>
														);
													})}
												</div>

												{/* Samagri Preview */}
												<div className="mt-4 rounded-lg bg-stone-50 border border-stone-200 p-4 sm:p-5">
													<div className="flex flex-wrap items-center justify-between gap-3 mb-3">
														<span className="text-sm font-semibold text-stone-900">{t("samagri_for", { title: selectedPuja.title })}</span>
														<label className="inline-flex items-center gap-2 text-sm font-medium text-stone-800 cursor-pointer">
															<input type="checkbox" checked={includeSamagriKit} onChange={(e) => setIncludeSamagriKit(e.target.checked)} className="w-4 h-4 rounded border-stone-300 accent-brand_secondary focus:ring-brand_secondary" />
															{t("add_samagri_kit", { price: config.samagriKitPriceNOK })}
														</label>
													</div>
													<div className="flex flex-wrap gap-2">
														{selectedPuja.samagriItems.map((item) => (
															<span key={item} className="text-sm bg-white border border-stone-200 text-stone-700 px-3 py-1 rounded-md">
																{item}
															</span>
														))}
													</div>
												</div>
											</div>
										)}

										{(category === "hall" || category === "combined") && selectedHall && (
											<div>
												<div className="flex items-center justify-between mb-4">
													<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{t("step_hall")}</h3>
												</div>

												<div className="space-y-3">
													{halls.map((hall) => {
														const selected = hall.id === selectedHall.id;
														return (
															<button key={hall.id} type="button" onClick={() => setHallId(hall.id)} className={`w-full p-4 sm:p-5 rounded-lg border text-left transition-colors ${selected ? "border-brand_secondary/80 bg-amber-50/35 ring-1 ring-brand_secondary/40" : "border-stone-200 hover:border-stone-400 bg-white"}`}>
																<div className="flex items-start justify-between gap-3">
																	<div>
																		<div className="font-semibold text-base text-stone-900">{hall.title}</div>
																		<p className="text-sm text-stone-600 mt-1 leading-relaxed">{hall.subtitle}</p>
																	</div>
																	<div className="text-right shrink-0">
																		<div className={`text-base font-semibold tabular-nums ${selected ? "text-brand_secondary" : "text-stone-900"}`}>{hall.priceNOK} kr</div>
																		<div className="text-sm text-stone-500 tabular-nums">
																			{hall.durationHours} {t("hours")}
																		</div>
																	</div>
																</div>
																<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3.5 text-sm text-stone-500">
																	<span className="inline-flex items-center gap-1.5">
																		<Users className="w-3.5 h-3.5 text-stone-400" /> {hall.capacity}
																	</span>
																	{hall.includesKeyboxPin && (
																		<>
																			<span className="text-stone-300" aria-hidden="true">
																				·
																			</span>
																			<span className="inline-flex items-center gap-1.5 text-amber-900 font-medium">
																				<KeyRound className="w-3.5 h-3.5 text-amber-700" /> {t("keybox_pin_badge")}
																			</span>
																		</>
																	)}
																	{hall.highlights.map((hl) => (
																		<span key={hl} className="text-sm bg-stone-50 border border-stone-200 text-stone-700 px-2.5 py-0.5 rounded-md">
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
									</div>
								)}

								{/* STEP 2: SCHEDULE & PREFERENCES */}
								{currentStep === 2 && (
									<div className="space-y-6">
										<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{t("step_schedule")}</h3>

										{category !== "hall" && (
											<div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
												<div>
													<Label className="text-sm font-medium text-stone-800 mb-2 block">{t("ceremony_location")}</Label>
													<div className="grid grid-cols-2 gap-2.5">
														<button type="button" onClick={() => setLocationType("temple")} className={`h-11 px-3 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${effectiveLocation === "temple" ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-700 border-stone-200 hover:border-stone-400"}`}>
															<Building2 className="w-4 h-4" /> {t("at_temple")}
														</button>
														<button type="button" disabled={!selectedPuja?.allowsHomeVisit} onClick={() => setLocationType("home_visit")} className={`h-11 px-3 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${!selectedPuja?.allowsHomeVisit ? "bg-stone-50 text-stone-400 border-stone-200 cursor-not-allowed" : effectiveLocation === "home_visit" ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-700 border-stone-200 hover:border-stone-400"}`}>
															<Home className="w-4 h-4" /> {t("home_visit")}
														</button>
													</div>
												</div>

												<div>
													<Label htmlFor="demo-pujari" className="text-sm font-medium text-stone-800 mb-2 block">
														{t("preferred_pujari")}
													</Label>
													<select id="demo-pujari" value={pujariId} onChange={(e) => setPujariId(e.target.value)} className="w-full h-11 rounded-lg border border-stone-200 bg-white px-3 text-base text-stone-800 focus:outline-none focus:ring-1 focus:ring-brand_secondary/50 focus:border-brand_secondary">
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

										<div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
											<div>
												<Label htmlFor="demo-date" className="text-sm font-medium text-stone-800 mb-2 flex items-center gap-1.5">
													<Calendar className="w-4 h-4 text-brand_secondary" /> {t("preferred_date")}
												</Label>
												<Input id="demo-date" type="date" min={getTodayIsoDate()} value={date} onChange={(e) => setDate(e.target.value)} required className="h-11 text-base border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
												{upcomingDates.length > 0 && (
													<div className="mt-3">
														<div className="text-sm text-stone-500 mb-2">{t("available_dates_hint")}</div>
														<div className="flex flex-wrap gap-2">
															{upcomingDates.slice(0, 5).map((dStr) => (
																<button key={dStr} type="button" onClick={() => setDate(dStr)} className={`text-sm px-3 py-1.5 rounded-md border tabular-nums transition-colors ${date === dStr ? "bg-brand_secondary text-white border-brand_secondary font-medium" : "bg-white text-stone-700 border-stone-200 hover:border-amber-400"}`}>
																	{dStr}
																</button>
															))}
														</div>
													</div>
												)}
											</div>

											<div>
												<Label className="text-sm font-medium text-stone-800 mb-2 flex items-center gap-1.5">
													<Clock className="w-4 h-4 text-brand_secondary" /> {t("time_slot")}
												</Label>
												{slotsLoading ? (
													<div className="text-sm text-stone-500 py-3 flex items-center gap-2">
														<Loader2 className="w-4 h-4 animate-spin text-brand_secondary" /> {t("loading_slots")}
													</div>
												) : availableSlots.length === 0 ? (
													<div className="text-sm text-stone-700 bg-amber-50/50 border border-amber-200 rounded-lg p-3.5 leading-relaxed">{t("no_slots_date")}</div>
												) : (
													<div className="grid grid-cols-2 gap-2">
														{availableSlots.map((slot) => (
															<button
																key={slot.id}
																type="button"
																onClick={() => {
																	setTimeSlotId(slot.id);
																	setErrorMsg("");
																}}
																className={`px-3 py-2.5 rounded-lg border text-sm tabular-nums transition-colors ${selectedSlot?.id === slot.id ? "border-brand_secondary bg-amber-50/45 text-stone-900 ring-1 ring-brand_secondary/50 font-semibold" : "bg-white border-stone-200 text-stone-700 font-medium hover:border-stone-400"}`}
															>
																{slot.label}
															</button>
														))}
													</div>
												)}
											</div>
										</div>

										{/* Member Discount Toggle */}
										<label className="flex items-center justify-between px-4 py-3.5 rounded-lg border border-stone-200 bg-stone-50/70 hover:bg-stone-100/60 transition-colors cursor-pointer">
											<span className="text-sm font-medium text-stone-800">{t("member_discount_label", { percent: config.memberDiscountPercent })}</span>
											<input type="checkbox" checked={isTempleMember} onChange={(e) => setIsTempleMember(e.target.checked)} className="w-4 h-4 rounded border-stone-300 accent-brand_secondary focus:ring-brand_secondary" />
										</label>
									</div>
								)}

								{/* STEP 3: CONTACT DETAILS */}
								{currentStep === 3 && (
									<div className="space-y-5">
										<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{t("contact_heading")}</h3>

										<div className="space-y-4">
											<div>
												<Label htmlFor="demo-name" className="text-sm font-medium text-stone-800">
													{t("full_name")} <span className="text-brand_secondary">*</span>
												</Label>
												<Input id="demo-name" placeholder={t("full_name_placeholder")} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required className="mt-1.5 h-11 text-base bg-white border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
											</div>

											<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
												<div>
													<Label htmlFor="demo-email" className="text-sm font-medium text-stone-800">
														{t("email")} <span className="text-brand_secondary">*</span>
													</Label>
													<Input id="demo-email" type="email" placeholder={t("email_placeholder")} value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} required className="mt-1.5 h-11 text-base bg-white border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
												</div>
												<div>
													<Label htmlFor="demo-phone" className="text-sm font-medium text-stone-800">
														{t("phone")} <span className="text-brand_secondary">*</span>
													</Label>
													<Input id="demo-phone" type="tel" placeholder={t("phone_placeholder")} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required className="mt-1.5 h-11 text-base bg-white border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
												</div>
											</div>

											{category !== "hall" && effectiveLocation === "home_visit" && (
												<div>
													<Label htmlFor="demo-address" className="text-sm font-medium text-stone-800 flex items-center gap-1.5">
														<MapPin className="w-4 h-4 text-brand_secondary" /> {t("home_address")} <span className="text-brand_secondary">*</span>
													</Label>
													<Input id="demo-address" placeholder={t("home_address_placeholder")} value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} required className="mt-1.5 h-11 text-base bg-white border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
												</div>
											)}

											<div>
												<Label htmlFor="demo-notes" className="text-sm font-medium text-stone-800">
													{t("notes_label")}
												</Label>
												<Input id="demo-notes" placeholder={t("notes_placeholder")} value={gotraOrNotes} onChange={(e) => setGotraOrNotes(e.target.value)} className="mt-1.5 h-11 text-base bg-white border-stone-200 focus-visible:ring-brand_secondary/40 focus-visible:border-brand_secondary" />
											</div>
										</div>
									</div>
								)}
							</div>

							{/* Step Navigation & Checkout Footer */}
							<div className="pt-8 mt-8 border-t border-stone-200 space-y-4">
								{errorMsg && (
									<div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2.5">
										<AlertCircle className="w-4 h-4 shrink-0" />
										<span>{errorMsg}</span>
									</div>
								)}

								<div className="flex items-center justify-between gap-3">
									{currentStep > 1 ? (
										<Button type="button" variant="outline" onClick={() => goToStep((currentStep - 1) as 1 | 2)} className="h-12 px-5 text-base font-medium border-stone-300 text-stone-700 hover:bg-stone-50">
											<ArrowLeft className="w-4 h-4 mr-1.5" />
											{t("btn_back")}
										</Button>
									) : (
										<div />
									)}

									{currentStep < 3 ? (
										<Button type="button" onClick={handleNextStep} className="h-12 px-6 rounded-lg bg-stone-900 hover:bg-brand_secondary text-white font-semibold text-base shadow-sm flex items-center gap-2 transition-colors">
											{t("btn_continue")}
											<ArrowRight className="w-4 h-4" />
										</Button>
									) : (
										<Button type="submit" disabled={submitting || !selectedSlot} className="flex-1 h-12 rounded-lg bg-brand_secondary hover:bg-brand_secondary/90 text-white font-semibold text-base shadow-sm flex items-center justify-center gap-2 transition-colors">
											{submitting ? (
												<>
													<Loader2 className="w-5 h-5 animate-spin" />
													{t("redirecting")}
												</>
											) : (
												<>
													<CreditCard className="w-5 h-5" />
													{t("pay_button", { amount: pricing.totalNOK })}
												</>
											)}
										</Button>
									)}
								</div>

								<div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm text-stone-500">
									<span className="inline-flex items-center gap-1.5">
										<Lock className="w-3.5 h-3.5" /> {t("stripe_footer")}
									</span>
									<Link href="/cancellation-policy" className="text-stone-700 font-medium underline underline-offset-2 hover:text-brand_secondary">
										{t("cancellation_policy_link")}
									</Link>
								</div>
							</div>
						</div>

						{/* Right Column: Persistent Reservation Summary */}
						<div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 bg-stone-100/70 flex flex-col justify-between space-y-6">
							<div className="space-y-5">
								<div className="flex items-center justify-between pb-3 border-b border-stone-200">
									<h3 className="text-base font-semibold text-stone-900">{t("summary_title")}</h3>
									{config.isDemoMode && <span className="text-xs font-medium text-stone-500">{t("badge_demo")}</span>}
								</div>

								{/* Current Selections Overview */}
								<div className="rounded-lg bg-white border border-stone-200 p-4 sm:p-5 space-y-3.5 text-sm">
									<div className="flex items-start justify-between gap-3">
										<div>
											<div className="text-stone-500">{t("nav_service")}</div>
											<div className="font-semibold text-stone-900 mt-0.5 text-base">
												{pricing.serviceTitle}
												{category === "combined" && pricing.hallTitle ? ` + ${pricing.hallTitle}` : ""}
											</div>
										</div>
										{currentStep !== 1 && (
											<button type="button" onClick={() => goToStep(1)} className="text-sm font-medium text-brand_secondary hover:underline underline-offset-2 shrink-0">
												{t("btn_edit")}
											</button>
										)}
									</div>

									<div className="pt-3 border-t border-stone-100 flex items-start justify-between gap-3">
										<div>
											<div className="text-stone-500">{t("nav_schedule")}</div>
											<div className="font-medium text-stone-900 mt-0.5 tabular-nums">
												{date} · {selectedSlot ? selectedSlot.label : t("summary_not_selected")}
											</div>
											{category !== "hall" && (
												<div className="text-stone-600 mt-0.5">
													{effectiveLocation === "home_visit" ? t("home_visit") : t("at_temple")} · {selectedPujariName}
												</div>
											)}
										</div>
										{currentStep !== 2 && (
											<button type="button" onClick={() => goToStep(2)} className="text-sm font-medium text-brand_secondary hover:underline underline-offset-2 shrink-0">
												{t("btn_edit")}
											</button>
										)}
									</div>
								</div>

								{/* Price Breakdown */}
								<div className="rounded-lg bg-white border border-stone-200 p-4 sm:p-5 space-y-3 text-sm sm:text-base">
									{pricing.basePriceNOK > 0 && (
										<div className="flex justify-between text-stone-700">
											<span>{pricing.serviceTitle}</span>
											<span className="font-medium text-stone-900 tabular-nums">{pricing.basePriceNOK} NOK</span>
										</div>
									)}
									{pricing.hallPriceNOK > 0 && pricing.hallTitle && (
										<div className="flex justify-between text-stone-700">
											<span>{pricing.hallTitle}</span>
											<span className="font-medium text-stone-900 tabular-nums">{pricing.hallPriceNOK} NOK</span>
										</div>
									)}
									{pricing.travelFeeNOK > 0 && (
										<div className="flex justify-between text-stone-700">
											<span>{t("travel_fee")}</span>
											<span className="font-medium text-stone-900 tabular-nums">{pricing.travelFeeNOK} NOK</span>
										</div>
									)}
									{pricing.samagriKitNOK > 0 && (
										<div className="flex justify-between text-stone-700">
											<span>{t("samagri_kit_line")}</span>
											<span className="font-medium text-stone-900 tabular-nums">{pricing.samagriKitNOK} NOK</span>
										</div>
									)}
									{pricing.memberDiscountNOK > 0 && (
										<div className="flex justify-between text-emerald-700 font-medium">
											<span>{t("member_discount_line", { percent: config.memberDiscountPercent })}</span>
											<span className="tabular-nums">-{pricing.memberDiscountNOK} NOK</span>
										</div>
									)}
									<div className="pt-3 border-t border-stone-200 flex justify-between items-center text-lg font-bold text-stone-900">
										<span>{t("total_stripe")}</span>
										<span className="text-brand_secondary text-xl tabular-nums">{pricing.totalNOK} NOK</span>
									</div>
								</div>

								{/* <div className="rounded-lg bg-white border border-gray-200 p-4 flex items-start gap-3">
									<KeyRound className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
									<p className="text-sm text-gray-600 leading-relaxed">
										<strong className="text-gray-900">{t("keybox_title")}</strong> {config.keyboxNotice || t("keybox_desc")}
									</p>
								</div> */}
							</div>
						</div>
					</form>
				)}
			</div>
		</section>
	);
}
