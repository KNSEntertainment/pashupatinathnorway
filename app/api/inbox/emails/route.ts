import { NextRequest, NextResponse } from "next/server";
import { requireInboxAccess } from "@/lib/apiAuth";
import {
	formatImapErrorMessage,
	getResolvedMailboxCredentials,
	listMailboxMessages,
	type MailboxFolder,
} from "@/lib/mailbox";

export async function GET(req: NextRequest) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const creds = await getResolvedMailboxCredentials(auth.email);
		if (!creds) {
			return NextResponse.json(
				{
					connected: false,
					email: auth.email,
					folder: "INBOX",
					messages: [],
					total: 0,
					unreadCount: 0,
					page: 1,
					limit: 25,
				},
				{ status: 200 },
			);
		}

		const { searchParams } = new URL(req.url);
		const folderParam = (searchParams.get("folder") || "INBOX").toUpperCase();
		const folder: MailboxFolder = folderParam === "SENT" ? "SENT" : "INBOX";
		const page = Number(searchParams.get("page") || 1);
		const limit = Number(searchParams.get("limit") || 25);
		const search = searchParams.get("search") || "";

		const data = await listMailboxMessages(creds, { folder, page, limit, search });
		return NextResponse.json(
			{
				connected: true,
				source: creds.source,
				email: auth.email,
				...data,
			},
			{ status: 200 },
		);
	} catch (error) {
		console.error("Error fetching inbox emails:", error);
		return NextResponse.json(
			{ error: formatImapErrorMessage(error) },
			{ status: 502 },
		);
	}
}
