const CACHE_NAME = "pn-pwa-v1";

const PRECACHE_URLS = [
	"/en/offline",
	"/no/offline",
	"/ne/offline",
	"/temple-loader.svg",
	"/pashupatinath.png",
	"/android-chrome-192x192.png",
	"/android-chrome-512x512.png",
	"/apple-touch-icon.png",
];

// Public, non-sensitive routes safe to cache on visit for offline fallback
const CACHEABLE_PAGE_PATTERNS = [
	/^\/(en|no|ne)\/quick\/?$/,
	/^\/(en|no|ne)\/offline\/?$/,
	/^\/(en|no|ne)\/notices\/?$/,
	/^\/(en|no|ne)\/events\/?$/,
	/^\/(en|no|ne)\/festivals\/?$/,
	/^\/(en|no|ne)\/rituals\/?$/,
];

function isLocalhost(hostname) {
	return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function getLocaleFromPath(pathname) {
	const match = pathname.match(/^\/(en|no|ne)(?:\/|$)/);
	return match ? match[1] : "en";
}

function shouldNeverCache(url) {
	const { pathname } = url;
	if (pathname.startsWith("/api/")) return true;
	if (/^\/(en|no|ne)\/(dashboard|profile|checkout|demo-booking|login|set-password|reset-password)/.test(pathname)) {
		return true;
	}
	if (pathname.includes("webpack-hmr") || pathname.includes("__nextjs")) return true;
	return false;
}

function isCacheablePublicPage(pathname) {
	return CACHEABLE_PAGE_PATTERNS.some((pattern) => pattern.test(pathname));
}

function isStaticAsset(pathname) {
	return (
		pathname.startsWith("/_next/static/") ||
		pathname.startsWith("/images/") ||
		pathname === "/temple-loader.svg" ||
		pathname === "/pashupatinath.png" ||
		pathname === "/android-chrome-192x192.png" ||
		pathname === "/android-chrome-512x512.png" ||
		pathname === "/apple-touch-icon.png" ||
		pathname === "/favicon.ico"
	);
}

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE_NAME)
			.then((cache) =>
				Promise.allSettled(
					PRECACHE_URLS.map((url) =>
						fetch(url, { cache: "reload" })
							.then((res) => (res.ok ? cache.put(url, res) : undefined))
							.catch(() => undefined)
					)
				)
			)
			.then(() => self.skipWaiting())
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener("fetch", (event) => {
	const { request } = event;

	if (request.method !== "GET") return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (shouldNeverCache(url)) return;

	// In local development, avoid caching /_next/static chunks so HMR/rebuilds stay fresh
	if (isStaticAsset(url.pathname)) {
		if (isLocalhost(url.hostname) && url.pathname.startsWith("/_next/static/")) {
			return;
		}
		event.respondWith(
			caches.match(request).then((cached) => {
				if (cached) return cached;
				return fetch(request).then((response) => {
					if (response && response.ok && response.type === "basic") {
						const copy = response.clone();
						caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
					}
					return response;
				});
			})
		);
		return;
	}

	// Navigation requests: Network-First, fall back to cached public page or locale offline screen
	if (request.mode === "navigate") {
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response && response.ok && isCacheablePublicPage(url.pathname)) {
						const copy = response.clone();
						caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
					}
					return response;
				})
				.catch(async () => {
					const cachedPage = await caches.match(request);
					if (cachedPage) return cachedPage;
					const locale = getLocaleFromPath(url.pathname);
					const offlinePage = await caches.match(`/${locale}/offline`);
					if (offlinePage) return offlinePage;
					return new Response("Offline — please check your internet connection.", {
						status: 503,
						headers: { "Content-Type": "text/plain; charset=utf-8" },
					});
				})
		);
	}
});
