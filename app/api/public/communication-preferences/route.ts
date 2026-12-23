import { NextRequest, NextResponse } from "next/server";
import {
	getStoredLanguagePreference,
	normalizeCommunicationLanguage,
	updateEmailLanguagePreference,
	verifyLanguagePreferenceToken,
} from "@/lib/communicationLanguage";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(request: NextRequest) {
	const email = request.nextUrl.searchParams.get("email")?.trim().toLowerCase() || "";
	const token = request.nextUrl.searchParams.get("token")?.trim() || "";

	if (!email || !EMAIL_RE.test(email) || !verifyLanguagePreferenceToken(email, token)) {
		return NextResponse.json({ error: "Invalid or expired preference link." }, { status: 403 });
	}

	try {
		const preferredLanguage = await getStoredLanguagePreference(email);
		return NextResponse.json({ email, preferredLanguage });
	} catch (error) {
		console.error("[PublicCommunicationPreferences GET] Error:", error);
		return NextResponse.json({ error: "Failed to load preferences" }, { status: 500 });
	}
}

export async function POST(request: NextRequest) {
	try {
		const body = await request.json();
		const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
		const token = typeof body?.token === "string" ? body.token.trim() : "";
		const language = normalizeCommunicationLanguage(body?.preferredLanguage);

		if (!email || !EMAIL_RE.test(email) || !verifyLanguagePreferenceToken(email, token)) {
			return NextResponse.json({ error: "Invalid or expired preference link." }, { status: 403 });
		}
		if (!language) {
			return NextResponse.json(
				{ error: 'Please select "en" (English) or "ne" (Nepali).' },
				{ status: 400 },
			);
		}

		await updateEmailLanguagePreference(email, language);
		return NextResponse.json({
			success: true,
			email,
			preferredLanguage: language,
		});
	} catch (error) {
		console.error("[PublicCommunicationPreferences POST] Error:", error);
		return NextResponse.json({ error: "Failed to save preference" }, { status: 500 });
	}
}
