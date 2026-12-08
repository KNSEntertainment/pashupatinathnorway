"use client";
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import AnalyticsDashboard from "@/components/dashboard/AnalyticsDashboard";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import { getDashboardLandingPath, hasAdminAccess, isDashboardStaff } from "@/lib/roles";

export default function DashboardPage() {
	const { data: session } = useSession();
	const router = useRouter();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const role = session?.user?.role;
	const isScopedStaff = Boolean(session && !hasAdminAccess(role) && isDashboardStaff(role));

	useEffect(() => {
		if (isScopedStaff) {
			router.replace(getDashboardLandingPath(role, locale));
		}
	}, [isScopedStaff, role, locale, router]);

	if (isScopedStaff) {
		return null;
	}

	// Only show analytics to admin-level dashboard users (admin and post)
	if (!session || !hasAdminAccess(role)) {
		return (
			<div className="flex items-center justify-center h-64">
				<div className="text-center">
					<h2 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h2>
					<p className="text-gray-600">This dashboard is only available to administrators.</p>
				</div>
			</div>
		);
	}

	return (
		<DashboardPageLayout
			title="Analytics Dashboard"
			description="Comprehensive overview of your organization's performance and metrics"
			icon="Activity"
		>
			<AnalyticsDashboard />
		</DashboardPageLayout>
	);
}
