"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { ArrowRight, Flame } from "lucide-react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import SectionHeader from "./SectionHeader";

interface CatalogPuja {
	id: string;
	slug: string;
	title: string;
	subtitle: string;
	badge?: string;
	durationMinutes: number;
	priceNOK: number;
	allowsHomeVisit: boolean;
	imageUrl?: string;
	samagriItems: string[];
}

export default function Rituals() {
	const t = useTranslations("rituals");
	const tBooking = useTranslations("booking");
	const locale = useLocale();
	const [pujas, setPujas] = useState<CatalogPuja[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let active = true;
		const fetchRituals = async () => {
			try {
				setLoading(true);
				const response = await fetch(`/api/booking/catalog?locale=${locale}`, {
					cache: "no-store",
				});
				if (response.ok && active) {
					const data = await response.json();
					setPujas(Array.isArray(data?.pujas) ? data.pujas : []);
				}
			} catch (error) {
				console.error("Error fetching rituals catalog:", error);
			} finally {
				if (active) setLoading(false);
			}
		};

		fetchRituals();
		return () => {
			active = false;
		};
	}, [locale]);

	if (loading) {
		return (
			<div className="min-h-screen bg-stone-50/70 py-14">
				<div className="container mx-auto px-4 max-w-5xl">
					<header className="text-center mb-10">
						<SectionHeader heading={t("title")} subtitle={t("subtitle")} />
						<div className="h-0.5 w-12 bg-amber-500/80 mx-auto mt-4" />
					</header>
					<div className="flex items-center justify-center h-64">
						<UniversalLoader />
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="min-h-screen bg-stone-50/70 py-14">
			<div className="container mx-auto px-4 max-w-5xl">
				<header className="text-center mb-12">
					<SectionHeader heading={t("title")} subtitle={t("subtitle")} />
					<div className="h-0.5 w-12 bg-amber-500/80 mx-auto mt-4" />
				</header>

				{pujas.length === 0 ? (
					<div className="rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
						<Flame className="w-10 h-10 text-stone-300 mx-auto mb-3" />
						<p className="text-base text-stone-600">{t("no_rituals")}</p>
					</div>
				) : (
					<div className="flex flex-col gap-10 mb-16">
						{pujas.map((puja, index) => {
							const isEven = index % 2 === 0;
							const locationLabel = puja.allowsHomeVisit
								? tBooking("temple_or_home")
								: tBooking("temple_only");

							return (
								<article
									key={puja.id}
									className={`flex flex-col md:flex-row items-stretch rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden group ${
										!isEven ? "md:flex-row-reverse" : ""
									}`}
								>
									{/* Image panel */}
									<div className="relative w-full md:w-2/5 min-h-[240px] md:min-h-[280px] bg-stone-100 flex-shrink-0 overflow-hidden">
										{puja.imageUrl ? (
											<Image
												src={puja.imageUrl}
												alt={puja.title}
												fill
												className="object-cover group-hover:scale-105 transition-transform duration-500"
												sizes="(max-width: 768px) 100vw, 40vw"
											/>
										) : (
											<div className="w-full h-full flex items-center justify-center bg-stone-100/90 text-stone-300">
												<Flame className="w-12 h-12" />
											</div>
										)}
									</div>

									{/* Content panel */}
									<div className="flex-1 p-6 md:p-8 flex flex-col justify-between gap-6">
										<div>
											<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600 mb-3">
												<span className="tabular-nums">
													{puja.durationMinutes} {tBooking("minutes")}
												</span>
												<span aria-hidden="true" className="text-stone-300">
													·
												</span>
												<span>{locationLabel}</span>
												{puja.badge && (
													<>
														<span aria-hidden="true" className="text-stone-300">
															·
														</span>
														<span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-amber-900 text-sm font-medium">
															{puja.badge}
														</span>
													</>
												)}
											</div>

											<h2 className="text-xl sm:text-2xl font-semibold text-stone-900 mb-2">
												{puja.title}
											</h2>

											{puja.subtitle && (
												<p className="text-base text-stone-600 leading-relaxed mb-5">
													{puja.subtitle}
												</p>
											)}

											{puja.samagriItems.length > 0 && (
												<div>
													<p className="text-sm font-medium text-stone-900 mb-2">
														{t("samagri_included")}
													</p>
													<ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
														{puja.samagriItems.slice(0, 4).map((item, i) => (
															<li
																key={`${puja.id}-samagri-${i}`}
																className="flex items-center gap-2 text-sm text-stone-600"
															>
																<span className="w-1.5 h-1.5 rounded-full bg-amber-500/80 flex-shrink-0" />
																<span>{item}</span>
															</li>
														))}
													</ul>
												</div>
											)}
										</div>

										<div className="pt-5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
											<div className="text-base font-semibold text-brand_secondary tabular-nums">
												{puja.priceNOK.toLocaleString("nb-NO")} NOK
											</div>

											<Link
												href={`/booking/pujari?service=${encodeURIComponent(puja.slug)}`}
												className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-lg bg-brand_secondary text-white text-base font-medium hover:bg-red-800 transition-colors"
											>
												{t("book_now")}
												<ArrowRight className="w-4 h-4" />
											</Link>
										</div>
									</div>
								</article>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}
