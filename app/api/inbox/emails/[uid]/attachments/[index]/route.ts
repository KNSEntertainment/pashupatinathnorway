import { NextRequest, NextResponse } from "next/server";
import { requireInboxAccess } from "@/lib/apiAuth";
import {
	formatImapErrorMessage,
	getMailboxAttachment,
	getResolvedMailboxCredentials,
	type MailboxFolder,
} from "@/lib/mailbox";

export async function GET(
	req: NextRequest,
	context: { params: Promise<{ uid: string; index: string }> },
) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const { uid: rawUid, index: rawIndex } = await context.params;
		const uid = Number(rawUid);
		const index = Number(rawIndex);
		if (!Number.isInteger(uid) || uid <= 0 || !Number.isInteger(index) || index < 0) {
			return NextResponse.json({ error: "Invalid attachment reference." }, { status: 400 });
		}

		const creds = await getResolvedMailboxCredentials(auth.email);
		if (!creds) {
			return NextResponse.json({ error: "Mailbox is not connected." }, { status: 400 });
		}

		const { searchParams } = new URL(req.url);
		const folder: MailboxFolder =
			(searchParams.get("folder") || "INBOX").toUpperCase() === "SENT" ? "SENT" : "INBOX";

		const attachment = await getMailboxAttachment(creds, uid, index, folder);
		if (!attachment) {
			return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
		}

		const safeFilename = attachment.filename.replace(/[\r\n"]/g, "_");
		return new NextResponse(new Uint8Array(attachment.content), {
			status: 200,
			headers: {
				"Content-Type": attachment.contentType || "application/octet-stream",
				"Content-Disposition": `attachment; filename="${safeFilename}"`,
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch (error) {
		console.error("Error downloading attachment:", error);
		return NextResponse.json({ error: formatImapErrorMessage(error) }, { status: 502 });
	}
}
