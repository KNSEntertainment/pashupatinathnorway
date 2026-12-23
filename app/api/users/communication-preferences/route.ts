import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import {
	getStoredLanguagePreference,
	normalizeCommunicationLanguage,
	updateEmailLanguagePreference,
} from "@/lib/communicationLanguage";

export async function GET() {
	const session = await getServerSession(authOptions);
	if (!session?.user?.email) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	try {
		const preferredLanguage = await getStoredLanguagePreference(session.user.email);
		return NextResponse.json({ preferredLanguage });
	} catch (error) {
		console.error("[CommunicationPreferences GET] Error:", error);
		return NextResponse.json({ error: "Failed to load communication preferences" }, { status: 500 });
	}
}

export async function PATCH(request: NextRequest) {
	const session = await getServerSession(authOptions);
	if (!session?.user?.email) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	try {
		const body = await request.json();
		const language = normalizeCommunicationLanguage(body?.preferredLanguage);
		if (!language) {
			return NextResponse.json(
				{ error: 'Invalid language. Please choose "en" (English) or "ne" (Nepali).' },
				{ status: 400 },
			);
		}

		await updateEmailLanguagePreference(session.user.email, language);
		return NextResponse.json({
			success: true,
			preferredLanguage: language,
			message:
				language === "ne"
					? "सञ्चार भाषा नेपालीमा अपडेट गरियो।"
					: "Communication language updated to English.",
		});
	} catch (error) {
		console.error("[CommunicationPreferences PATCH] Error:", error);
		return NextResponse.json({ error: "Failed to update communication preferences" }, { status: 500 });
	}
}
