import type { Metadata } from "next";
import CancelBookingPanel from "@/components/CancelBookingPanel";
import { Link } from "@/i18n/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations("bookingCancel");

	return {
		title: t("heading"),
		description: t("subheading"),
	};
}

export default async function CancelBookingPage() {
	const t = await getTranslations("bookingCancel");

	return (
		<main className="min-h-[80vh] py-12 px-4 sm:px-6 bg-stone-50/70">
			<div className="max-w-4xl mx-auto space-y-6">
				<Link
					href="/booking"
					className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand_secondary hover:underline underline-offset-2"
				>
					<ArrowLeft className="w-4 h-4" /> {t("back_to_booking")}
				</Link>
				<CancelBookingPanel headingAs="h1" />
			</div>
		</main>
	);
}
