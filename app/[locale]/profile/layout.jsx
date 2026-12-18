"use client";
import React, { useEffect, useMemo } from "react";
import { useParams, useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { LayoutDashboard } from "lucide-react";
import { memberMenuItems } from "@/components/MemberMenuItems";
import { useMessageCounts } from "@/hooks/useMessageCounts";
import { useMembershipData } from "@/hooks/useMembershipData";
import UniversalLoader from "@/components/ui/UniversalLoader";
import DashboardShell from "@/components/layout/DashboardShell";
import {
	canAccessDashboard,
	getDashboardLandingPath,
	getRoleLabel,
	stripLocalePrefix,
} from "@/lib/roles";

const ACCOUNT_ITEM_IDS = new Set(["update", "data-management"]);

function ProfileLayoutContent({ children }) {
	const router = useRouter();
	const pathname = usePathname();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { data: session, status } = useSession();
	const messageCounts = useMessageCounts();
	const { membershipData, isExecutive, isPujari } = useMembershipData();

	useEffect(() => {
		if (status === "unauthenticated") {
			router.replace(`/${locale}/login`);
		}
	}, [status, router, locale]);

	const normalizedPathname = stripLocalePrefix(pathname);

	const groups = useMemo(() => {
		const visibleItems = memberMenuItems.filter((item) => {
			if (!item.role) return true;
			if (item.role === "member") return true;
			if (item.role === "executive") return isExecutive;
			if (item.role === "pujari") return isPujari;
			return false;
		});

		const toNavItem = (item) => {
			const localizedHref = `/${locale}${item.href}`;
			const isExactRoot = item.href === "/profile";
			const isActive = isExactRoot
				? normalizedPathname === "/profile"
				: normalizedPathname === item.href || normalizedPathname.startsWith(`${item.href}/`);

			return {
				id: item.id,
				label: item.label,
				href: localizedHref,
				icon: item.icon,
				active: isActive,
				badge:
					item.id === "messages" && !messageCounts.loading && messageCounts.unread > 0
						? messageCounts.unread
						: undefined,
			};
		};

		const primaryItems = visibleItems
			.filter((item) => !item.role && !ACCOUNT_ITEM_IDS.has(item.id))
			.map(toNavItem);
		const accountItems = visibleItems
			.filter((item) => !item.role && ACCOUNT_ITEM_IDS.has(item.id))
			.map(toNavItem);
		const executiveItems = visibleItems
			.filter((item) => item.role === "executive")
			.map(toNavItem);
		const pujariItems = visibleItems
			.filter((item) => item.role === "pujari")
			.map(toNavItem);

		return [
			{ id: "member-main", title: "Menu", items: primaryItems },
			{ id: "member-executive", title: "Executive", items: executiveItems },
			{ id: "member-pujari", title: "Pujari", items: pujariItems },
			{ id: "member-account", title: "Account", items: accountItems },
		].filter((group) => group.items.length > 0);
	}, [locale, normalizedPathname, isExecutive, isPujari, messageCounts.loading, messageCounts.unread]);

	const mobileSectionLabel = useMemo(() => {
		for (const group of groups) {
			const match = group.items.find((item) => item.active);
			if (match) return match.label;
		}
		return undefined;
	}, [groups]);

	if (status === "loading") {
		return (
			<div className="flex flex-col items-center justify-center min-h-[calc(100vh-8.75rem)] w-full bg-stone-50/70">
				<UniversalLoader text="Loading..." />
			</div>
		);
	}

	if (!session) {
		return null;
	}

	const memberRoleLabel = membershipData?.membershipType
		? `${membershipData.membershipType} Member`
		: isPujari
			? "Pujari"
			: getRoleLabel(session.user.role);

	const portalTitle = isPujari && !membershipData?.membershipType
		? "Pujari Portal"
		: isExecutive
			? "Executive Portal"
			: "Member Portal";

	const showDashboardSwitch = canAccessDashboard(session.user.role, isExecutive);

	const memberFullName = membershipData
		? [membershipData.firstName, membershipData.middleName, membershipData.lastName].filter(Boolean).join(" ")
		: null;

	return (
		<DashboardShell
			title={portalTitle}
			subtitle={memberRoleLabel}
			homeHref={`/${locale}/profile`}
			groups={groups}
			mobileSectionLabel={mobileSectionLabel}
			mainClassName="pb-24 md:pb-8"
			storageKey="pashupatinath-member-sidebar-collapsed"
			user={{
				name: memberFullName || session.user.name,
				email: session.user.email,
				image: membershipData?.profilePhoto || session.user.profilePhoto || null,
				roleLabel: memberRoleLabel,
			}}
			footerLink={
				showDashboardSwitch
					? {
							label: "Dashboard",
							href: getDashboardLandingPath(session.user.role, locale),
							icon: LayoutDashboard,
						}
					: undefined
			}
		>
			{children}
		</DashboardShell>
	);
}

export default function ProfileLayout({ children }) {
	return <ProfileLayoutContent>{children}</ProfileLayoutContent>;
}
