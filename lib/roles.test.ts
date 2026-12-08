import assert from "node:assert/strict";
import {
	USER_ROLES,
	USER_ROLE_OPTIONS,
	canAccessDashboard,
	canAccessDashboardMenuRole,
	canAccessMemberships,
	getRoleBadgeClass,
	getRoleLabel,
	hasAdminAccess,
	isRestrictedDashboardPath,
	isValidUserRole,
	normalizeUserRole,
} from "./roles";

export function runRoleUnitTests(): void {
	// 1. Single source of truth roles and options
	assert.deepEqual(USER_ROLES, ["admin", "post", "user"]);
	assert.deepEqual(
		USER_ROLE_OPTIONS.map((o) => o.value),
		["admin", "post", "user"],
	);
	assert.equal(USER_ROLE_OPTIONS.find((o) => o.value === "post")?.label, "Post");

	// 2. Normalization and validation
	assert.equal(normalizeUserRole("Post"), "post");
	assert.equal(normalizeUserRole(" ADMIN "), "admin");
	assert.equal(normalizeUserRole("user"), "user");
	assert.equal(normalizeUserRole("unknown"), null);
	assert.equal(isValidUserRole("post"), true);
	assert.equal(isValidUserRole("member"), false);

	// 3. Labels and badge classes
	assert.equal(getRoleLabel("post"), "Post");
	assert.equal(getRoleLabel("admin"), "Admin");
	assert.equal(getRoleLabel("user"), "User");
	assert.ok(getRoleBadgeClass("post").includes("amber"));

	// 4. Admin vs Post permissions
	assert.equal(hasAdminAccess("admin"), true);
	assert.equal(hasAdminAccess("post"), true);
	assert.equal(hasAdminAccess("user"), false);
	assert.equal(hasAdminAccess("member"), false);

	// Only full admin can access /dashboard/memberships
	assert.equal(canAccessMemberships("admin"), true);
	assert.equal(canAccessMemberships("post"), false);
	assert.equal(canAccessMemberships("user"), false);
	assert.equal(canAccessMemberships("member"), false);

	// 5. Dashboard layout access
	assert.equal(canAccessDashboard("admin", false), true);
	assert.equal(canAccessDashboard("post", false), true);
	assert.equal(canAccessDashboard("user", false), false);
	assert.equal(canAccessDashboard("member", true), true);

	// 6. Menu item visibility
	assert.equal(canAccessDashboardMenuRole("admin", "admin_only", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "admin_only", false), false);
	assert.equal(canAccessDashboardMenuRole("post", "admin", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "both", false), true);
	assert.equal(canAccessDashboardMenuRole("post", "member", false), false);
	assert.equal(canAccessDashboardMenuRole("user", "admin", false), false);

	// 7. Restricted dashboard paths
	assert.equal(isRestrictedDashboardPath("/en/dashboard/memberships", "post"), true);
	assert.equal(isRestrictedDashboardPath("/no/dashboard/memberships", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/brreg-verification", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/bulk-upload", "post"), true);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/users", "post"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/events", "post"), false);
	assert.equal(isRestrictedDashboardPath("/en/dashboard/memberships", "admin"), false);
}
