"use client";

import { Download, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePwa } from "@/components/pwa/PwaProvider";

interface PwaInstallBannerProps {
	className?: string;
}

export default function PwaInstallBanner({ className = "" }: PwaInstallBannerProps) {
	const t = useTranslations("pwa");
	const { isStandalone, isIos, canInstall, isBannerDismissed, dismissBanner, promptInstall } = usePwa();

	if (isStandalone || isBannerDismissed || (!canInstall && !isIos)) {
		return null;
	}

	return (
		<div className={`bg-amber-50/35 border border-stone-200 rounded-xl shadow-sm p-4 sm:p-5 ${className}`}>
			<div className="flex items-start justify-between gap-4">
				<div className="space-y-1">
					<h2 className="text-base font-semibold text-stone-900">{t("install_title")}</h2>
					<p className="text-sm text-stone-600">{canInstall ? t("install_desc") : t("install_ios_desc")}</p>
				</div>
				<button
					type="button"
					onClick={dismissBanner}
					aria-label={t("dismiss")}
					className="p-1.5 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
				>
					<X className="w-4 h-4" />
				</button>
			</div>

			<div className="mt-4 flex items-center gap-3">
				{canInstall ? (
					<Button
						type="button"
						onClick={() => {
							void promptInstall();
						}}
						className="h-11 px-5 bg-brand_secondary hover:bg-brand_secondary/90 text-white text-base"
					>
						<Download className="w-4 h-4 mr-2" />
						{t("install_button")}
					</Button>
				) : (
					<div className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-white border border-stone-200 text-sm text-stone-700">
						<Share className="w-4 h-4 text-brand_secondary" />
						<span>{t("install_ios_desc")}</span>
					</div>
				)}
			</div>
		</div>
	);
}
