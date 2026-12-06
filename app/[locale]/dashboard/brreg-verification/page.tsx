"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

export default function BrregVerificationRedirectPage() {
	const router = useRouter();

	useEffect(() => {
		router.replace("/dashboard/memberships?tab=brreg");
	}, [router]);

	return null;
}
