import { NextRequest, NextResponse } from "next/server";
import { requireInboxAccess } from "@/lib/apiAuth";
import {
	deleteMailboxMessage,
	formatImapErrorMessage,
	getMailboxMessage,
	getResolvedMailboxCredentials,
	setMailboxMessageSeen,
	type MailboxFolder,
} from "@/lib/mailbox";

function parseFolder(raw?: string | null): MailboxFolder {
	return (raw || "INBOX").toUpperCase() === "SENT" ? "SENT" : "INBOX";
}

function parseUid(raw: string): number | null {
	const num = Number(raw);
	return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(
	req: NextRequest,
	context: { params: Promise<{ uid: string }> },
) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const { uid: rawUid } = await context.params;
		const uid = parseUid(rawUid);
		if (!uid) {
			return NextResponse.json({ error: "Valid message UID is required." }, { status: 400 });
		}

		const creds = await getResolvedMailboxCredentials(auth.email);
		if (!creds) {
			return NextResponse.json({ error: "Mailbox is not connected." }, { status: 400 });
		}

		const { searchParams } = new URL(req.url);
		const folder = parseFolder(searchParams.get("folder"));
		const markRead = searchParams.get("markRead") !== "false";

		const message = await getMailboxMessage(creds, uid, { folder, markRead });
		if (!message) {
			return NextResponse.json({ error: "Email not found." }, { status: 404 });
		}

		return NextResponse.json({ message }, { status: 200 });
	} catch (error) {
		console.error("Error fetching email detail:", error);
		return NextResponse.json({ error: formatImapErrorMessage(error) }, { status: 502 });
	}
}

export async function PATCH(
	req: NextRequest,
	context: { params: Promise<{ uid: string }> },
) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const { uid: rawUid } = await context.params;
		const uid = parseUid(rawUid);
		if (!uid) {
			return NextResponse.json({ error: "Valid message UID is required." }, { status: 400 });
		}

		const creds = await getResolvedMailboxCredentials(auth.email);
		if (!creds) {
			return NextResponse.json({ error: "Mailbox is not connected." }, { status: 400 });
		}

		const body = await req.json();
		const isRead = Boolean(body?.isRead);
		const folder = parseFolder(body?.folder);

		await setMailboxMessageSeen(creds, uid, isRead, folder);
		return NextResponse.json({ success: true, uid, isRead }, { status: 200 });
	} catch (error) {
		console.error("Error updating email read state:", error);
		return NextResponse.json({ error: formatImapErrorMessage(error) }, { status: 502 });
	}
}

export async function DELETE(
	req: NextRequest,
	context: { params: Promise<{ uid: string }> },
) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const { uid: rawUid } = await context.params;
		const uid = parseUid(rawUid);
		if (!uid) {
			return NextResponse.json({ error: "Valid message UID is required." }, { status: 400 });
		}

		const creds = await getResolvedMailboxCredentials(auth.email);
		if (!creds) {
			return NextResponse.json({ error: "Mailbox is not connected." }, { status: 400 });
		}

		const { searchParams } = new URL(req.url);
		const folder = parseFolder(searchParams.get("folder"));

		await deleteMailboxMessage(creds, uid, folder);
		return NextResponse.json({ success: true, uid }, { status: 200 });
	} catch (error) {
		console.error("Error deleting email:", error);
		return NextResponse.json({ error: formatImapErrorMessage(error) }, { status: 502 });
	}
}
