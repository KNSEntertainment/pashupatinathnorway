import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default async function CancellationPolicyPage() {
	const t = await getTranslations("cancellationPolicy");

	return (
		<div className="min-h-[80vh] py-14 px-4 sm:px-6 bg-gradient-to-b from-amber-50/50 to-white">
			<div className="max-w-4xl mx-auto space-y-8">
				<div className="text-center space-y-3">
					<h1 className="text-3xl sm:text-4xl font-bold text-gray-900">{t("title")}</h1>
					<p className="text-gray-600 text-base sm:text-lg max-w-2xl mx-auto">{t("subtitle")}</p>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-3 gap-5">
					{/* Tier 1: >= 48 hours */}
					<div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-3">
						<div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
							<CheckCircle2 className="w-6 h-6" />
						</div>
						<div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
							{t("tier1_badge")}
						</div>
						<h2 className="text-lg font-bold text-gray-900">{t("tier1_title")}</h2>
						<p className="text-sm text-gray-600 leading-relaxed">{t("tier1_desc")}</p>
					</div>

					{/* Tier 2: Emergency >= 24h and < 48h */}
					<div className="bg-white rounded-2xl border border-amber-300 p-6 shadow-sm space-y-3">
						<div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
							<AlertTriangle className="w-6 h-6" />
						</div>
						<div className="text-xs font-bold uppercase tracking-wider text-amber-700">
							{t("tier2_badge")}
						</div>
						<h2 className="text-lg font-bold text-gray-900">{t("tier2_title")}</h2>
						<p className="text-sm text-gray-600 leading-relaxed">{t("tier2_desc")}</p>
					</div>

					{/* Tier 3: < 24h or No-show */}
					<div className="bg-white rounded-2xl border border-red-200 p-6 shadow-sm space-y-3">
						<div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
							<ShieldAlert className="w-6 h-6" />
						</div>
						<div className="text-xs font-bold uppercase tracking-wider text-red-700">
							{t("tier3_badge")}
						</div>
						<h2 className="text-lg font-bold text-gray-900">{t("tier3_title")}</h2>
						<p className="text-sm text-gray-600 leading-relaxed">{t("tier3_desc")}</p>
					</div>
				</div>

				<div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 space-y-4 shadow-sm">
					<h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
						<Clock className="w-5 h-5 text-brand_secondary" /> {t("process_title")}
					</h3>
					<ul className="space-y-2 text-sm text-gray-700 list-disc pl-5">
						<li>{t("process_step1")}</li>
						<li>{t("process_step2")}</li>
						<li>{t("process_step3")}</li>
						<li>{t("process_step4")}</li>
					</ul>

					<div className="pt-4 flex flex-wrap gap-3">
						<Link href="/booking/cancel">
							<Button className="bg-brand_secondary hover:bg-brand_secondary/90 text-white gap-2">
								{t("go_to_cancel_btn")} <ArrowRight className="w-4 h-4" />
							</Button>
						</Link>
						<Link href="/#demo-booking">
							<Button variant="outline">{t("back_to_booking_btn")}</Button>
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
}
