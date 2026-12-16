"use client";

import React, { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import EventRegistrationsManager from "@/components/admin/EventRegistrationsManager";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { useActiveMenu } from "@/context/ActiveMenuContext";

function EventRegistrationsContent() {
	const searchParams = useSearchParams();
	const eventId = searchParams.get("eventId") || "";
	const { setActiveMenu } = useActiveMenu();

	useEffect(() => {
		setActiveMenu("event-registrations");
	}, [setActiveMenu]);

	return (
		<DashboardPageLayout
			title="Event Registrations"
			description="View registered attendees, member and guest details, payments, and export registration lists"
			icon="ClipboardList"
		>
			<EventRegistrationsManager initialEventId={eventId} />
		</DashboardPageLayout>
	);
}

export default function EventRegistrationsPage() {
	return (
		<Suspense
			fallback={
				<div className="min-h-screen flex items-center justify-center">
					<UniversalLoader text="Loading registrations..." />
				</div>
			}
		>
			<EventRegistrationsContent />
		</Suspense>
	);
}
