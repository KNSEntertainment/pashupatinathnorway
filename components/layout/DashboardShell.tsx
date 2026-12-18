"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
	ChevronDown,
	LogOut,
	Menu,
	PanelLeftClose,
	PanelLeftOpen,
	X,
	type LucideIcon,
} from "lucide-react";
import { completeSignOut } from "@/utils/authUtils";

export interface ShellNavItem {
	id: string;
	label: string;
	href: string;
	icon: LucideIcon;
	badge?: number;
	active?: boolean;
}

export interface ShellNavGroup {
	id: string;
	title?: string;
	icon?: LucideIcon;
	collapsible?: boolean;
	items: ShellNavItem[];
}

export interface ShellUserInfo {
	name?: string | null;
	email?: string | null;
	image?: string | null;
	roleLabel?: string;
}

export interface ShellFooterLink {
	label: string;
	href: string;
	icon: LucideIcon;
}

interface DashboardShellProps {
	title: string;
	subtitle?: string;
	homeHref: string;
	topLinks?: ShellNavItem[];
	groups: ShellNavGroup[];
	user?: ShellUserInfo;
	footerLink?: ShellFooterLink;
	mobileSectionLabel?: string;
	mainClassName?: string;
	storageKey?: string;
	children: React.ReactNode;
}

function getInitials(name?: string | null, email?: string | null): string {
	const source = (name || email || "U").trim();
	if (!source) return "U";
	const parts = source.split(/\s+/);
	if (parts.length >= 2) {
		return (parts[0][0] + parts[1][0]).toUpperCase();
	}
	return source.slice(0, 1).toUpperCase();
}

export default function DashboardShell({
	title,
	subtitle,
	homeHref,
	topLinks = [],
	groups,
	user,
	footerLink,
	mobileSectionLabel,
	mainClassName = "",
	storageKey = "pashupatinath-sidebar-collapsed",
	children,
}: DashboardShellProps) {
	const [collapsed, setCollapsed] = useState(false);
	const [mobileOpen, setMobileOpen] = useState(false);
	const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => {
		const initial = new Set<string>();
		const activeGroup = groups.find(
			(g) => g.collapsible && g.items.some((item) => item.active),
		);
		if (activeGroup) {
			initial.add(activeGroup.id);
		} else {
			const firstCollapsible = groups.find((g) => g.collapsible);
			if (firstCollapsible) initial.add(firstCollapsible.id);
		}
		return initial;
	});

	// Hydrate persisted collapsed preference on client mount
	useEffect(() => {
		try {
			const saved = window.localStorage.getItem(storageKey);
			if (saved === "true") {
				setCollapsed(true);
			}
		} catch {
			// Ignore storage errors (e.g. privacy mode)
		}
	}, [storageKey]);

	const toggleCollapsed = () => {
		setCollapsed((prev) => {
			const next = !prev;
			try {
				window.localStorage.setItem(storageKey, String(next));
			} catch {
				// Ignore storage errors
			}
			return next;
		});
	};

	// Auto-expand the collapsible group containing the currently active item
	const activeGroupId = groups.find(
		(g) => g.collapsible && g.items.some((item) => item.active),
	)?.id;

	useEffect(() => {
		if (!activeGroupId) return;
		setExpandedGroups((prev) => {
			if (prev.has(activeGroupId)) return prev;
			const next = new Set(prev);
			next.add(activeGroupId);
			return next;
		});
	}, [activeGroupId]);

	// Lock body scroll and listen for Escape when mobile drawer is open
	useEffect(() => {
		if (!mobileOpen) return;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setMobileOpen(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [mobileOpen]);

	const toggleGroup = (groupId: string) => {
		setExpandedGroups((prev) => {
			const next = new Set(prev);
			if (next.has(groupId)) {
				next.delete(groupId);
			} else {
				next.add(groupId);
			}
			return next;
		});
	};

	const handleCollapsedCategoryClick = (groupId: string) => {
		setCollapsed(false);
		try {
			window.localStorage.setItem(storageKey, "false");
		} catch {
			// Ignore storage errors
		}
		setExpandedGroups((prev) => {
			const next = new Set(prev);
			next.add(groupId);
			return next;
		});
	};

	const renderNavItem = (
		item: ShellNavItem,
		{ isCollapsed, nested = false, onNavigate }: { isCollapsed: boolean; nested?: boolean; onNavigate?: () => void },
	) => {
		const Icon = item.icon;
		const isActive = Boolean(item.active);

		return (
			<Link
				key={item.id}
				href={item.href}
				onClick={onNavigate}
				title={isCollapsed ? item.label : undefined}
				aria-current={isActive ? "page" : undefined}
				className={`group relative flex items-center rounded-md text-sm transition-colors duration-150 ${
					isCollapsed
						? "justify-center px-0 py-2.5"
						: nested
							? "gap-3 pl-3 pr-2.5 py-2"
							: "gap-3 px-3 py-2"
				} ${
					isActive
						? "bg-amber-50/70 text-stone-900 font-semibold"
						: "text-stone-600 font-medium hover:bg-stone-100/80 hover:text-stone-900"
				}`}
			>
				{isActive && (
					<span
						aria-hidden="true"
						className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand_secondary"
					/>
				)}
				<Icon
					className={`w-[18px] h-[18px] shrink-0 transition-colors ${
						isActive
							? "text-brand_secondary"
							: "text-stone-400 group-hover:text-stone-700"
					}`}
				/>
				{!isCollapsed && (
					<>
						<span className="flex-1 truncate">{item.label}</span>
						{typeof item.badge === "number" && item.badge > 0 && (
							<span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-brand_secondary text-white text-xs font-semibold tabular-nums">
								{item.badge > 99 ? "99+" : item.badge}
							</span>
						)}
					</>
				)}
				{isCollapsed && typeof item.badge === "number" && item.badge > 0 && (
					<span
						aria-label={`${item.badge} unread`}
						className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-brand_secondary ring-2 ring-white"
					/>
				)}
			</Link>
		);
	};

	const renderSidebarContent = (isCollapsed: boolean, isMobile = false) => {
		const closeIfMobile = isMobile ? () => setMobileOpen(false) : undefined;
		const displayName = user?.name || user?.email?.split("@")[0] || "Account";
		const initials = getInitials(user?.name, user?.email);

		return (
			<div className="flex flex-col flex-1 min-h-0">
				{/* Sidebar Header */}
				<div
					className={`flex items-center border-b border-stone-200 shrink-0 ${
						isCollapsed ? "justify-center px-2 h-16" : "justify-between gap-2 px-4 h-16"
					}`}
				>
					{!isCollapsed && (
						<Link
							href={homeHref}
							onClick={closeIfMobile}
							className="min-w-0 flex-1 group"
						>
							<div className="text-base font-semibold text-stone-900 tracking-tight truncate group-hover:text-brand_secondary transition-colors">
								{title}
							</div>
							{subtitle && (
								<div className="text-sm text-stone-500 truncate leading-tight">
									{subtitle}
								</div>
							)}
						</Link>
					)}

					{isMobile ? (
						<button
							type="button"
							onClick={() => setMobileOpen(false)}
							aria-label="Close navigation menu"
							className="p-2 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors shrink-0"
						>
							<X className="w-5 h-5" />
						</button>
					) : (
						<button
							type="button"
							onClick={toggleCollapsed}
							aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
							title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
							className="p-1.5 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors shrink-0"
						>
							{isCollapsed ? (
								<PanelLeftOpen className="w-5 h-5" />
							) : (
								<PanelLeftClose className="w-5 h-5" />
							)}
						</button>
					)}
				</div>

				{/* Scrollable Navigation */}
				<nav
					aria-label={title}
					className={`flex-1 overflow-y-auto py-4 space-y-4 ${
						isCollapsed ? "px-2" : "px-3"
					}`}
				>
					{/* Top-level quick links (e.g. Overview) */}
					{topLinks.length > 0 && (
						<div className="space-y-0.5">
							{topLinks.map((item) =>
								renderNavItem(item, { isCollapsed, onNavigate: closeIfMobile }),
							)}
						</div>
					)}

					{/* Navigation Groups */}
					{groups.map((group, groupIndex) => {
						if (group.items.length === 0) return null;

						// Collapsible category group (admin/staff dashboard)
						if (group.collapsible) {
							const GroupIcon = group.icon;
							const isExpanded = expandedGroups.has(group.id);
							const hasActiveChild = group.items.some((item) => item.active);

							if (isCollapsed) {
								return (
									<div key={group.id} className="space-y-0.5">
										<button
											type="button"
											onClick={() => handleCollapsedCategoryClick(group.id)}
											title={group.title}
											aria-label={`Open ${group.title}`}
											className={`w-full relative flex items-center justify-center py-2.5 rounded-md transition-colors duration-150 ${
												hasActiveChild
													? "bg-amber-50/70 text-brand_secondary"
													: "text-stone-500 hover:bg-stone-100/80 hover:text-stone-900"
											}`}
										>
											{hasActiveChild && (
												<span
													aria-hidden="true"
													className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand_secondary"
												/>
											)}
											{GroupIcon && <GroupIcon className="w-[18px] h-[18px] shrink-0" />}
										</button>
									</div>
								);
							}

							return (
								<div key={group.id} className="space-y-0.5">
									<button
										type="button"
										onClick={() => toggleGroup(group.id)}
										aria-expanded={isExpanded}
										className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors duration-150 ${
											hasActiveChild
												? "text-stone-900 font-semibold"
												: "text-stone-700 font-medium hover:bg-stone-100/80 hover:text-stone-900"
										}`}
									>
										{GroupIcon && (
											<GroupIcon
												className={`w-[18px] h-[18px] shrink-0 ${
													hasActiveChild ? "text-brand_secondary" : "text-stone-400"
												}`}
											/>
										)}
										<span className="flex-1 text-left truncate">{group.title}</span>
										<ChevronDown
											className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
												isExpanded ? "rotate-180" : ""
											}`}
										/>
									</button>

									{isExpanded && (
										<div className="ml-[21px] pl-2.5 border-l border-stone-200 space-y-0.5 py-0.5">
											{group.items.map((item) =>
												renderNavItem(item, {
													isCollapsed: false,
													nested: true,
													onNavigate: closeIfMobile,
												}),
											)}
										</div>
									)}
								</div>
							);
						}

						// Flat titled section group (member/profile portal)
						return (
							<div
								key={group.id}
								className={
									isCollapsed && groupIndex > 0
										? "pt-3 border-t border-stone-200/80 space-y-0.5"
										: "space-y-0.5"
								}
							>
								{!isCollapsed && group.title && (
									<div className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
										{group.title}
									</div>
								)}
								{group.items.map((item) =>
									renderNavItem(item, { isCollapsed, onNavigate: closeIfMobile }),
								)}
							</div>
						);
					})}
				</nav>

				{/* Sidebar Footer */}
				<div className="shrink-0 border-t border-stone-200 bg-stone-50/60 p-3 space-y-2">
					{footerLink && (() => {
						const FooterIcon = footerLink.icon;
						return (
							<Link
								href={footerLink.href}
								onClick={closeIfMobile}
								title={isCollapsed ? footerLink.label : undefined}
								className={`flex items-center rounded-md text-sm font-medium text-stone-600 hover:bg-stone-200/60 hover:text-stone-900 transition-colors ${
									isCollapsed ? "justify-center py-2" : "gap-3 px-3 py-2"
								}`}
							>
								<FooterIcon className="w-[18px] h-[18px] shrink-0 text-stone-500" />
								{!isCollapsed && <span className="truncate">{footerLink.label}</span>}
							</Link>
						);
					})()}

					{user && (
						<div
							className={`flex items-center ${
								isCollapsed ? "flex-col gap-2 py-1" : "gap-2.5 px-2 py-1.5"
							}`}
						>
							<div className="w-9 h-9 rounded-full bg-stone-200 text-stone-700 font-semibold text-sm flex items-center justify-center shrink-0 overflow-hidden border border-stone-300/70">
								{user.image ? (
									<Image
										src={user.image}
										alt={displayName}
										width={36}
										height={36}
										className="w-full h-full object-cover"
									/>
								) : (
									initials
								)}
							</div>

							{!isCollapsed && (
								<div className="min-w-0 flex-1">
									<div className="text-sm font-semibold text-stone-900 truncate">
										{displayName}
									</div>
									{user.roleLabel && (
										<div className="text-xs text-stone-500 truncate">
											{user.roleLabel}
										</div>
									)}
								</div>
							)}

							<button
								type="button"
								onClick={() => completeSignOut("/", () => closeIfMobile?.())}
								aria-label="Sign out"
								title="Sign out"
								className="p-2 rounded-md text-stone-500 hover:text-brand_secondary hover:bg-red-50 transition-colors shrink-0"
							>
								<LogOut className="w-4 h-4" />
							</button>
						</div>
					)}
				</div>
			</div>
		);
	};

	return (
		<div className="w-full flex flex-col md:flex-row min-h-[calc(100vh-6.75rem)] md:min-h-[calc(100vh-8.75rem)] bg-stone-50/70">
			{/* Mobile Top Toolbar */}
			<div className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 h-12 bg-white border-b border-stone-200 shrink-0">
				<div className="flex items-center gap-3 min-w-0">
					<button
						type="button"
						onClick={() => setMobileOpen(true)}
						aria-label="Open navigation menu"
						aria-expanded={mobileOpen}
						className="p-1.5 -ml-1.5 rounded-md text-stone-700 hover:bg-stone-100 transition-colors shrink-0"
					>
						<Menu className="w-5 h-5" />
					</button>
					<div className="min-w-0 flex items-center gap-2">
						<span className="text-base font-semibold text-stone-900 truncate">
							{title}
						</span>
						{mobileSectionLabel && (
							<>
								<span aria-hidden="true" className="text-stone-300">/</span>
								<span className="text-sm text-stone-500 truncate">
									{mobileSectionLabel}
								</span>
							</>
						)}
					</div>
				</div>
			</div>

			{/* Mobile Slide-Over Drawer (left edge, standard dashboard pattern) */}
			{mobileOpen && (
				<div className="md:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label={title}>
					<div
						className="fixed inset-0 bg-stone-900/40 backdrop-blur-[1px]"
						onClick={() => setMobileOpen(false)}
						aria-hidden="true"
					/>
					<aside className="relative z-[60] w-[280px] max-w-[85vw] h-full bg-white border-r border-stone-200 shadow-xl flex flex-col">
						{renderSidebarContent(false, true)}
					</aside>
				</div>
			)}

			{/* Desktop Edge-to-Edge Sidebar */}
			<aside
				className={`hidden md:block shrink-0 bg-white border-r border-stone-200 transition-[width] duration-200 ease-in-out ${
					collapsed ? "w-[72px]" : "w-64"
				}`}
			>
				<div className="sticky top-0 flex flex-col min-h-[calc(100vh-8.75rem)] max-h-screen">
					{renderSidebarContent(collapsed, false)}
				</div>
			</aside>

			{/* Main Content Area */}
			<main className={`flex-1 min-w-0 p-4 sm:p-6 lg:p-8 ${mainClassName}`}>
				{children}
			</main>
		</div>
	);
}
