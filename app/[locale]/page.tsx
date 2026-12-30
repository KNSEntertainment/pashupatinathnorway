import { Metadata } from "next";
import dynamic from "next/dynamic";
import Hero from "@/components/Hero";
// import DemoBookingSection from "@/components/DemoBookingSection";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { getSettings } from "@/lib/data/settings";
import { resolveYouTubeChannelUrl, type SocialSettingsInput } from "@/lib/socialLinks";

// Dynamic imports for non-critical components with loading states
const NoticesPreview = dynamic(() => import("@/components/NoticesPreview"), {
	loading: () => (
		<div className="py-14 flex items-center justify-center">
			<UniversalLoader size="md" variant="pulse" text="Loading notices..." />
		</div>
	),
});

const AboutPreview = dynamic(() => import("@/components/AboutPreview"), {
	loading: () => (
		<div className="min-h-screen py-20 flex items-center justify-center">
			<UniversalLoader size="md" variant="pulse" text="Loading about section..." />
		</div>
	),
});

const EventsTimeline = dynamic(() => import("@/components/EventsTimeline"), {
	loading: () => (
		<div className="py-20 flex items-center justify-center">
			<UniversalLoader size="md" variant="dots" text="Loading events..." />
		</div>
	),
});

const NewsletterSection = dynamic(() => import("@/components/NewsletterSection"), {
	loading: () => (
		<div className="py-20 flex items-center justify-center">
			<UniversalLoader size="md" variant="pulse" text="Loading newsletter..." />
		</div>
	),
});

const VideoGuidesSection = dynamic(() => import("@/components/VideoGuidesSection"), {
	loading: () => (
		<div className="py-16 flex items-center justify-center">
			<UniversalLoader size="md" variant="pulse" text="Loading video guides..." />
		</div>
	),
});

export const metadata: Metadata = {
	title: "Home | Pashupatinath Norway Temple",
	description: "Welcome to Pashupatinath Norway Temple. Explore our latest news, events, and gallery showcasing our vibrant community.",
	openGraph: {
		title: "Home | Pashupatinath Norway Temple",
		description: "Welcome to Pashupatinath Norway Temple. Explore our latest news, events, and gallery showcasing our vibrant community.",
		url: "/",
		siteName: "Pashupatinath Norway Temple",
		type: "website",
	},
};

export default async function LandingPage() {
	const settings = (await getSettings()) as SocialSettingsInput[];
	const youtubeChannelUrl = resolveYouTubeChannelUrl(settings[0]);

	return (
		<main>
			{/* Hero Section - Critical, loaded immediately */}
			<Hero />

			{/* Events Timeline Section */}
			<EventsTimeline />
			{/* Demo Pujari & Hall Booking Form */}
			{/* <DemoBookingSection /> */}

			{/* Latest 3 Notices Section */}
			<NoticesPreview />

			{/* About Section with Statistics */}
			{/* <About /> */}

			{/* About Preview Section */}
			<AboutPreview />

			{/* Helpful Video Guides / FAQ Tutorials Section */}
			<VideoGuidesSection youtubeChannelUrl={youtubeChannelUrl} />

			{/* Featured News/Updates Section */}
			{/* <Blogs /> */}

			{/* Newsletter Subscription Section */}
			<NewsletterSection />
		</main>
	);
}
