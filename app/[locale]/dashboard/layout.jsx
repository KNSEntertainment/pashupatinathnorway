"use client";
import React, { useEffect, useMemo } from "react";
import { useRouter, usePathname, useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { LayoutDashboard, UserCircle } from "lucide-react";
import { ActiveMenuProvider, useActiveMenu } from "@/context/ActiveMenuContext";
import { menuCategories } from "@/components/DashboardMenuItems";
import { useMembershipData } from "@/hooks/useMembershipData";
import UniversalLoader from "@/components/ui/UniversalLoader";
import DashboardShell from "@/components/layout/DashboardShell";
import {
	canAccessDashboard,
	canAccessDashboardMenuItem,
	getDashboardLandingPath,
	getRoleLabel,
	hasAdminAccess,
	isRestrictedDashboardPath,
	normalizeSessionRole,
	stripLocalePrefix,
} from "@/lib/roles";

function getDashboardTitle(role, isExecutive) {
	const normalized = normalizeSessionRole(role);
	if (normalized === "admin") return "Admin Dashboard";
	if (normalized === "post") return "Post Dashboard";
	if (normalized === "treasurer") return "Finance Dashboard";
	if (normalized === "web_update") return "Content Dashboard";
	if (isExecutive) return "Executive Portal";
	return "Staff Dashboard";
}

function DashboardLayoutContent({ children }) {
	const { activeMenu } = useActiveMenu();
	const router = useRouter();
	const pathname = usePathname();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { data: session, status } = useSession();
	const { membershipData, isExecutive, loading: membershipLoading } = useMembershipData();

	const isRestrictedRoute = session ? isRestrictedDashboardPath(pathname, session.user.role) : false;

	// Handle redirects in useEffect to prevent setState during render
	useEffect(() => {
		if (status === "loading" || membershipLoading) {
			return;
		}
		if (!session) {
			router.replace(`/${locale}/login`);
			return;
		}
		// Redirect non-admin and non-executive users to profile page
		if (!canAccessDashboard(session.user.role, isExecutive)) {
			router.replace(`/${locale}/profile`);
			return;
		}
		// Redirect users who cannot access restricted paths (e.g. Post, Treasurer, Web Update) back to their landing page
		if (isRestrictedDashboardPath(pathname, session.user.role)) {
			router.replace(getDashboardLandingPath(session.user.role, locale));
			return;
		}
	}, [status, session, isExecutive, membershipLoading, router, pathname, locale]);

	const normalizedPathname = stripLocalePrefix(pathname);

	const topLinks = useMemo(() => {
		if (!session || !hasAdminAccess(session.user.role)) return [];
		return [
			{
				id: "dashboard-overview",
				label: "Overview",
				href: `/${locale}/dashboard`,
				icon: LayoutDashboard,
				active: normalizedPathname === "/dashboard",
			},
		];
	}, [session, locale, normalizedPathname]);

	const groups = useMemo(() => {
		if (!session) return [];
		return menuCategories
			.filter((category) =>
				canAccessDashboardMenuItem(session.user.role, {
					categoryId: category.id,
					menuRole: category.role,
					isExecutive,
				}),
			)
			.map((category) => ({
				id: category.id,
				title: category.title,
				icon: category.icon,
				collapsible: true,
				items: category.items
					.filter((item) =>
						canAccessDashboardMenuItem(session.user.role, {
							categoryId: category.id,
							itemId: item.id,
							menuRole: item.role,
							isExecutive,
						}),
					)
					.map((item) => {
						const baseHref = stripLocalePrefix(item.href);
						const localizedHref = `/${locale}${baseHref}`;
						const isActive =
							activeMenu === item.id ||
							normalizedPathname === baseHref ||
							(baseHref !== "/dashboard" && normalizedPathname.startsWith(`${baseHref}/`));

						return {
							id: item.id,
							label: item.label,
							href: localizedHref,
							icon: item.icon,
							active: isActive,
						};
					}),
			}))
			.filter((group) => group.items.length > 0);
	}, [session, isExecutive, locale, activeMenu, normalizedPathname]);

	const mobileSectionLabel = useMemo(() => {
		const activeTop = topLinks.find((item) => item.active);
		if (activeTop) return activeTop.label;
		for (const group of groups) {
			const match = group.items.find((item) => item.active);
			if (match) return match.label;
		}
		return undefined;
	}, [topLinks, groups]);

	// Show loading state while checking authentication and membership
	if (status === "loading" || membershipLoading) {
		return (
			<div className="flex flex-col items-center justify-center min-h-[calc(100vh-8.75rem)] w-full bg-stone-50/70">
				<UniversalLoader text="Loading..." />
			</div>
		);
	}

	// Don't render content if user is not authenticated, not authorized, or hitting a restricted path
	if (!session || !canAccessDashboard(session.user.role, isExecutive) || isRestrictedRoute) {
		return null;
	}

	const roleLabel = getRoleLabel(session.user.role);
	const dashboardTitle = getDashboardTitle(session.user.role, isExecutive);
	const landingPath = getDashboardLandingPath(session.user.role, locale);
	const memberFullName = membershipData
		? [membershipData.firstName, membershipData.middleName, membershipData.lastName].filter(Boolean).join(" ")
		: null;

	return (
		<DashboardShell
			title={dashboardTitle}
			subtitle={roleLabel}
			homeHref={landingPath}
			topLinks={topLinks}
			groups={groups}
			mobileSectionLabel={mobileSectionLabel}
			storageKey="pashupatinath-admin-sidebar-collapsed"
			user={{
				name: memberFullName || session.user.name,
				email: session.user.email,
				image: membershipData?.profilePhoto || session.user.profilePhoto || null,
				roleLabel,
			}}
			footerLink={{
				label: "Member Profile",
				href: `/${locale}/profile`,
				icon: UserCircle,
			}}
		>
			{children}
		</DashboardShell>
	);
}

export default function DashboardLayout({ children }) {
	return (
		<ActiveMenuProvider>
			<DashboardLayoutContent>{children}</DashboardLayoutContent>
		</ActiveMenuProvider>
	);
}
