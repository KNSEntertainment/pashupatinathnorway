"use client";
import AuthProvider from "@/context/AuthProvider";
import { PwaProvider } from "@/components/pwa/PwaProvider";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
	return (
		<AuthProvider>
			<PwaProvider>{children}</PwaProvider>
		</AuthProvider>
	);
}
