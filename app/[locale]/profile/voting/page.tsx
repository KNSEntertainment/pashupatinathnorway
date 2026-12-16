"use client";

import { Suspense } from "react";
import ElectionVotingPortal from "@/components/voting/ElectionVotingPortal";
import UniversalLoader from "@/components/ui/UniversalLoader";

export default function MemberVotingPage() {
	return (
		<Suspense
			fallback={
				<div className="min-h-[50vh] flex items-center justify-center">
					<UniversalLoader text="Loading voting portal..." />
				</div>
			}
		>
			<ElectionVotingPortal mode="profile" />
		</Suspense>
	);
}
