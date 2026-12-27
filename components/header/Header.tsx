"use client";

import { Suspense } from "react";
import HeaderScrollWrapper from "@/components/header/HeaderScrollWrapper";
import TopBar, { type TopBarSettings } from "@/components/header/TopBar";
import MainHeader from "@/components/header/MainHeader";

export default function Header({ initialSettings }: { initialSettings?: TopBarSettings[] }) {
	return (
		<HeaderScrollWrapper>
			<Suspense fallback={null}>
				<TopBar initialSettings={initialSettings} />
			</Suspense>
			<Suspense fallback={null}>
				<MainHeader />
			</Suspense>
		</HeaderScrollWrapper>
	);
}
