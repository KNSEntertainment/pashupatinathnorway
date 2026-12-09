"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { RefreshCw, WifiOff, CreditCard, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import MemberIDCard from "@/components/MemberIDCard";
import { CachedMemberCardSnapshot, getCachedMemberCard } from "@/lib/pwaMemberCardCache";

export default function OfflineFallbackClient() {
	const t = useTranslations("pwa");
	const [cachedCard, setCachedCard] = useState<CachedMemberCardSnapshot | null>(null);

	useEffect(() => {
		setCachedCard(getCachedMemberCard());
	}, []);

	const handleRetry = () => {
		window.location.reload();
	};

	return (
		<div className="min-h-[75vh] bg-stone-50/70 py-10 px-4">
			<div className="max-w-2xl mx-auto space-y-6">
				<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-6 sm:p-8 text-center">
					<div className="w-12 h-12 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center mx-auto mb-4">
						<WifiOff className="w-6 h-6 text-brand_secondary" />
					</div>
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">{t("offline_title")}</h1>
					<div className="w-12 h-0.5 bg-amber-500/80 mx-auto my-4" />
					<p className="text-base text-stone-600 max-w-md mx-auto">{t("offline_subtitle")}</p>

					<div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
						<Button onClick={handleRetry} className="w-full sm:w-auto h-12 px-6 bg-brand_secondary hover:bg-brand_secondary/90 text-white text-base">
							<RefreshCw className="w-4 h-4 mr-2" />
							{t("offline_retry")}
						</Button>
						<Link
							href="/quick"
							className="w-full sm:w-auto inline-flex items-center justify-center h-12 px-6 rounded-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-900 text-base font-medium transition-colors"
						>
							<Compass className="w-4 h-4 mr-2" />
							{t("offline_open_quick")}
						</Link>
					</div>
				</div>

				{cachedCard && (
					<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-6">
						<div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200">
							<div className="flex items-center gap-2">
								<CreditCard className="w-5 h-5 text-brand_secondary" />
								<h2 className="text-lg sm:text-xl font-semibold text-stone-900">{t("offline_cached_card_title")}</h2>
							</div>
							<span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-amber-50 border border-amber-200/80 text-amber-900">
								{t("id_card_offline_badge")}
							</span>
						</div>
						<p className="text-sm text-stone-600 mt-3 tabular-nums">
							{t("id_card_last_synced")}: {new Date(cachedCard.cachedAt).toLocaleString()}
						</p>
						<div className="flex justify-center overflow-x-auto pb-2">
							<MemberIDCard memberData={cachedCard.memberData} settings={cachedCard.settings} />
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
