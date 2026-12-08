"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import { canAccessMemberships } from "@/lib/roles";

export default function BrregVerificationRedirectPage() {
	const router = useRouter();
	const { data: session, status } = useSession();

	useEffect(() => {
		if (status === "loading") return;
		if (canAccessMemberships(session?.user?.role)) {
			router.replace("/dashboard/memberships?tab=brreg");
		} else {
			router.replace("/dashboard");
		}
	}, [router, session?.user?.role, status]);

	return null;
}
