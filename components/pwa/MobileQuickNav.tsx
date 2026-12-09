"use client";

import { Bell, CalendarCheck, Compass, CreditCard, Heart } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { usePwa } from "@/components/pwa/PwaProvider";

export default function MobileQuickNav() {
	const t = useTranslations("pwa");
	const pathname = usePathname();
	const { status } = useSession();
	const { isOnline } = usePwa();

	// Keep staff dashboard uncluttered
	if (pathname.startsWith("/dashboard")) {
		return null;
	}

	const isAuthenticated = status === "authenticated";
	const idCardHref = isOnline && isAuthenticated ? "/profile/idcard" : "/quick#id-card";

	const items = [
		{
			key: "quick",
			label: t("nav_quick"),
			href: "/quick",
			icon: Compass,
			active: pathname === "/quick",
		},
		{
			key: "notices",
			label: t("nav_notices"),
			href: "/notices",
			icon: Bell,
			active: pathname.startsWith("/notices"),
		},
		{
			key: "book",
			label: t("nav_book"),
			href: "/booking",
			icon: CalendarCheck,
			active: pathname.startsWith("/booking"),
		},
		{
			key: "donate",
			label: t("nav_donate"),
			href: "/donate",
			icon: Heart,
			active: pathname.startsWith("/donate"),
		},
		{
			key: "idcard",
			label: t("nav_id_card"),
			href: idCardHref,
			icon: CreditCard,
			active: pathname.startsWith("/profile/idcard"),
		},
	];

	return (
		<nav
			aria-label="Quick mobile navigation"
			className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 pb-[env(safe-area-inset-bottom)] print:hidden"
		>
			<div className="grid grid-cols-5 h-16">
				{items.map((item) => {
					const Icon = item.icon;
					return (
						<Link
							key={item.key}
							href={item.href}
							className={`relative flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
								item.active ? "text-brand_secondary" : "text-stone-600 hover:text-stone-900"
							}`}
						>
							{item.active && <span className="absolute top-0 inset-x-3 h-0.5 bg-brand_secondary rounded-b-full" />}
							<Icon className="w-5 h-5" />
							<span className="truncate max-w-[68px]">{item.label}</span>
						</Link>
					);
				})}
			</div>
		</nav>
	);
}
