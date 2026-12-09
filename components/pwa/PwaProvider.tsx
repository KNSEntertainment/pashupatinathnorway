"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
	isOnline: boolean;
	isStandalone: boolean;
	isIos: boolean;
	canInstall: boolean;
	isBannerDismissed: boolean;
	dismissBanner: () => void;
	promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

const PwaContext = createContext<PwaContextValue>({
	isOnline: true,
	isStandalone: false,
	isIos: false,
	canInstall: false,
	isBannerDismissed: false,
	dismissBanner: () => {},
	promptInstall: async () => "unavailable",
});

const INSTALL_DISMISSED_KEY = "pn_pwa_install_dismissed_v1";

export function PwaProvider({ children }: { children: React.ReactNode }) {
	const [isOnline, setIsOnline] = useState(true);
	const [isStandalone, setIsStandalone] = useState(false);
	const [isIos, setIsIos] = useState(false);
	const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
	const [isBannerDismissed, setIsBannerDismissed] = useState(true);

	useEffect(() => {
		if (typeof window === "undefined") return;

		// Online/offline tracking
		setIsOnline(navigator.onLine);
		const handleOnline = () => setIsOnline(true);
		const handleOffline = () => setIsOnline(false);
		window.addEventListener("online", handleOnline);
		window.addEventListener("offline", handleOffline);

		// Standalone & iOS detection
		const nav = window.navigator as Navigator & { standalone?: boolean };
		const standaloneMedia = window.matchMedia("(display-mode: standalone)");
		const updateStandalone = () => {
			setIsStandalone(Boolean(standaloneMedia.matches || nav.standalone));
		};
		updateStandalone();
		standaloneMedia.addEventListener?.("change", updateStandalone);

		const ua = navigator.userAgent || "";
		const iosDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
		setIsIos(iosDevice);

		// Check install banner dismissal
		try {
			setIsBannerDismissed(window.localStorage.getItem(INSTALL_DISMISSED_KEY) === "1");
		} catch {
			setIsBannerDismissed(false);
		}

		// Capture native install prompt (Chrome/Edge/Android)
		const handleBeforeInstallPrompt = (event: Event) => {
			event.preventDefault();
			setDeferredPrompt(event as BeforeInstallPromptEvent);
		};
		const handleAppInstalled = () => {
			setDeferredPrompt(null);
			setIsStandalone(true);
		};

		window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
		window.addEventListener("appinstalled", handleAppInstalled);

		// Register Service Worker
		if ("serviceWorker" in navigator) {
			navigator.serviceWorker
				.register("/sw.js", { scope: "/" })
				.catch((error) => {
					console.error("Service worker registration failed:", error);
				});
		}

		return () => {
			window.removeEventListener("online", handleOnline);
			window.removeEventListener("offline", handleOffline);
			standaloneMedia.removeEventListener?.("change", updateStandalone);
			window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
			window.removeEventListener("appinstalled", handleAppInstalled);
		};
	}, []);

	const dismissBanner = useCallback(() => {
		setIsBannerDismissed(true);
		try {
			window.localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
		} catch {
			// Ignore storage errors
		}
	}, []);

	const promptInstall = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
		if (!deferredPrompt) return "unavailable";
		await deferredPrompt.prompt();
		const { outcome } = await deferredPrompt.userChoice;
		if (outcome === "accepted") {
			setDeferredPrompt(null);
		}
		return outcome;
	}, [deferredPrompt]);

	const value = useMemo<PwaContextValue>(
		() => ({
			isOnline,
			isStandalone,
			isIos,
			canInstall: Boolean(deferredPrompt),
			isBannerDismissed,
			dismissBanner,
			promptInstall,
		}),
		[isOnline, isStandalone, isIos, deferredPrompt, isBannerDismissed, dismissBanner, promptInstall],
	);

	return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa() {
	return useContext(PwaContext);
}
