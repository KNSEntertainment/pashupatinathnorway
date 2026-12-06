import CancelBookingPanel from "@/components/CancelBookingPanel";
import { Link } from "@/i18n/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function CancelBookingPage() {
	const t = await getTranslations("bookingCancel");

	return (
		<div className="min-h-[80vh] py-12 px-4 sm:px-6 bg-gradient-to-b from-amber-50/60 to-white">
			<div className="max-w-4xl mx-auto space-y-6">
				<Link
					href="/#demo-booking"
					className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand_secondary hover:underline"
				>
					<ArrowLeft className="w-4 h-4" /> {t("back_to_booking")}
				</Link>
				<CancelBookingPanel />
			</div>
		</div>
	);
}
