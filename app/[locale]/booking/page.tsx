import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import DemoBookingSection from "@/components/DemoBookingSection";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations("booking");

	return {
		title: t("title"),
		description: t("subtitle"),
	};
}

export default function BookingPage() {
	return (
		<main className="min-h-[80vh] bg-stone-50/70">
			<DemoBookingSection headingAs="h1" returnPath="/booking" />
		</main>
	);
}
