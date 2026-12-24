import { NextResponse } from "next/server";
import { requireInboxAccess } from "@/lib/apiAuth";
import connectDB from "@/lib/mongodb";
import MailboxCredential from "@/models/MailboxCredential.Model";
import { encryptMailboxPassword } from "@/lib/encryption";
import {
	DEFAULT_IMAP_HOST,
	DEFAULT_SMTP_HOST,
	formatImapErrorMessage,
	getMailboxStatus,
	normalizeImapPort,
	normalizeSmtpPort,
	verifyMailboxCredentials,
} from "@/lib/mailbox";

export async function GET() {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const status = await getMailboxStatus(auth.email);
		return NextResponse.json(status, { status: 200 });
	} catch (error) {
		console.error("Error getting mailbox status:", error);
		return NextResponse.json({ error: "Failed to check mailbox connection." }, { status: 500 });
	}
}

export async function POST(req: Request) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const body = await req.json();
		const password = typeof body?.password === "string" ? body.password : "";
		const imapPort = normalizeImapPort(body?.imapPort);
		const smtpPort = normalizeSmtpPort(body?.smtpPort);

		if (!password.trim()) {
			return NextResponse.json({ error: "Email password is required." }, { status: 400 });
		}

		// Verify live against Webhuset IMAP before saving encrypted credentials
		try {
			await verifyMailboxCredentials({
				email: auth.email,
				password,
				imapPort,
			});
		} catch (imapError) {
			const err = imapError as {
				code?: string;
				responseStatus?: string;
				responseText?: string;
				authenticationFailed?: boolean;
				message?: string;
			};
			console.error("[inbox/credentials] IMAP verification failed:", {
				email: auth.email,
				imapHost: DEFAULT_IMAP_HOST,
				imapPort,
				code: err?.code,
				responseStatus: err?.responseStatus,
				responseText: err?.responseText,
				authenticationFailed: err?.authenticationFailed,
				message: err?.message,
			});
			return NextResponse.json(
				{ error: formatImapErrorMessage(imapError) },
				{ status: 400 },
			);
		}

		const encryptedPassword = encryptMailboxPassword(password);
		if (!encryptedPassword) {
			return NextResponse.json({ error: "Failed to encrypt credentials." }, { status: 500 });
		}

		await connectDB();
		await MailboxCredential.findOneAndUpdate(
			{ email: auth.email },
			{
				email: auth.email,
				encryptedPassword,
				imapHost: DEFAULT_IMAP_HOST,
				imapPort,
				smtpHost: DEFAULT_SMTP_HOST,
				smtpPort,
				lastVerifiedAt: new Date(),
				updatedBy: auth.session?.user?.id || auth.email,
			},
			{ upsert: true, new: true },
		);

		const status = await getMailboxStatus(auth.email);
		return NextResponse.json({ success: true, ...status }, { status: 200 });
	} catch (error) {
		console.error("Error saving mailbox credentials:", error);
		return NextResponse.json({ error: "Failed to save mailbox connection." }, { status: 500 });
	}
}

export async function DELETE() {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		await connectDB();
		await MailboxCredential.findOneAndDelete({ email: auth.email });

		const status = await getMailboxStatus(auth.email);
		return NextResponse.json({ success: true, ...status }, { status: 200 });
	} catch (error) {
		console.error("Error removing mailbox credentials:", error);
		return NextResponse.json({ error: "Failed to disconnect mailbox." }, { status: 500 });
	}
}
