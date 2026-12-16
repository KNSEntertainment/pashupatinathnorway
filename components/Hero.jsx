"use client";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { useCallback, useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { useOptimizedFetch } from "@/hooks/useOptimizedFetch";
import { useLocale, useTranslations } from "next-intl";
import { Users, RefreshCcw, Heart, ArrowUpRight } from "lucide-react";
import { formatNorwegianAmount } from "@/lib/norwegianCurrency";

export default function FullWidthHero() {
	const [currentSlide, setCurrentSlide] = useState(0);
	const [isAnimating, setIsAnimating] = useState(false);
	// Static fallback data for instant LCP
	const [slides, setSlides] = useState([
		{
			title: "Warm Welcome",
			description: "Welcome to our page, where you can discover all the news, updates and information on the upcoming event. Stay tuned for more information on an event not to be missed.",
			primaryLink: "/membership",
			primaryButton: "Become a Member",
			secondaryLink: "/donate",
			secondaryButton: "Donate",
			image: "/pashupaticover.webp",
		},
	]);
	const [loading] = useState(false);
	const locale = useLocale();
	const tAbout = useTranslations("about-us");

	const [memberCount, setMemberCount] = useState(0);
	const [donationTotal, setDonationTotal] = useState(0);
	const [establishmentDate, setEstablishmentDate] = useState(null);
	const [aboutStatsLabels, setAboutStatsLabels] = useState({
		activeMembersLabel: "",
		monthsActiveLabel: "",
	});
	const [statsLoaded, setStatsLoaded] = useState(false);

	// Load real data in background without blocking render
	const { data: heroData } = useOptimizedFetch(`/api/hero?locale=${locale}`);

	// Fetch live community stats (non-blocking)
	useEffect(() => {
		let active = true;
		const fetchHeroStats = async () => {
			try {
				const [aboutUsResponse, membersResponse, donationsResponse, settingsResponse] = await Promise.all([
					fetch(`/api/about-us?locale=${locale}`),
					fetch(`/api/members/count`, { cache: "no-store" }),
					fetch(`/api/donations/total`, { cache: "no-store" }),
					fetch(`/api/settings`),
				]);

				if (!active) return;

				if (aboutUsResponse.ok) {
					const aboutJson = await aboutUsResponse.json();
					setAboutStatsLabels({
						activeMembersLabel: aboutJson?.stats?.active_members_label || "",
						monthsActiveLabel: aboutJson?.stats?.months_active_label || "",
					});
				}

				if (membersResponse.ok) {
					const membersJson = await membersResponse.json();
					setMemberCount(membersJson.count || 0);
				}

				if (donationsResponse.ok) {
					const donationsJson = await donationsResponse.json();
					setDonationTotal(Number(donationsJson.totalAmount) || 0);
				}

				if (settingsResponse.ok) {
					const settings = await settingsResponse.json();
					const settingWithDate = Array.isArray(settings) ? settings.find((setting) => setting.dateOfEstablishment) : null;
					if (settingWithDate?.dateOfEstablishment) {
						setEstablishmentDate(new Date(settingWithDate.dateOfEstablishment));
					}
				}
			} catch (error) {
				console.error("Error fetching hero stats:", error);
			} finally {
				if (active) setStatsLoaded(true);
			}
		};

		fetchHeroStats();
		return () => {
			active = false;
		};
	}, [locale]);

	const monthsActive = useMemo(() => {
		if (!establishmentDate) return 1;
		const currentDate = new Date();
		const monthsDiff = (currentDate.getFullYear() - establishmentDate.getFullYear()) * 12 + (currentDate.getMonth() - establishmentDate.getMonth());
		return Math.max(1, monthsDiff + 1);
	}, [establishmentDate]);

	// Update slides when data arrives (non-blocking)
	useEffect(() => {
		if (heroData && heroData.slides && heroData.slides.length > 0) {
			const activeSlides = heroData.slides.filter((slide) => slide.isActive);
			if (activeSlides.length > 0) {
				setSlides(activeSlides);
			}
		}
	}, [heroData]);

	const nextSlide = useCallback(() => {
		if (isAnimating || loading || slides.length === 0) return;
		setIsAnimating(true);
		setCurrentSlide((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
		setTimeout(() => setIsAnimating(false), 1200);
	}, [isAnimating, slides.length, loading]);

	useEffect(() => {
		if (loading || slides.length === 0) return;
		const interval = setInterval(() => {
			if (!isAnimating) nextSlide();
		}, 7000);
		return () => clearInterval(interval);
	}, [currentSlide, nextSlide, isAnimating, loading, slides.length]);

	const heroStats = [
		{
			href: "/membership",
			icon: Users,
			value: `${memberCount}+`,
			label: aboutStatsLabels.activeMembersLabel || tAbout("stat_members"),
		},
		{
			href: "/about-us",
			icon: RefreshCcw,
			value: `${monthsActive}+`,
			label: aboutStatsLabels.monthsActiveLabel || tAbout("months_active"),
		},
		{
			href: "/donate",
			icon: Heart,
			value: formatNorwegianAmount(donationTotal, { locale: locale === "en" ? "en" : "nb", showCents: false }),
			label: tAbout("total_donations"),
		},
	];

	return (
		<div className="relative w-screen left-1/2 right-1/2 -translate-x-1/2 overflow-hidden bg-white">
			<section className="relative min-h-[82vh] w-full flex items-center py-14 md:py-20">
				{/* Background Layer */}
				<div key={currentSlide} className="absolute inset-0 z-0">
					<Image src={slides[currentSlide]?.image || "/pashupaticover.webp"} alt="Background" fill className="object-cover object-top" priority={currentSlide === 0} sizes="100vw" quality={80} loading={currentSlide === 0 ? "eager" : "lazy"} />
					<div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black/80 z-10" />
				</div>

				{/* Simplified OM Symbol - reduced animations */}
				<div className="absolute top-36 right-[34.5%] z-15 pointer-events-none">
					<div
						className="text-6xl md:text-8xl font-bold text-yellow-100/20 drop-shadow-lg animate-pulse"
						style={{
							fontFamily: "serif",
						}}
					>
						ॐ
					</div>
				</div>

				{/* Simplified Light Effect - single animation */}
				<div className="absolute top-[20%] right-[38%] flex items-center justify-center pointer-events-none z-5">
					<div className="absolute w-32 h-32 rounded-full bg-yellow-300/20 blur-xl animate-pulse" />
				</div>

				{/* Content Layer */}
				<div className="container relative z-20 mx-auto px-6 md:px-12">
					<div className="max-w-3xl">
						<div key={currentSlide}>
							<h1 className="text-2xl md:text-5xl font-black text-white mb-2 md:mb-6 leading-tight tracking-tighter">{slides[currentSlide]?.title || ""}</h1>
							<p className="text-xl md:text-2xl text-white/80 mb-6 md:mb-10 md:leading-relaxed font-light">{slides[currentSlide]?.description || ""}</p>

							<div className="flex flex-wrap gap-2 md:gap-4">
								<Link href={slides[currentSlide]?.primaryLink || "#"}>
									<Button className="h-12 px-4 md:px-6 text-md md:text-lg font-bold rounded-full bg-brand_primary/90 hover:bg-brand_primary text-gray-700 shadow-2xl shadow-blue-500/20 transition-all hover:scale-105 active:scale-95">{slides[currentSlide]?.primaryButton || "Learn More"}</Button>
								</Link>
								<Link href={slides[currentSlide]?.secondaryLink || "#"}>
									<Button variant="outline" className="h-12 px-4 md:px-6 text-md md:text-lg font-bold rounded-full border-white/30 bg-brand_secondary/70 backdrop-blur-md text-gray-100 hover:bg-brand_secondary hover:text-gray-100 hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
										{slides[currentSlide]?.secondaryButton || "Explore"}
									</Button>
								</Link>
							</div>
						</div>
					</div>

					{/* Community Impact Bar */}
					<div className="mt-10 md:mt-14 max-w-4xl">
						<div
							className="relative rounded-2xl bg-stone-950/60 backdrop-blur-md border border-white/15 shadow-2xl overflow-hidden"
							role="list"
							aria-label="Temple community milestones"
						>
							<div aria-hidden="true" className="h-px w-full bg-gradient-to-r from-transparent via-amber-400/75 to-transparent" />
							<div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
								{heroStats.map((stat) => {
									const Icon = stat.icon;
									return (
										<Link
											key={stat.href}
											href={stat.href}
											role="listitem"
											className="group flex items-center gap-3.5 px-5 py-4 sm:px-6 sm:py-5 hover:bg-white/[0.06] transition-colors"
										>
											<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 border border-amber-300/25 text-amber-300 group-hover:bg-amber-400/25 transition-colors">
												<Icon className="h-5 w-5" />
											</span>
											<div className="min-w-0 flex-1">
												{statsLoaded ? (
													<p className="text-xl md:text-2xl font-bold text-white tabular-nums leading-tight truncate">{stat.value}</p>
												) : (
													<div className="h-7 w-20 rounded bg-white/15 animate-pulse mb-1" />
												)}
												<p className="text-xs sm:text-sm text-stone-300 font-medium truncate mt-0.5">{stat.label}</p>
											</div>
											<ArrowUpRight className="h-4 w-4 text-white/30 group-hover:text-amber-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" aria-hidden="true" />
										</Link>
									);
								})}
							</div>
						</div>
					</div>
				</div>
			</section>
		</div>
	);
}
