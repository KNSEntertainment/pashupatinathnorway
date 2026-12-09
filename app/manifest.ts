import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: "Pashupatinath Norway Temple",
		short_name: "Pashupatinath",
		description:
			"Quick access to Pashupatinath Norway Temple notices, Puja & hall bookings, Vipps/Stripe donations, events, and your Member ID card.",
		start_url: "/en/quick",
		scope: "/",
		display: "standalone",
		orientation: "portrait-primary",
		background_color: "#fafaf9",
		theme_color: "#CC0000",
		categories: ["lifestyle", "social"],
		icons: [
			{
				src: "/android-chrome-192x192.png",
				sizes: "192x192",
				type: "image/png",
				purpose: "any",
			},
			{
				src: "/android-chrome-512x512.png",
				sizes: "512x512",
				type: "image/png",
				purpose: "any",
			},
			{
				src: "/android-chrome-512x512.png",
				sizes: "512x512",
				type: "image/png",
				purpose: "maskable",
			},
			{
				src: "/apple-touch-icon.png",
				sizes: "180x180",
				type: "image/png",
			},
		],
		shortcuts: [
			{
				name: "Book Puja & Hall",
				short_name: "Book",
				description: "Book a Pujari, Temple Hall, or combined service",
				url: "/en/booking",
				icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192" }],
			},
			{
				name: "Donate",
				short_name: "Donate",
				description: "Support the temple via Vipps or card",
				url: "/en/donate",
				icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192" }],
			},
			{
				name: "Notices",
				short_name: "Notices",
				description: "View latest temple announcements",
				url: "/en/notices",
				icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192" }],
			},
			{
				name: "Member ID Card",
				short_name: "ID Card",
				description: "Open your Member ID card and QR code",
				url: "/en/quick#id-card",
				icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192" }],
			},
		],
	};
}
