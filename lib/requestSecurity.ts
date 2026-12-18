import { NextRequest, NextResponse } from "next/server";

/**
 * Extracts a normalized client IP address for rate limiting.
 */
export function getClientIp(request: NextRequest): string {
	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) {
		const first = forwarded.split(",")[0]?.trim();
		if (first) return first;
	}
	const realIp = request.headers.get("x-real-ip")?.trim();
	if (realIp) return realIp;
	return "unknown";
}

function getAllowedHosts(request: NextRequest): Set<string> {
	const hosts = new Set<string>();
	const headerHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
	if (headerHost) {
		hosts.add(headerHost.split(",")[0].trim().toLowerCase());
	}
	for (const envUrl of [process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_BASE_URL]) {
		if (!envUrl) continue;
		try {
			hosts.add(new URL(envUrl).host.toLowerCase());
		} catch {
			// Ignore malformed env URL
		}
	}
	return hosts;
}

/**
 * Enforces same-origin & JSON Content-Type on mutating API routes
 * to defend against cross-site request forgery (CSRF), including
 * cross-site form posts using text/plain.
 */
export function verifySameOriginMutation(
	request: NextRequest,
	options: { requireJsonContentType?: boolean } = {}
): NextResponse | null {
	const { requireJsonContentType = true } = options;

	if (requireJsonContentType) {
		const contentType = request.headers.get("content-type")?.toLowerCase() || "";
		if (!contentType.includes("application/json")) {
			return NextResponse.json(
				{ error: "Content-Type must be application/json." },
				{ status: 415 }
			);
		}
	}

	const origin = request.headers.get("origin");
	const allowedHosts = getAllowedHosts(request);

	if (origin) {
		try {
			const originHost = new URL(origin).host.toLowerCase();
			if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
				return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
			}
		} catch {
			return NextResponse.json({ error: "Invalid Origin header." }, { status: 403 });
		}
	} else {
		const referer = request.headers.get("referer");
		if (referer) {
			try {
				const refererHost = new URL(referer).host.toLowerCase();
				if (allowedHosts.size > 0 && !allowedHosts.has(refererHost)) {
					return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403 });
				}
			} catch {
				return NextResponse.json({ error: "Invalid Referer header." }, { status: 403 });
			}
		}
	}

	return null;
}
