"use client";

import React from "react";
import { usePwa } from "@/components/pwa/PwaProvider";

export default function StandaloneFooterGuard({ children }: { children: React.ReactNode }) {
	const { isStandalone } = usePwa();

	if (isStandalone) {
		return null;
	}

	return <>{children}</>;
}
