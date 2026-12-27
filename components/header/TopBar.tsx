"use client";

import { useState, useEffect } from "react";
import { Phone, Mail } from "lucide-react";
import LanguageSelector from "@/components/LanguageSelector";
import { useTranslations } from "next-intl";
import AuthSection from "@/components/header/AuthSection";
import { toTelHref } from "@/lib/phone";

export interface TopBarSettings {
	_id?: string;
	name?: string;
	address?: string;
	email?: string;
	phone?: string;
	mobile?: string;
	facebook?: string;
	youtube?: string;
	instagram?: string;
	linkedin?: string;
	businessHoursMF?: string;
	companyLogo?: string;
	organizationNumber?: string;
	dateOfEstablishment?: string;
}


export default function TopBar({ initialSettings }: { initialSettings?: TopBarSettings[] }) {
	const t = useTranslations("footer");
	const [settings, setSettings] = useState<TopBarSettings[]>(initialSettings || []);

	useEffect(() => {
		if (initialSettings && initialSettings.length > 0) {
			setSettings(initialSettings);
		}
	}, [initialSettings]);

	useEffect(() => {
		const fetchSettings = async () => {
			try {
				const response = await fetch("/api/settings", { cache: "no-store" });
				if (response.ok) {
					const data = await response.json();
					if (Array.isArray(data)) {
						setSettings(data);
					}
				}
			} catch (error) {
				console.error("Error fetching settings:", error);
			}
		};
		fetchSettings();

		const handleSettingsUpdated = (event: Event) => {
			const updated = (event as CustomEvent<TopBarSettings>).detail;
			if (updated) {
				setSettings((prev) => (prev.length === 0 ? [updated] : [updated, ...prev.slice(1)]));
			}
		};
		window.addEventListener("settings-updated", handleSettingsUpdated);
		return () => window.removeEventListener("settings-updated", handleSettingsUpdated);
	}, []);

	const contactPhone = settings?.[0]?.phone?.trim() || t("phone_small_device");
	const contactEmail = settings?.[0]?.email?.trim() || "nepalihindusamfunn@gmail.com";

	return (
		<section className="h-11 bg-brand_primary backdrop-blur-md">
			<div className="container mx-auto px-4 lg:px-6 h-full flex items-center justify-between">
				<div className="flex items-center gap-4 md:gap-6 text-sm font-medium">
					<a href={`tel:${toTelHref(contactPhone)}`} className="flex items-center gap-2 hover:text-brand_secondary tabular-nums">
						<Phone size={16} />
						{contactPhone}
					</a>

					<a href={`mailto:${contactEmail}`} className="hidden md:flex items-center gap-2 hover:text-brand_secondary">
						<Mail size={16} />
						{contactEmail}
					</a>

				</div>

				<div className="flex items-center gap-4">
					<LanguageSelector />
					<AuthSection />
				</div>

			</div>
		</section>
	);
}
