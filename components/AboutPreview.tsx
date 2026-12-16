"use client";
import React, { useEffect, useState, useMemo } from "react";
import { Users, RefreshCcw, Sparkles, Heart } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import ViewAllButton from "@/components/ViewAllButton";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { formatNorwegianAmount } from "@/lib/norwegianCurrency";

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

export default function AboutPreview() {
	const locale = useLocale();
	const t = useTranslations("about-us");
	const [aboutData, setAboutData] = useState<AboutUsData | null>(null);
	const [memberCount, setMemberCount] = useState<number>(0);
	const [donationTotal, setDonationTotal] = useState<number>(0);
	const [establishmentDate, setEstablishmentDate] = useState<Date | null>(null);
	const [loading, setLoading] = useState(true);

	// Calculate months active from establishment date to current date - memoized for performance
	const calculateMonthsActive = useMemo(() => {
		if (!establishmentDate) return 1; // Default to 1 if no date is set
		const currentDate = new Date();
		const monthsDiff = (currentDate.getFullYear() - establishmentDate.getFullYear()) * 12 + 
							(currentDate.getMonth() - establishmentDate.getMonth());
		return Math.max(1, monthsDiff + 1); // At least 1 month
	}, [establishmentDate]);

	useEffect(() => {
		const fetchData = async () => {
			try {
				const [aboutUsResponse, membersResponse, donationsResponse, settingsResponse] = await Promise.all([
					fetch(`/api/about-us?locale=${locale}`),
					fetch(`/api/members/count`, { cache: "no-store" }),
					fetch(`/api/donations/total`, { cache: "no-store" }),
					fetch(`/api/settings`)
				]);

				if (aboutUsResponse.ok) {
					const data = await aboutUsResponse.json();
					setAboutData(data);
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
				console.error("Error fetching data:", error);
			} finally {
				setLoading(false);
			}
		};

		fetchData();
	}, [locale]);

	if (loading) {
		return (
			<section className="relative min-h-screen py-12 lg:py-20 bg-gradient-to-br from-slate-50 via-white to-orange-50/30 overflow-hidden">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="flex justify-center py-12">
						<UniversalLoader text="Loading..." />
					</div>
				</div>
			</section>
		);
	}

	if (!aboutData) {
		return (
			<section className="relative min-h-screen py-12 lg:py-20 bg-gradient-to-br from-slate-50 via-white to-orange-50/30 overflow-hidden">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<div className="text-center">
						<p>Unable to load About Us content.</p>
					</div>
				</div>
			</section>
		);
	}

	return (
		<section className="relative min-h-screen py-12 lg:py-20 bg-gradient-to-br from-slate-50 via-white to-orange-50/30 overflow-hidden" aria-labelledby="about-preview-heading">
			{/* Enhanced Background Elements */}
			<div className="absolute inset-0" aria-hidden="true">
				{/* Geometric Pattern */}
				<div className="absolute top-20 left-10 w-72 h-72 bg-gradient-to-br from-orange-200/20 to-transparent rounded-full blur-3xl" />
				<div className="absolute bottom-20 right-10 w-96 h-96 bg-gradient-to-tl from-red-100/20 to-transparent rounded-full blur-3xl" />
				<div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-to-r from-orange-50/10 via-transparent to-red-50/10 rounded-full blur-2xl" />
				
				{/* Subtle Grid Pattern */}
				<div 
					className="absolute inset-0 opacity-20"
					style={{
						backgroundImage: `linear-gradient(orange 1px, transparent 1px), linear-gradient(90deg, orange 1px, transparent 1px)`,
						backgroundSize: '60px 60px'
					}}
				/>
			</div>
			
			<div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Enhanced Section Header */}
				<div
					
					className="text-center mb-12 sm:mb-16 lg:mb-24 px-4"
				>
					{/* Badge */}
					<div
						className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 bg-gradient-to-r from-orange-100 to-red-100 rounded-full mb-4 sm:mb-6"
					>
						<Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-600" />
						<span className="text-xs sm:text-sm font-medium text-orange-800">Our Mission</span>
					</div>
					
					<h1 id="about-preview-heading" className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold bg-gradient-to-r from-gray-900 via-orange-800 to-red-800 bg-clip-text text-transparent mb-4 sm:mb-6 leading-tight px-2">
						{aboutData.title}
					</h1>
					
					<div
						className="max-w-4xl mx-auto px-4"
					>
						<p className="text-lg sm:text-xl md:text-2xl text-gray-600 leading-relaxed font-light">
							{aboutData.subtitle}
						</p>
					</div>
				</div>

				{/* Main Content Layout */}
				<div className="grid lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center mb-16 lg:mb-20">
					{/* Enhanced Text Content */}
					<div 
						className="lg:col-span-8 space-y-6 sm:space-y-8 lg:space-y-10"
					>
						{/* Mission Cards */}
						<div className="space-y-4">
							<div 
						
								className="group relative bg-white/60 backdrop-blur-sm p-6 sm:p-8"
							>
								{/* <div className="absolute inset-0 bg-gradient-to-br from-orange-50/50 to-red-50/50 rounded-2xl sm:rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" /> */}
								<div className="relative z-10">
								
									<p className="text-gray-800 leading-relaxed text-base sm:text-lg font-medium">
										{aboutData.about_description_1}
									</p> <br/>
									<p className="text-gray-800 leading-relaxed text-base sm:text-lg font-medium">
										{aboutData.about_description_2}
									</p>
								</div>
							</div>
							
					
						</div>

						{/* Enhanced Statistics */}
						<div 
							className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5"
							role="list"
							aria-label="Organization statistics"
						>
							<div 
								
								className="group bg-gradient-to-br from-orange-500 to-orange-600 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300"
								role="listitem"
							>
								<div className="flex items-center justify-between mb-3 sm:mb-4">
									<div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
										<Users className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
									</div>
									<div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white/10 flex items-center justify-center">
										<div
											
										>
											<Sparkles className="w-3 h-3 sm:w-4 sm:h-4 text-white/60" />
										</div>
									</div>
								</div>
								<div
									className="space-y-1"
								>
									<p className="text-xl sm:text-2xl xl:text-[26px] font-bold text-white tabular-nums whitespace-nowrap">{memberCount}+</p>
									<p className="text-orange-100 text-xs sm:text-sm font-medium">{aboutData.stats.active_members_label}</p>
								</div>
							</div>
							
							<div 
								
								className="group bg-gradient-to-br from-red-500 to-red-600 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300"
								role="listitem"
							>
								<div className="flex items-center justify-between mb-3 sm:mb-4">
									<div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
										<RefreshCcw className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
									</div>
									<div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white/10 flex items-center justify-center">
										<div
											
										>
											<Sparkles className="w-3 h-3 sm:w-4 sm:h-4 text-white/60" />
										</div>
									</div>
								</div>
								<div
									className="space-y-1"
								>
									<p className="text-xl sm:text-2xl xl:text-[26px] font-bold text-white tabular-nums whitespace-nowrap">{calculateMonthsActive}+</p>
									<p className="text-red-100 text-xs sm:text-sm font-medium">{aboutData.stats.months_active_label}</p>
								</div>
							</div>

							<div 
								className="group bg-gradient-to-br from-amber-500 to-amber-600 p-4 sm:p-6 rounded-xl sm:rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300"
								role="listitem"
							>
								<div className="flex items-center justify-between mb-3 sm:mb-4">
									<div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
										<Heart className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
									</div>
								</div>
								<div className="space-y-1">
									<p className="text-xl sm:text-2xl xl:text-[26px] font-bold text-white tabular-nums whitespace-nowrap">
										{formatNorwegianAmount(donationTotal, { locale: locale === "en" ? "en" : "nb", showCents: false })}
									</p>
									<p className="text-amber-100 text-xs sm:text-sm font-medium">{t("total_donations")}</p>
								</div>
							</div>
						</div>
					</div>

					{/* Enhanced Image Section */}
					<div
						className="lg:col-span-4 relative order-first lg:order-last mb-8 lg:mb-0 max-w-md mx-auto lg:max-w-none w-full"
					>
						{/* Floating Card Design */}
						<div className="relative group">
							{/* Background Glow */}
							<div className="absolute -inset-4 sm:-inset-6 lg:-inset-8 bg-gradient-to-br from-orange-400/20 via-red-400/20 to-orange-400/20 rounded-2xl sm:rounded-3xl blur-xl sm:blur-2xl group-hover:blur-2xl sm:group-hover:blur-3xl transition-all duration-700" />
							
							{/* Main Image Container */}
							<div className="relative z-10">
								{/* Decorative Frame */}
								<div className="absolute inset-0 bg-gradient-to-br from-orange-200 via-white to-red-200 rounded-2xl sm:rounded-3xl transform rotate-2 sm:rotate-3 group-hover:rotate-4 sm:group-hover:rotate-6 transition-transform duration-700" />
								
								{/* Image */}
								<div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl sm:shadow-2xl border-2 sm:border-4 border-white/80 backdrop-blur-sm">
									<Image 
										src={aboutData.image} 
										alt="Pashupatinath Norway Temple - Community gathering and spiritual center" 
										width={600} 
										height={600} 
										className="w-full h-auto object-cover transform group-hover:scale-105 transition-transform duration-700"
										loading="lazy"
										placeholder="blur"
										blurDataURL="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k="
										sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 600px"
										quality={80}
									/>
									
									{/* Overlay Gradient */}
									<div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
								</div>
							</div>

							{/* Floating Decorative Elements */}
							<div
								
								className="absolute -bottom-4 -right-4 sm:-bottom-6 sm:-right-6 w-12 h-12 sm:w-20 sm:h-20 bg-gradient-to-br from-orange-400 to-red-400 rounded-xl sm:rounded-2xl opacity-20 blur-lg sm:blur-xl"
								aria-hidden="true"
							/>
							<div
								
								className="absolute top-1/3 -left-4 sm:-left-8 w-10 h-10 sm:w-16 sm:h-16 bg-gradient-to-br from-red-400 to-orange-400 rounded-xl sm:rounded-2xl opacity-20 blur-lg sm:blur-xl"
								aria-hidden="true"
							/>
						</div>
					</div>
				</div>

				{/* Enhanced Call to Action */}
				<div
					className="flex justify-center pt-8"
				>
					<ViewAllButton href={`/${locale}/about-us`} label={aboutData.more_about_us || "More About Us"} />
				</div>
			</div>
		</section>
	);
}
