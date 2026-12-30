"use client";

import { useEffect, useState } from "react";
import { Facebook, Instagram, Linkedin, Youtube } from "lucide-react";
import {
	resolveSocialLinks,
	type SocialPlatformKey,
	type SocialSettingsInput,
} from "@/lib/socialLinks";

const PLATFORM_ICONS: Record<SocialPlatformKey, typeof Facebook> = {
	facebook: Facebook,
	youtube: Youtube,
	instagram: Instagram,
	linkedin: Linkedin,
};

interface SocialMediaLinksProps {
	setting?: SocialSettingsInput | null;
	variant?: "footer" | "compact";
	className?: string;
}

export default function SocialMediaLinks({
	setting,
	variant = "compact",
	className = "",
}: SocialMediaLinksProps) {
	const [liveSetting, setLiveSetting] = useState<SocialSettingsInput | null>(
		setting ?? null,
	);

	useEffect(() => {
		setLiveSetting(setting ?? null);
	}, [setting]);

	useEffect(() => {
		// If no setting was supplied by a Server Component, hydrate once from the API
		if (setting === undefined) {
			let active = true;
			fetch("/api/settings", { cache: "no-store" })
				.then((res) => (res.ok ? res.json() : null))
				.then((data) => {
					if (active && Array.isArray(data) && data.length > 0) {
						setLiveSetting(data[0] as SocialSettingsInput);
					}
				})
				.catch((err) => console.error("Failed to fetch social links:", err));
			return () => {
				active = false;
			};
		}
	}, [setting]);

	useEffect(() => {
		const handleSettingsUpdated = (event: Event) => {
			const updated = (event as CustomEvent<SocialSettingsInput>).detail;
			if (updated) {
				setLiveSetting(updated);
			}
		};
		window.addEventListener("settings-updated", handleSettingsUpdated);
		return () => window.removeEventListener("settings-updated", handleSettingsUpdated);
	}, []);

	const links = resolveSocialLinks(liveSetting);
	if (links.length === 0) return null;

	if (variant === "footer") {
		return (
			<div className={`flex flex-wrap gap-3 ${className}`}>
				{links.map((link) => {
					const Icon = PLATFORM_ICONS[link.key];
					return (
						<a
							key={link.key}
							href={link.href}
							target="_blank"
							rel="noopener noreferrer"
							aria-label={link.label}
							title={link.label}
							className={`w-11 h-11 rounded-xl bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-400 hover:text-white hover:scale-105 hover:shadow-lg transition-all duration-300 ${link.footerHoverClass}`}
						>
							<Icon className="h-5 w-5" />
						</a>
					);
				})}
			</div>
		);
	}

	return (
		<div className={`flex flex-wrap items-center gap-2 ${className}`}>
			{links.map((link) => {
				const Icon = PLATFORM_ICONS[link.key];
				return (
					<a
						key={link.key}
						href={link.href}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={link.label}
						title={link.label}
						className={`w-7 h-7 flex items-center justify-center rounded-full bg-white text-stone-800 shadow-sm hover:shadow-md transition-all duration-200 ${link.compactHoverClass}`}
					>
						<Icon className="w-4 h-4" />
					</a>
				);
			})}
		</div>
	);
}
