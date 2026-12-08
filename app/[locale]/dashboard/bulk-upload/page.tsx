"use client";

import { useSession } from "next-auth/react";
import BulkMembershipUpload from '@/components/BulkMembershipUpload';
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import { canAccessMemberships } from "@/lib/roles";

export default function BulkUploadPage() {
  const { data: session, status } = useSession();

  if (status === "loading") return null;

  if (!canAccessMemberships(session?.user?.role)) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600">You do not have permission to access Bulk Membership Management.</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardPageLayout
      title="Bulk Membership Management"
      description="Upload multiple membership applications at once"
      icon="Upload"
    >
      <BulkMembershipUpload />
    </DashboardPageLayout>
  );
}
