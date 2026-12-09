import OfflineFallbackClient from "@/components/pwa/OfflineFallbackClient";

export const metadata = {
	title: "Offline | Pashupatinath Norway Temple",
	description: "Offline quick access and saved Member ID card for Pashupatinath Norway Temple.",
};

export default function OfflinePage() {
	return <OfflineFallbackClient />;
}
