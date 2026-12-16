"use client";

import React from "react";
import { usePwa } from "@/components/pwa/PwaProvider";

export default function StandaloneFooterGuard({ children }: { children: React.ReactNode }) {
	const { isStandalone } = usePwa();

	if (isStandalone) {
		return <div aria-hidden="true" className="h-[calc(6.5rem+env(safe-area-inset-bottom))] md:hidden" />;
	}

	return <>{children}</>;
}
