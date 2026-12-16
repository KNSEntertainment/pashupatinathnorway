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
			className="md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.625rem)] pointer-events-none print:hidden"
		>
			<div className="pointer-events-auto mx-auto max-w-md rounded-[28px] bg-white/80 backdrop-blur-2xl backdrop-saturate-150 border border-stone-200/80 ring-1 ring-inset ring-white/75 shadow-[0_8px_30px_rgba(28,25,23,0.10)] p-1.5">
				<div className="grid grid-cols-5 items-center gap-1">
					{items.map((item) => {
						const Icon = item.icon;
						return (
							<Link
								key={item.key}
								href={item.href}
								aria-current={item.active ? "page" : undefined}
								className={`group flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[21px] transition-all duration-200 active:scale-95 ${
									item.active
										? "bg-stone-900/[0.06] text-brand_secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
										: "text-stone-500 hover:text-stone-900 hover:bg-stone-900/[0.03]"
								}`}
							>
								<Icon
									className={`w-[21px] h-[21px] transition-transform duration-200 ${
										item.active ? "scale-105" : "group-hover:scale-105"
									}`}
									strokeWidth={item.active ? 2.25 : 1.75}
								/>
								<span
									className={`truncate max-w-[64px] text-[10.5px] leading-none tracking-[-0.01em] ${
										item.active ? "font-semibold" : "font-medium"
									}`}
								>
									{item.label}
								</span>
							</Link>
						);
					})}
				</div>
			</div>
		</nav>
	);
}
