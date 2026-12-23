import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Resend } from "resend";
import { requireInboxAccess } from "@/lib/apiAuth";
import connectDB from "@/lib/mongodb";
import Message from "@/models/Message.Model";
import { escapeHtml } from "@/lib/emailTemplates/renderer";
import {
	formatImapErrorMessage,
	getResolvedMailboxCredentials,
	sendMailboxReply,
} from "@/lib/mailbox";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: Request) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const body = await req.json();
		const to = typeof body?.to === "string" ? body.to.trim() : "";
		const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
		const messageText = typeof body?.message === "string" ? body.message.trim() : "";
		const inReplyTo = typeof body?.inReplyTo === "string" ? body.inReplyTo.trim() : undefined;
		const references = typeof body?.references === "string" ? body.references.trim() : undefined;
		const contactMessageId =
			typeof body?.contactMessageId === "string" ? body.contactMessageId.trim() : "";

		if (!/^\S+@\S+\.\S+$/.test(to)) {
			return NextResponse.json({ error: "Please provide a valid recipient email." }, { status: 400 });
		}
		if (!subject) {
			return NextResponse.json({ error: "Subject is required." }, { status: 400 });
		}
		if (messageText.length < 2) {
			return NextResponse.json({ error: "Reply message cannot be empty." }, { status: 400 });
		}

		// Prefer Webhuset SMTP when mailbox is connected so replies come directly from the user's mailbox
		const creds = await getResolvedMailboxCredentials(auth.email);
		let transport: "smtp" | "resend" = "resend";

		if (creds) {
			try {
				await sendMailboxReply(creds, {
					to,
					subject,
					text: messageText,
					inReplyTo,
					references,
				});
				transport = "smtp";
			} catch (smtpError) {
				console.error("SMTP reply error:", smtpError);
				return NextResponse.json(
					{ error: formatImapErrorMessage(smtpError) },
					{ status: 502 },
				);
			}
		} else {
			const senderAddress = process.env.EMAIL_USER || "post@nepalihindu.no";
			const safeHtml = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#1c1917;">${escapeHtml(messageText).replace(/\n/g, "<br/>")}</div>`;
			const { error } = await resend.emails.send({
				from: `"Pashupatinath Norway Temple" <${senderAddress}>`,
				to: [to],
				replyTo: auth.email,
				subject,
				text: messageText,
				html: safeHtml,
			});
			if (error) {
				console.error("Resend reply error:", error);
				return NextResponse.json({ error: "Failed to send reply email." }, { status: 502 });
			}
		}

		// If replying to a contact form submission belonging to this mailbox, mark it read + replied
		if (contactMessageId && mongoose.Types.ObjectId.isValid(contactMessageId)) {
			await connectDB();
			const escaped = auth.email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const recipientFilter =
				auth.email === "post@nepalihindu.no"
					? {
							$or: [
								{ recipientEmail: { $regex: new RegExp(`^${escaped}$`, "i") } },
								{ recipientEmail: { $exists: false } },
								{ recipientEmail: null },
								{ recipientEmail: "" },
							],
						}
					: { recipientEmail: { $regex: new RegExp(`^${escaped}$`, "i") } };

			await Message.findOneAndUpdate(
				{ $and: [{ _id: contactMessageId }, recipientFilter] },
				{ isRead: true, repliedAt: new Date() },
			);
		}

		return NextResponse.json({ success: true, transport }, { status: 200 });
	} catch (error) {
		console.error("Error sending inbox reply:", error);
		return NextResponse.json({ error: "Failed to send reply." }, { status: 500 });
	}
}
