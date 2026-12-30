import assert from "node:assert/strict";
import {
	USER_ROLES,
	USER_ROLE_OPTIONS,
	canAccessAttendance,
	canAccessBookingsAndPujaris,
	canAccessCommunication,
	canAccessDashboard,
	canAccessDashboardMenuItem,
	canAccessDashboardMenuRole,
	canAccessFinancials,
	canAccessMemberships,
	canAccessWebContent,
	getDashboardLandingPath,
	getRoleBadgeClass,
	getRoleLabel,
	hasAdminAccess,
	isDashboardStaff,
	isRestrictedDashboardPath,
	isValidUserRole,
	normalizeUserRole,
} from "./roles";

export function runRoleUnitTests(): void {
	// 1. Single source of truth roles and options
	assert.deepEqual(USER_ROLES, ["admin", "post", "treasurer", "web_update", "user"]);
	assert.deepEqual(
		USER_ROLE_OPTIONS.map((o) => o.value),
		["admin", "post", "treasurer", "web_update", "user"],
	);
	assert.equal(USER_ROLE_OPTIONS.find((o) => o.value === "post")?.label, "Post");
	assert.equal(USER_ROLE_OPTIONS.find((o) => o.value === "treasurer")?.label, "Treasurer");
	assert.equal(USER_ROLE_OPTIONS.find((o) => o.value === "web_update")?.label, "Web Update");

	// 2. Normalization and validation
	assert.equal(normalizeUserRole("Post"), "post");
	assert.equal(normalizeUserRole(" ADMIN "), "admin");
	assert.equal(normalizeUserRole("Treasurer"), "treasurer");
	assert.equal(normalizeUserRole("WEB_UPDATE"), "web_update");
	assert.equal(normalizeUserRole("user"), "user");
	assert.equal(normalizeUserRole("unknown"), null);
	assert.equal(isValidUserRole("post"), true);
	assert.equal(isValidUserRole("treasurer"), true);
	assert.equal(isValidUserRole("web_update"), true);
	assert.equal(isValidUserRole("member"), false);

	// 3. Labels and badge classes
	assert.equal(getRoleLabel("post"), "Post");
	assert.equal(getRoleLabel("admin"), "Admin");
	assert.equal(getRoleLabel("treasurer"), "Treasurer");
	assert.equal(getRoleLabel("web_update"), "Web Update");
	assert.equal(getRoleLabel("user"), "User");
	assert.ok(getRoleBadgeClass("post").includes("amber"));
	assert.ok(getRoleBadgeClass("treasurer").includes("emerald"));
	assert.ok(getRoleBadgeClass("web_update").includes("indigo"));

	// 4. Admin vs scoped staff permissions
	assert.equal(hasAdminAccess("admin"), true);
	assert.equal(hasAdminAccess("post"), true);
	assert.equal(hasAdminAccess("treasurer"), false);
	assert.equal(hasAdminAccess("web_update"), false);
	assert.equal(hasAdminAccess("user"), false);
	assert.equal(hasAdminAccess("member"), false);

	assert.equal(isDashboardStaff("admin"), true);
	assert.equal(isDashboardStaff("post"), true);
	assert.equal(isDashboardStaff("treasurer"), true);
	assert.equal(isDashboardStaff("web_update"), true);
	assert.equal(isDashboardStaff("user"), false);
	assert.equal(isDashboardStaff("member"), false);

	// Scoped capabilities
	assert.equal(canAccessFinancials("treasurer"), true);
	assert.equal(canAccessBookingsAndPujaris("treasurer"), true);
	assert.equal(canAccessCommunication("treasurer"), true);
	assert.equal(canAccessWebContent("treasurer"), false);

	assert.equal(canAccessWebContent("web_update"), true);
	assert.equal(canAccessFinancials("web_update"), false);
	assert.equal(canAccessBookingsAndPujaris("web_update"), false);
	assert.equal(canAccessCommunication("web_update"), false);

	assert.equal(canAccessAttendance("admin"), true);
	assert.equal(canAccessAttendance("post"), true);
	assert.equal(canAccessAttendance("treasurer"), true);
	assert.equal(canAccessAttendance("web_update"), true);
	assert.equal(canAccessAttendance("user"), false);
	assert.equal(canAccessAttendance("member"), false);

	// Only full admin can access /dashboard/memberships
	assert.equal(canAccessMemberships("admin"), true);
	assert.equal(canAccessMemberships("post"), false);
	assert.equal(canAccessMemberships("treasurer"), false);
	assert.equal(canAccessMemberships("web_update"), false);
	assert.equal(canAccessMemberships("user"), false);
	assert.equal(canAccessMemberships("member"), false);

	// 5. Dashboard layout access and landing paths
	assert.equal(canAccessDashboard("admin", false), true);
	assert.equal(canAccessDashboard("post", false), true);
	assert.equal(canAccessDashboard("treasurer", false), true);
	assert.equal(canAccessDashboard("web_update", false), true);
	assert.equal(canAccessDashboard("user", false), false);
	assert.equal(canAccessDashboard("member", true), true);

	assert.equal(getDashboardLandingPath("admin", "en"), "/en/dashboard");
	assert.equal(getDashboardLandingPath("treasurer", "no"), "/no/dashboard/financial-dashboard");
	assert.equal(getDashboardLandingPath("web_update", "en"), "/en/dashboard/hero");

	// 6. Menu item visibility
	assert.equal(canAccessDashboardMenuRole("admin", "admin_only", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "admin_only", false), false);
	assert.equal(canAccessDashboardMenuRole("post", "admin", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "both", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "member", false), false);
	assert.equal(canAccessDashboardMenuRole("user", "admin", false), false);

	// Treasurer menu visibility
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "financials" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "financials", itemId: "income" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "booking", itemId: "bookings" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "communication", itemId: "broadcast" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "communication", itemId: "messages", menuRole: "member" }), false);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "system", itemId: "settings" }), false);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "content" }), false);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "events" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "events", itemId: "attendance" }), true);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "events", itemId: "events" }), false);
	assert.equal(canAccessDashboardMenuItem("treasurer", { categoryId: "membership" }), false);

	// Web Update menu visibility
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "content", itemId: "hero" }), true);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "content", itemId: "video-guides" }), true);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "events", itemId: "festivals" }), true);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "events", itemId: "attendance" }), true);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "system", itemId: "settings" }), true);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "system", itemId: "audit-logs" }), false);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "financials" }), false);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "booking" }), false);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "communication" }), false);
	assert.equal(canAccessDashboardMenuItem("web_update", { categoryId: "membership" }), false);

	// 7. Restricted dashboard paths
	assert.equal(isRestrictedDashboardPath("/en/dashboard/memberships", "post"), true);
	assert.equal(isRestrictedDashboardPath("/no/dashboard/memberships", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/brreg-verification", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/bulk-upload", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/voting", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/voting", "admin"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/email-templates", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/email-templates", "treasurer"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/email-templates", "web_update"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/email-templates", "admin"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/users", "post"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/events", "post"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/memberships", "admin"), false);

	assert.equal(isRestrictedDashboardPath("/en/dashboard/financial-dashboard", "treasurer"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/donations/bulk-upload", "treasurer"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/bookings", "treasurer"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/attendance", "treasurer"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/broadcast/123", "treasurer"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/settings", "treasurer"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/users", "treasurer"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/hero", "treasurer"), true);

	assert.equal(isRestrictedDashboardPath("/en/dashboard/hero", "web_update"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/video-guides", "web_update"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/events", "web_update"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/attendance", "web_update"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/settings", "web_update"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/audit-logs", "web_update"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/income", "web_update"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/users", "web_update"), true);
}
