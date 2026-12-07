import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import DemoBookingSection, { type BookingTabMode } from "@/components/DemoBookingSection";

const BOOKING_ROUTE_CONFIG: Record<
	"pujari" | "hall" | "combined",
	{
		mode: BookingTabMode;
		titleKey: "tab_pujari" | "tab_hall" | "tab_combined";
		returnPath: "/booking/pujari" | "/booking/hall" | "/booking/combined";
	}
> = {
	pujari: { mode: "pujari", titleKey: "tab_pujari", returnPath: "/booking/pujari" },
	hall: { mode: "hall", titleKey: "tab_hall", returnPath: "/booking/hall" },
	combined: { mode: "combined", titleKey: "tab_combined", returnPath: "/booking/combined" },
};

export function generateStaticParams() {
	return [{ type: "pujari" }, { type: "hall" }, { type: "combined" }];
}

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
	const { type } = await params;
	const config = BOOKING_ROUTE_CONFIG[type as keyof typeof BOOKING_ROUTE_CONFIG];
	const t = await getTranslations("booking");

	if (!config) {
		return {
			title: t("title"),
			description: t("subtitle"),
		};
	}

	return {
		title: `${t(config.titleKey)} | ${t("title")}`,
		description: t("subtitle"),
	};
}

export default async function BookingTypePage({ params }: { params: Promise<{ type: string }> }) {
	const { type } = await params;
	const config = BOOKING_ROUTE_CONFIG[type as keyof typeof BOOKING_ROUTE_CONFIG];

	if (!config) {
		notFound();
	}

	return (
		<main className="min-h-[80vh] bg-stone-50/70">
			<DemoBookingSection headingAs="h1" initialMode={config.mode} returnPath={config.returnPath} />
		</main>
	);
}
