"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import SettingForm from "@/components/SettingForm";
import useFetchData from "@/hooks/useFetchData";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { getDashboardLandingPath } from "@/lib/roles";

export default function SettingsPage() {
	const { data: settings, error, loading } = useFetchData("/api/settings", "settings");
	const router = useRouter();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { data: session } = useSession();

	if (loading) return (
		<div className="flex items-center justify-center min-h-[60vh]">
			<UniversalLoader text="Loading..." />
		</div>
	);
	if (error) return <p>Error: {error}</p>;

	return (
		<div className="bg-white md:px-4 lg:px-6 rounded-lg shadow-lg max-w-6xl">
			<h2 className="text-lg font-bold text-gray-700 bg-brand_primary p-4 mb-4 text-center">Update Profile</h2>
			<SettingForm fetchSettings={settings} settingdata={settings} onClose={() => router.push(getDashboardLandingPath(session?.user?.role, locale))} />
		</div>
	);
}
