/**
 * Single Source of Truth for user roles, permissions, display metadata, and route access.
 */

export const USER_ROLES = ["admin", "post", "user"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SESSION_ROLES = ["admin", "post", "user", "member"] as const;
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
 * Full admins and Post users have dashboard/admin access.
 */
export function hasAdminAccess(role?: string | null): boolean {
	return getRoleConfig(role)?.hasAdminAccess ?? false;
}

/**
 * Only full "admin" users can access /dashboard/memberships and membership management APIs.
 */
export function canAccessMemberships(role?: string | null): boolean {
	return getRoleConfig(role)?.canAccessMemberships ?? false;
}

/**
 * Whether the user can enter the /dashboard layout (admin, post, or executive member).
 */
export function canAccessDashboard(role?: string | null, isExecutive: boolean = false): boolean {
	return hasAdminAccess(role) || isExecutive;
}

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
	if (menuRole === "member") return !hasAdminAccess(sessionRole);
	if (menuRole === "executive") return isExecutive;
	return false;
}

const RESTRICTED_MEMBERSHIP_DASHBOARD_PREFIXES = [
	"/dashboard/memberships",
	"/dashboard/brreg-verification",
	"/dashboard/bulk-upload",
];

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
	const isMembershipPath = RESTRICTED_MEMBERSHIP_DASHBOARD_PREFIXES.some(
		(prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
	);
	if (isMembershipPath) {
		return !canAccessMemberships(role);
	}
	return false;
}
