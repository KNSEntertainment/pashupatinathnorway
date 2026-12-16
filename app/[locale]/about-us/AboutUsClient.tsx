"use client";

import { Globe, Heart, Landmark, MessageCirclePlusIcon, Target, Users } from "lucide-react";
import Image from "next/image";
import { useTranslations, useLocale } from "next-intl";
import SectionHeader from "@/components/SectionHeader";
import { formatNorwegianAmount } from "@/lib/norwegianCurrency";
import { useState, useEffect, useRef } from "react";

interface AboutUsData {
	title: string;
	subtitle: string;
	about_description_1: string;
	about_description_2: string;
	more_about_us: string;
	image: string;
	stats: {
		active_members: string;
		months_active: string;
		active_members_label: string;
		months_active_label: string;
	};
}

interface MissionVisionData {
	mission: {
		title: string;
		description: string;
	};
	vision: {
		title: string;
		description: string;
	};
}

interface ValueItem {
	title: string;
	description: string;
	icon: string;
	order: number;
}

interface ValuesData {
	title: string;
	values: ValueItem[];
}

export default function AboutUsClient() {
	const t = useTranslations("about-us");
	const ta = useTranslations("about");
	const locale = useLocale();
	const [activeIndex, setActiveIndex] = useState(0);
	const scrollContainerRef = useRef<HTMLDivElement>(null);
	const [aboutUsData, setAboutUsData] = useState<AboutUsData | null>(null);
	const [missionVisionData, setMissionVisionData] = useState<MissionVisionData | null>(null);
	const [valuesData, setValuesData] = useState<ValuesData | null>(null);
	const [memberCount, setMemberCount] = useState<number>(0);
	const [donationTotal, setDonationTotal] = useState<number>(0);
	const [establishmentDate, setEstablishmentDate] = useState<Date | null>(null);

	// Calculate months active from establishment date to current date
	const calculateMonthsActive = () => {
		if (!establishmentDate) return 1; // Default to 1 if no date is set
		const currentDate = new Date();
		const monthsDiff = (currentDate.getFullYear() - establishmentDate.getFullYear()) * 12 + (currentDate.getMonth() - establishmentDate.getMonth());
		return Math.max(1, monthsDiff + 1); // At least 1 month
	};

	// Fetch data from APIs
	useEffect(() => {
		const fetchData = async () => {
			try {
				const [aboutUsResponse, missionVisionResponse, valuesResponse, membersResponse, donationsResponse, settingsResponse] = await Promise.all([
					fetch(`/api/about-us?locale=${locale}`),
					fetch(`/api/mission-vision?locale=${locale}`),
					fetch(`/api/values?locale=${locale}`),
					fetch(`/api/members/count`, { cache: "no-store" }),
					fetch(`/api/donations/total`, { cache: "no-store" }),
					fetch(`/api/settings`),
				]);

				if (aboutUsResponse.ok) {
					const data = await aboutUsResponse.json();
					setAboutUsData(data);
				}

				if (missionVisionResponse.ok) {
					const data = await missionVisionResponse.json();
					setMissionVisionData(data);
				}

				if (valuesResponse.ok) {
					const data = await valuesResponse.json();
					setValuesData(data);
				}

				if (membersResponse.ok) {
					const data = await membersResponse.json();
					setMemberCount(data.count || 0);
				}

				if (donationsResponse.ok) {
					const data = await donationsResponse.json();
					setDonationTotal(Number(data.totalAmount) || 0);
				}

				if (settingsResponse.ok) {
					const settings = await settingsResponse.json();
					// Get the first setting with dateOfEstablishment
					const settingWithDate = settings.find((setting: { dateOfEstablishment?: string }) => setting.dateOfEstablishment);
					if (settingWithDate && settingWithDate.dateOfEstablishment) {
						setEstablishmentDate(new Date(settingWithDate.dateOfEstablishment));
					}
				}
			} catch (error) {
				console.error("Failed to fetch data:", error);
			}
		};

		fetchData();
	}, [locale]);

	// Get icon component by name
	const getIconComponent = (iconName: string) => {
		switch (iconName) {
			case "Landmark":
				return Landmark;
			case "Users":
				return Users;
			case "Globe":
				return Globe;
			default:
				return Landmark;
		}
	};

	const values = valuesData?.values?.map((value) => ({
		icon: getIconComponent(value.icon),
		title: value.title,
		description: value.description,
	})) || [
		{ icon: Landmark, title: ta("value_cultural_preservation_title"), description: ta("value_cultural_preservation_desc") },
		{ icon: Users, title: ta("value_community_brotherhood_title"), description: ta("value_community_brotherhood_desc") },
		{ icon: Globe, title: ta("value_social_integration_title"), description: ta("value_social_integration_desc") },
	];

	useEffect(() => {
		const handleScroll = () => {
			if (scrollContainerRef.current) {
				const container = scrollContainerRef.current;
				const scrollLeft = container.scrollLeft;
				const flexContainer = container.children[0] as HTMLElement;

				if (!flexContainer) return;

				const cards = Array.from(flexContainer.children) as HTMLElement[];

				// Find which card is most visible in the viewport
				let maxVisibleArea = 0;
				let activeCardIndex = 0;

				cards.forEach((card, index) => {
					const cardLeft = card.offsetLeft;
					const cardRight = cardLeft + card.offsetWidth;
					const containerLeft = scrollLeft;
					const containerRight = scrollLeft + container.offsetWidth;

					// Calculate visible area of this card
					const visibleLeft = Math.max(cardLeft, containerLeft);
					const visibleRight = Math.min(cardRight, containerRight);
					const visibleArea = Math.max(0, visibleRight - visibleLeft);

					if (visibleArea > maxVisibleArea) {
						maxVisibleArea = visibleArea;
						activeCardIndex = index;
					}
				});

				setActiveIndex(activeCardIndex);
			}
		};

		const container = scrollContainerRef.current;
		if (container) {
			container.addEventListener("scroll", handleScroll);
			// Initial call to set the correct active index
			handleScroll();
			return () => container.removeEventListener("scroll", handleScroll);
		}
	}, [values.length]);

	return (
		<main className="container mx-auto max-w-6xl pt-12 px-4">
			<SectionHeader heading={aboutUsData?.title || t("title")} subtitle={aboutUsData?.subtitle || t("subtitle")} />

			<div className="relative">
				<div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
					{/* Image Column — spans 4 cols, sits left */}
					<div className="lg:col-span-4 relative">
						{/* Clean photo frame */}
						<div className="relative rounded-2xl overflow-hidden aspect-[4/5] bg-gray-100 shadow-lg">
							<Image src={aboutUsData?.image || "/pashupatinath.png"} alt="Event Experience" width={600} height={750} className="w-full h-full object-cover" />
							{/* Subtle bottom vignette */}
							<div className="absolute inset-0 bg-gradient-to-t from-brand_primary/80 via-transparent to-transparent" />
						</div>

						{/* Stat cards — mobile only, placed cleanly below the image */}
						<div className="md:hidden grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
							<div className="bg-stone-50/70 border border-stone-200 rounded-xl shadow-sm px-4 py-3 flex items-center gap-3">
								<div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
									<Users className="w-4 h-4 text-amber-900" />
								</div>
								<div>
									<p className="text-lg font-bold text-stone-900 leading-none tabular-nums">{memberCount}+</p>
									<p className="text-sm text-stone-600 mt-1">{aboutUsData?.stats?.active_members_label || t("stat_members") || "Members"}</p>
								</div>
							</div>
							<div className="bg-stone-50/70 border border-stone-200 rounded-xl shadow-sm px-4 py-3 flex items-center gap-3">
								<div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
									<svg className="w-4 h-4 text-amber-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
									</svg>
								</div>
								<div>
									<p className="text-lg font-bold text-stone-900 leading-none tabular-nums">{calculateMonthsActive()}+</p>
									<p className="text-sm text-stone-600 mt-1">{aboutUsData?.stats?.months_active_label || t("months_active") || "Months Active"}</p>
								</div>
							</div>
							<div className="bg-stone-50/70 border border-stone-200 rounded-xl shadow-sm px-4 py-3 flex items-center gap-3">
								<div className="w-8 h-8 rounded-full bg-red-50 border border-red-200/80 flex items-center justify-center shrink-0">
									<Heart className="w-4 h-4 text-brand_secondary" />
								</div>
								<div>
									<p className="text-lg font-bold text-brand_secondary leading-none tabular-nums">
										{formatNorwegianAmount(donationTotal, { locale: locale === "en" ? "en" : "nb", showCents: false })}
									</p>
									<p className="text-sm text-stone-600 mt-1">{t("total_donations")}</p>
								</div>
							</div>
						</div>

						{/* Community badge — top left */}
						<div className="absolute -top-4 -left-4 bg-white rounded-2xl shadow-lg px-4 py-3 hidden md:flex items-center gap-3">
							<div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand to-blue-600 flex items-center justify-center shrink-0">
								<svg className="w-5 h-5 text-brand_secondary" fill="currentColor" viewBox="0 0 20 20">
									<path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
								</svg>
							</div>
							<div>
								<p className="text-xs font-semibold text-gray-900 leading-none">Community</p>
								<p className="text-xs text-gray-500 mt-0.5">Driven</p>
							</div>
						</div>
					</div>

					{/* Text Column — spans 8 cols, sits right */}
					<div className="lg:col-span-8 lg:pt-4 space-y-8">
						{/* Large decorative quote mark */}
						<svg className="w-16 h-16 text-brand_secondary/40" fill="currentColor" viewBox="0 0 32 32">
							<path d="M10 8c-3.3 0-6 2.7-6 6v10h10V14H8c0-1.1.9-2 2-2V8zm14 0c-3.3 0-6 2.7-6 6v10h10V14h-6c0-1.1.9-2 2-2V8z" />
						</svg>

						{/* Paragraph blocks — left-ruled, stacked cleanly */}
						<div className="space-y-5">
							<div className="pl-5 border-l-[3px] border-brand_secondary/20 hover:border-brand_secondary transition-colors duration-300">
								<p className="text-gray-800 leading-relaxed text-base md:text-lg">{aboutUsData?.about_description_1 || t("about_description_1")}</p>
							</div>

							<div className="pl-5 border-l-[3px] border-blue-400/20 hover:border-blue-500 transition-colors duration-300">
								<p className="text-gray-800 leading-relaxed text-base md:text-lg">{aboutUsData?.about_description_2 || t("about_description_2")}</p>
							</div>

							<div className="pl-5 border-l-[3px] border-indigo-400/20 hover:border-indigo-500 transition-colors duration-300">
								<p className="text-gray-800 leading-relaxed text-base md:text-lg">{t("about_description_3")}</p>
							</div>
						</div>

						{/* Thin divider */}
						<div className="h-px bg-gray-200" />

						{/* Stats boxes — desktop only, placed at natural bottom of text */}
						<div className="hidden md:grid grid-cols-3 gap-4">
							<div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 shadow-sm">
								<p className="text-xl lg:text-2xl font-bold text-stone-900 tabular-nums whitespace-nowrap">{memberCount}+</p>
								<p className="text-sm text-stone-600 mt-1">{t("stat_members") || "Members"}</p>
							</div>
							<div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 shadow-sm">
								<p className="text-xl lg:text-2xl font-bold text-stone-900 tabular-nums whitespace-nowrap">{calculateMonthsActive()}+</p>
								<p className="text-sm text-stone-600 mt-1">{t("months_active") || "Months Active"}</p>
							</div>
							<div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 shadow-sm">
								<p className="text-xl lg:text-2xl font-bold text-brand_secondary tabular-nums whitespace-nowrap">
									{formatNorwegianAmount(donationTotal, { locale: locale === "en" ? "en" : "nb", showCents: false })}
								</p>
								<p className="text-sm text-stone-600 mt-1">{t("total_donations")}</p>
							</div>
						</div>
					</div>
				</div>
			</div>

			<section className="my-12 md:my-20">
				<div className="grid md:grid-cols-2 gap-8 lg:gap-12">
					{/* Mission Card */}
					<div className="group relative bg-yellow-100 rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-500 overflow-hidden border border-gray-100">
						<div className="absolute inset-0 bg-gradient-to-br from-brand_primary/5 to-brand_secondary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
						<div className="relative p-8 lg:p-10">
							<div className="flex items-center mb-6">
								<div className="w-16 h-16 bg-gradient-to-br from-brand_primary to-brand_secondary rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
									<MessageCirclePlusIcon className="w-8 h-8 text-white" />
								</div>
								<div className="ml-4">
									<span className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Mission</span>
								</div>
							</div>
							<h3 className="text-2xl lg:text-3xl font-bold text-gray-900 mb-6 leading-tight">{missionVisionData?.mission?.title || t("mission_title")}</h3>
							<p className="text-gray-600 leading-relaxed text-lg">{missionVisionData?.mission?.description || t("mission_description")}</p>
						</div>
					</div>

					{/* Vision Card */}
					<div className="group relative bg-brand_secondary rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-500 overflow-hidden">
						<div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
						<div className="relative p-8 lg:p-10 text-white">
							<div className="flex items-center mb-6">
								<div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
									<Target className="w-8 h-8 text-white" />
								</div>
								<div className="ml-4">
									<span className="text-sm font-semibold text-white/90 uppercase tracking-wide">Vision</span>
								</div>
							</div>
							<h3 className="text-2xl lg:text-3xl font-bold text-white mb-6 leading-tight">{missionVisionData?.vision?.title || t("vision_title")}</h3>
							<p className="text-white/90 leading-relaxed text-lg">{missionVisionData?.vision?.description || t("vision_description")}</p>
						</div>
					</div>
				</div>
			</section>
			<div className="mb-16">
				<header className="text-center mb-6 md:mb-8">
					<SectionHeader heading={valuesData?.title || t("values_title")} />
				</header>

				<div ref={scrollContainerRef} className="overflow-x-auto pb-4 no-scrollbar -mx-4 px-4 md:overflow-visible md:mx-0 md:px-0">
					<div className="flex gap-6 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6" style={{ minWidth: "fit-content" }}>
						{values.map((value, index) => (
							<div key={index} className="bg-light rounded-xl p-6 hover:bg-white hover:shadow-lg transition-all duration-300 w-[85vw] sm:w-[45vw] md:w-full flex-shrink-0">
								<div className="w-12 h-12 mb-4 bg-brand_primary rounded-lg flex items-center justify-center">
									<value.icon className="w-6 h-6 text-white" />
								</div>
								<h4 className="text-lg font-semibold text-gray-900 mb-2">{value.title}</h4>
								<p className="text-gray-600 text-sm">{value.description}</p>
							</div>
						))}
					</div>
				</div>

				{/* Dot indicators for mobile users */}
				<div className="flex justify-center md:hidden mt-4 gap-2">
					{values.map((_, index) => (
						<div key={index} className={`w-2 h-2 rounded-full transition-colors duration-300 ${index === activeIndex ? "bg-brand_primary" : "bg-gray-300"}`} />
					))}
				</div>
			</div>
		</main>
	);
}
