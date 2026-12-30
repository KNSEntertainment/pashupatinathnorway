/**
 * Single Source of Truth for user roles, permissions, display metadata, and route access.
 */

export const USER_ROLES = ["admin", "post", "treasurer", "web_update", "user"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SESSION_ROLES = ["admin", "post", "treasurer", "web_update", "user", "member"] as const;
export type SessionRole = (typeof SESSION_ROLES)[number];

export type DashboardMenuRole = "admin" | "admin_only" | "member" | "both" | "executive";

export interface RoleMetadata {
	value: SessionRole;
	label: string;
	badgeClass: string;
	/** Can access the admin dashboard (/dashboard) and general admin features */
	hasAdminAccess: boolean;
	/** Can access /dashboard/memberships and membership management APIs */
	canAccessMemberships: boolean;
}

export const ROLE_CONFIG: Record<SessionRole, RoleMetadata> = {
	admin: {
		value: "admin",
		label: "Admin",
		badgeClass: "bg-red-100 text-brand_secondary",
		hasAdminAccess: true,
		canAccessMemberships: true,
	},
	post: {
		value: "post",
		label: "Post",
		badgeClass: "bg-amber-100 text-amber-800",
		hasAdminAccess: true,
		canAccessMemberships: false,
	},
	treasurer: {
		value: "treasurer",
		label: "Treasurer",
		badgeClass: "bg-emerald-100 text-emerald-800",
		hasAdminAccess: false,
		canAccessMemberships: false,
	},
	web_update: {
		value: "web_update",
		label: "Web Update",
		badgeClass: "bg-indigo-100 text-indigo-800",
		hasAdminAccess: false,
		canAccessMemberships: false,
	},
	user: {
		value: "user",
		label: "User",
		badgeClass: "bg-blue-100 text-blue-700",
		hasAdminAccess: false,
		canAccessMemberships: false,
	},
	member: {
		value: "member",
		label: "Member",
		badgeClass: "bg-blue-100 text-blue-700",
		hasAdminAccess: false,
		canAccessMemberships: false,
	},
};

export const USER_ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = USER_ROLES.map((role) => ({
	value: role,
	label: ROLE_CONFIG[role].label,
}));

export const DEFAULT_ROLE_BADGE_CLASS = "bg-gray-100 text-gray-700";

export function normalizeUserRole(value: unknown): UserRole | null {
	if (typeof value !== "string") return null;
	const trimmed = value.trim().toLowerCase();
	const matched = USER_ROLES.find((r) => r === trimmed);
	return matched ?? null;
}

export function normalizeSessionRole(value: unknown): SessionRole | null {
	if (typeof value !== "string") return null;
	const trimmed = value.trim().toLowerCase();
	const matched = SESSION_ROLES.find((r) => r === trimmed);
	return matched ?? null;
}

export function isValidUserRole(value: unknown): value is UserRole {
	return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export function getRoleConfig(role?: string | null): RoleMetadata | null {
	const normalized = normalizeSessionRole(role);
	return normalized ? ROLE_CONFIG[normalized] : null;
}

export function getRoleLabel(role?: string | null): string {
	const config = getRoleConfig(role);
	if (config) return config.label;
	if (!role || typeof role !== "string") return "User";
	return role.charAt(0).toUpperCase() + role.slice(1);
}

export function getRoleBadgeClass(role?: string | null): string {
	return getRoleConfig(role)?.badgeClass ?? DEFAULT_ROLE_BADGE_CLASS;
}

/**
 * Full admins and Post users have general dashboard/admin access.
 */
export function hasAdminAccess(role?: string | null): boolean {
	return getRoleConfig(role)?.hasAdminAccess ?? false;
}

/**
 * Staff roles that log into the dashboard (admin, post, treasurer, web_update).
 */
export function isDashboardStaff(role?: string | null): boolean {
	const normalized = normalizeSessionRole(role);
	return normalized === "admin" || normalized === "post" || normalized === "treasurer" || normalized === "web_update";
}

/**
 * Default landing path inside /dashboard for a given role.
 */
export function getDashboardLandingPath(role?: string | null, locale: string = "en"): string {
	const normalized = normalizeSessionRole(role);
	if (normalized === "treasurer") return `/${locale}/dashboard/financial-dashboard`;
	if (normalized === "web_update") return `/${locale}/dashboard/hero`;
	return `/${locale}/dashboard`;
}

export function canAccessFinancials(role?: string | null): boolean {
	return hasAdminAccess(role) || normalizeSessionRole(role) === "treasurer";
}

export function canAccessBookingsAndPujaris(role?: string | null): boolean {
	return hasAdminAccess(role) || normalizeSessionRole(role) === "treasurer";
}

export function canAccessCommunication(role?: string | null): boolean {
	return hasAdminAccess(role) || normalizeSessionRole(role) === "treasurer";
}

export function canAccessWebContent(role?: string | null): boolean {
	return hasAdminAccess(role) || normalizeSessionRole(role) === "web_update";
}

/**
 * All dashboard staff roles (admin, post, treasurer, web_update) can take event attendance.
 */
export function canAccessAttendance(role?: string | null): boolean {
	return isDashboardStaff(role);
}

/**
 * Only full "admin" users can access /dashboard/memberships and membership management APIs.
 */
export function canAccessMemberships(role?: string | null): boolean {
	return getRoleConfig(role)?.canAccessMemberships ?? false;
}

/**
 * Whether the user can enter the /dashboard layout (admin, post, treasurer, web_update, or executive member).
 */
export function canAccessDashboard(role?: string | null, isExecutive: boolean = false): boolean {
	return isDashboardStaff(role) || isExecutive;
}

const TREASURER_ALLOWED_CATEGORY_IDS = new Set(["financials", "events", "booking", "communication"]);
const TREASURER_ALLOWED_ITEM_IDS = new Set([
	"financial-dashboard",
	"budget",
	"income",
	"expenses",
	"donations",
	"event-financial-dashboard",
	"tax-document",
	"attendance",
	"booking-management",
	"pujaris",
	"bookings",
	"inbox",
	"broadcast",
	"notices",
	"subscribers",
]);

const WEB_UPDATE_ALLOWED_CATEGORY_IDS = new Set(["content", "events", "communication", "system"]);
const WEB_UPDATE_ALLOWED_ITEM_IDS = new Set([
	"hero",
	"about-us",
	"mission-vision",
	"values",
	"publications",
	"video-guides",
	"products",
	"events",
	"attendance",
	"festivals",
	"rituals",
	"causes",
	"inbox",
	"settings",
]);

/**
 * Evaluates whether a DashboardMenuItems category or item should be visible.
 */
export function canAccessDashboardMenuRole(
	sessionRole?: string | null,
	menuRole?: DashboardMenuRole,
	isExecutive: boolean = false,
): boolean {
	if (!menuRole || menuRole === "both") return true;
	if (menuRole === "admin_only") return canAccessMemberships(sessionRole);
	if (menuRole === "admin") return hasAdminAccess(sessionRole);
	if (menuRole === "member") return !isDashboardStaff(sessionRole);
	if (menuRole === "executive") return isExecutive;
	return false;
}

/**
 * Evaluates category/item visibility in DashboardMenuItems considering scoped staff roles.
 */
export function canAccessDashboardMenuItem(
	sessionRole: string | null | undefined,
	{
		categoryId,
		itemId,
		menuRole,
		isExecutive = false,
	}: {
		categoryId: string;
		itemId?: string;
		menuRole?: DashboardMenuRole;
		isExecutive?: boolean;
	},
): boolean {
	const normalized = normalizeSessionRole(sessionRole);
	if (normalized === "treasurer") {
		if (!TREASURER_ALLOWED_CATEGORY_IDS.has(categoryId)) return false;
		if (itemId !== undefined) return TREASURER_ALLOWED_ITEM_IDS.has(itemId);
		return true;
	}
	if (normalized === "web_update") {
		if (!WEB_UPDATE_ALLOWED_CATEGORY_IDS.has(categoryId)) return false;
		if (itemId !== undefined) return WEB_UPDATE_ALLOWED_ITEM_IDS.has(itemId);
		return true;
	}
	return canAccessDashboardMenuRole(sessionRole, menuRole, isExecutive);
}

const RESTRICTED_MEMBERSHIP_DASHBOARD_PREFIXES = [
	"/dashboard/memberships",
	"/dashboard/brreg-verification",
	"/dashboard/bulk-upload",
	"/dashboard/voting",
	"/dashboard/email-templates",
];

const TREASURER_ALLOWED_DASHBOARD_PREFIXES = [
	"/dashboard/financial-dashboard",
	"/dashboard/budget",
	"/dashboard/income",
	"/dashboard/expenses",
	"/dashboard/donations",
	"/dashboard/event-financial-dashboard",
	"/dashboard/tax-document",
	"/dashboard/attendance",
	"/dashboard/booking-management",
	"/dashboard/pujaris",
	"/dashboard/bookings",
	"/dashboard/inbox",
	"/dashboard/broadcast",
	"/dashboard/notices",
	"/dashboard/subscribers",
];

const WEB_UPDATE_ALLOWED_DASHBOARD_PREFIXES = [
	"/dashboard/hero",
	"/dashboard/about-us",
	"/dashboard/mission-vision",
	"/dashboard/values",
	"/dashboard/publications",
	"/dashboard/video-guides",
	"/dashboard/products",
	"/dashboard/events",
	"/dashboard/attendance",
	"/dashboard/festivals",
	"/dashboard/rituals",
	"/dashboard/causes",
	"/dashboard/inbox",
	"/dashboard/settings",
];

function matchesPrefixList(normalizedPath: string, prefixes: string[]): boolean {
	return prefixes.some((prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`));
}

/**
 * Strips leading locale segment (e.g. /en, /no, /ne) so path checks work consistently across locales.
 */
export function stripLocalePrefix(pathname?: string | null): string {
	if (!pathname) return "";
	return pathname.replace(/^\/(en|no|ne)(?=\/|$)/, "") || "/";
}

/**
 * Returns true when the given dashboard path is restricted for the current role.
 */
export function isRestrictedDashboardPath(pathname?: string | null, role?: string | null): boolean {
	const normalized = stripLocalePrefix(pathname);
	const normalizedRole = normalizeSessionRole(role);

	if (normalizedRole === "treasurer") {
		if (normalized === "/dashboard") return false;
		return !matchesPrefixList(normalized, TREASURER_ALLOWED_DASHBOARD_PREFIXES);
	}

	if (normalizedRole === "web_update") {
		if (normalized === "/dashboard") return false;
		return !matchesPrefixList(normalized, WEB_UPDATE_ALLOWED_DASHBOARD_PREFIXES);
	}

	const isMembershipPath = matchesPrefixList(normalized, RESTRICTED_MEMBERSHIP_DASHBOARD_PREFIXES);
	if (isMembershipPath) {
		return !canAccessMemberships(role);
	}
	return false;
}
