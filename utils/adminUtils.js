/**
 * Admin utility functions for client-side access control
 */

import { useSession } from 'next-auth/react';
import { canAccessMemberships, hasAdminAccess } from '@/lib/roles';

/**
 * Check if the current user has admin-level dashboard access (admin or post)
 * @returns {boolean} True if user has admin access
 */
export function useIsAdmin() {
  const { data: session } = useSession();
  return hasAdminAccess(session?.user?.role);
}

/**
 * Check if the current user can access /dashboard/memberships (strict admin only)
 * @returns {boolean} True if user can access memberships
 */
export function useCanAccessMemberships() {
  const { data: session } = useSession();
  return canAccessMemberships(session?.user?.role);
}

/**
 * Check if a given user object has admin-level access (admin or post)
 * @param {Object} user - User object with role property
 * @returns {boolean} True if user has admin access
 */
export function isAdmin(user) {
  return hasAdminAccess(user?.role);
}

/**
 * Higher-order component that wraps content and only renders it for admins
 * @param {Object} props - Component props
 * @param {boolean} props.isAdmin - Whether current user is admin
 * @param {React.ReactNode} props.children - Content to render for admins
 * @param {React.ReactNode} props.fallback - Optional fallback content for non-admins
 * @returns {React.ReactNode} Rendered content
 */
export function AdminOnly({ isAdmin, children, fallback = null }) {
  return isAdmin ? children : fallback;
}

/**
 * Hook for admin-only content rendering
 * @returns {Object} Admin state and helper component
 */
export function useAdminContent() {
  const isAdmin = useIsAdmin();
  
  return {
    isAdmin,
    AdminOnly: ({ children, fallback = null }) => (
      <AdminOnly isAdmin={isAdmin}>
        {children}
      </AdminOnly>
    )
  };
}
