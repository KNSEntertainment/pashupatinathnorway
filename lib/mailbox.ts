import { ImapFlow, type FetchMessageObject, type MessageAddressObject } from "imapflow";
import { simpleParser, type AddressObject, type Attachment } from "mailparser";
import nodemailer from "nodemailer";
import connectDB from "@/lib/mongodb";
import MailboxCredential from "@/models/MailboxCredential.Model";
import { decryptMailboxPassword } from "@/lib/encryption";
import { sanitizeEmailBodyHtml } from "@/lib/emailTemplates/renderer";

export const DEFAULT_IMAP_HOST = process.env.WEBHUSET_IMAP_HOST || "imap.webhuset.no";
export const DEFAULT_IMAP_PORT = Number(process.env.WEBHUSET_IMAP_PORT || 993);
export const DEFAULT_SMTP_HOST = process.env.WEBHUSET_SMTP_HOST || "smtp.webhuset.no";
export const DEFAULT_SMTP_PORT = Number(process.env.WEBHUSET_SMTP_PORT || 465);

const ALLOWED_IMAP_PORTS = new Set([993]);
const ALLOWED_SMTP_PORTS = new Set([465, 587]);

export type MailboxFolder = "INBOX" | "SENT";

export interface ResolvedMailboxCredentials {
	email: string;
	password: string;
	imapHost: string;
	imapPort: number;
	smtpHost: string;
	smtpPort: number;
	source: "database" | "env";
	lastVerifiedAt?: string | null;
}

export interface MailboxStatus {
	email: string;
	connected: boolean;
	source: "database" | "env" | null;
	imapHost: string;
	imapPort: number;
	smtpHost: string;
	smtpPort: number;
	lastVerifiedAt: string | null;
}

export interface MailboxMessageSummary {
	uid: number;
	messageId: string;
	subject: string;
	fromName: string;
	fromEmail: string;
	to: string[];
	date: string | null;
	isRead: boolean;
	hasAttachments: boolean;
}

export interface MailboxAttachmentMeta {
	index: number;
	filename: string;
	contentType: string;
	size: number;
}

export interface MailboxMessageDetail extends MailboxMessageSummary {
	cc: string[];
	replyTo: string;
	inReplyTo: string;
	references: string;
	text: string;
	html: string;
	attachments: MailboxAttachmentMeta[];
}

function getEnvKeyForEmail(email: string): string {
	const localPart = email.split("@")[0] || "";
	const sanitized = localPart.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase();
	return `MAILBOX_PASS_${sanitized}`;
}

export function normalizeSmtpPort(port?: number | string | null): number {
	const parsed = Number(port);
	return ALLOWED_SMTP_PORTS.has(parsed) ? parsed : DEFAULT_SMTP_PORT;
}

export function normalizeImapPort(port?: number | string | null): number {
	const parsed = Number(port);
	return ALLOWED_IMAP_PORTS.has(parsed) ? parsed : DEFAULT_IMAP_PORT;
}

export async function getMailboxStatus(rawEmail: string): Promise<MailboxStatus> {
	const email = rawEmail.trim().toLowerCase();
	await connectDB();
	const doc = await MailboxCredential.findOne({ email })
		.select("email imapHost imapPort smtpHost smtpPort lastVerifiedAt")
		.lean<{
			imapHost?: string;
			imapPort?: number;
			smtpHost?: string;
			smtpPort?: number;
			lastVerifiedAt?: Date | null;
		} | null>();

	if (doc) {
		return {
			email,
			connected: true,
			source: "database",
			imapHost: DEFAULT_IMAP_HOST,
			imapPort: normalizeImapPort(doc.imapPort),
			smtpHost: DEFAULT_SMTP_HOST,
			smtpPort: normalizeSmtpPort(doc.smtpPort),
			lastVerifiedAt: doc.lastVerifiedAt ? doc.lastVerifiedAt.toISOString() : null,
		};
	}

	const envKey = getEnvKeyForEmail(email);
	if (process.env[envKey]) {
		return {
			email,
			connected: true,
			source: "env",
			imapHost: DEFAULT_IMAP_HOST,
			imapPort: DEFAULT_IMAP_PORT,
			smtpHost: DEFAULT_SMTP_HOST,
			smtpPort: DEFAULT_SMTP_PORT,
			lastVerifiedAt: null,
		};
	}

	return {
		email,
		connected: false,
		source: null,
		imapHost: DEFAULT_IMAP_HOST,
		imapPort: DEFAULT_IMAP_PORT,
		smtpHost: DEFAULT_SMTP_HOST,
		smtpPort: DEFAULT_SMTP_PORT,
		lastVerifiedAt: null,
	};
}

export async function getResolvedMailboxCredentials(
	rawEmail: string,
): Promise<ResolvedMailboxCredentials | null> {
	const email = rawEmail.trim().toLowerCase();
	await connectDB();
	const doc = await MailboxCredential.findOne({ email }).lean<{
		encryptedPassword?: string;
		imapPort?: number;
		smtpPort?: number;
		lastVerifiedAt?: Date | null;
	} | null>();

	if (doc?.encryptedPassword) {
		const decrypted = decryptMailboxPassword(doc.encryptedPassword);
		if (decrypted) {
			return {
				email,
				password: decrypted,
				imapHost: DEFAULT_IMAP_HOST,
				imapPort: normalizeImapPort(doc.imapPort),
				smtpHost: DEFAULT_SMTP_HOST,
				smtpPort: normalizeSmtpPort(doc.smtpPort),
				source: "database",
				lastVerifiedAt: doc.lastVerifiedAt ? doc.lastVerifiedAt.toISOString() : null,
			};
		}
	}

	const envKey = getEnvKeyForEmail(email);
	const envPassword = process.env[envKey];
	if (envPassword) {
		return {
			email,
			password: envPassword,
			imapHost: DEFAULT_IMAP_HOST,
			imapPort: DEFAULT_IMAP_PORT,
			smtpHost: DEFAULT_SMTP_HOST,
			smtpPort: DEFAULT_SMTP_PORT,
			source: "env",
			lastVerifiedAt: null,
		};
	}

	return null;
}

function createImapClient(creds: Pick<ResolvedMailboxCredentials, "email" | "password" | "imapHost" | "imapPort">) {
	return new ImapFlow({
		host: creds.imapHost,
		port: creds.imapPort,
		secure: true,
		auth: {
			user: creds.email,
			pass: creds.password,
		},
		logger: false,
		connectionTimeout: 10000,
		greetingTimeout: 10000,
		socketTimeout: 15000,
	});
}

async function withImapClient<T>(
	creds: Pick<ResolvedMailboxCredentials, "email" | "password" | "imapHost" | "imapPort">,
	fn: (client: ImapFlow) => Promise<T>,
): Promise<T> {
	const client = createImapClient(creds);
	await client.connect();
	try {
		return await fn(client);
	} finally {
		await client.logout().catch(() => {});
	}
}

async function resolveFolderPath(client: ImapFlow, folder: MailboxFolder): Promise<string> {
	if (folder === "INBOX") return "INBOX";

	const mailboxes = await client.list();
	const specialSent = mailboxes.find(
		(mb) => mb.specialUse === "\\Sent" || mb.flags?.has("\\Sent"),
	);
	if (specialSent) return specialSent.path;

	const candidate = mailboxes.find((mb) =>
		/^(sent|sent items|sent messages|inbox\.sent)$/i.test(mb.path.trim()),
	);
	if (candidate) return candidate.path;

	throw new Error("Sent folder could not be found on this mailbox.");
}

function formatImapAddress(addr?: MessageAddressObject): { name: string; email: string } {
	if (!addr) return { name: "", email: "" };
	return {
		name: addr.name?.trim() || "",
		email: addr.address?.trim() || "",
	};
}

function hasAttachmentsInBodyStructure(structure: FetchMessageObject["bodyStructure"]): boolean {
	if (!structure) return false;
	if (structure.disposition === "attachment") return true;
	if (Array.isArray(structure.childNodes)) {
		return structure.childNodes.some((child) => hasAttachmentsInBodyStructure(child));
	}
	return false;
}

function mapSummary(msg: FetchMessageObject): MailboxMessageSummary {
	const sender = formatImapAddress(msg.envelope?.from?.[0]);
	const toList = (msg.envelope?.to || [])
		.map((addr) => addr.address?.trim())
		.filter((v): v is string => Boolean(v));
	const dateVal = msg.envelope?.date || msg.internalDate;
	return {
		uid: msg.uid,
		messageId: msg.envelope?.messageId || "",
		subject: msg.envelope?.subject?.trim() || "(No subject)",
		fromName: sender.name || sender.email || "Unknown sender",
		fromEmail: sender.email,
		to: toList,
		date: dateVal instanceof Date ? dateVal.toISOString() : dateVal ? String(dateVal) : null,
		isRead: Boolean(msg.flags?.has("\\Seen")),
		hasAttachments: hasAttachmentsInBodyStructure(msg.bodyStructure),
	};
}

export async function verifyMailboxCredentials(params: {
	email: string;
	password: string;
	imapPort?: number;
}): Promise<void> {
	const imapPort = normalizeImapPort(params.imapPort);
	await withImapClient(
		{
			email: params.email.trim().toLowerCase(),
			password: params.password,
			imapHost: DEFAULT_IMAP_HOST,
			imapPort,
		},
		async (client) => {
			const lock = await client.getMailboxLock("INBOX");
			lock.release();
		},
	);
}

export async function listMailboxMessages(
	creds: ResolvedMailboxCredentials,
	options: {
		folder?: MailboxFolder;
		page?: number;
		limit?: number;
		search?: string;
	} = {},
): Promise<{
	folder: MailboxFolder;
	messages: MailboxMessageSummary[];
	total: number;
	unreadCount: number;
	page: number;
	limit: number;
}> {
	const folder: MailboxFolder = options.folder === "SENT" ? "SENT" : "INBOX";
	const limit = Math.min(Math.max(Number(options.limit) || 25, 1), 50);
	const page = Math.max(Number(options.page) || 1, 1);
	const search = (options.search || "").trim();

	return withImapClient(creds, async (client) => {
		const path = await resolveFolderPath(client, folder);
		const lock = await client.getMailboxLock(path);
		try {
			const mailboxInfo = client.mailbox || null;
			const statusUnread =
				mailboxInfo && typeof mailboxInfo !== "boolean"
					? await client
							.status(path, { unseen: true })
							.then((s) => (s && typeof s !== "boolean" ? s.unseen || 0 : 0))
							.catch(() => 0)
					: 0;

			let uids: number[] = [];
			if (search) {
				const found = await client.search(
					{
						or: [{ subject: search }, { from: search }, { to: search }],
					},
					{ uid: true },
				);
				uids = Array.isArray(found) ? found : [];
			} else {
				const found = await client.search({ all: true }, { uid: true });
				uids = Array.isArray(found) ? found : [];
			}

			uids.sort((a, b) => b - a);
			const total = uids.length;
			const start = (page - 1) * limit;
			const pageUids = uids.slice(start, start + limit);

			if (pageUids.length === 0) {
				return {
					folder,
					messages: [],
					total,
					unreadCount: statusUnread,
					page,
					limit,
				};
			}

			const fetched: MailboxMessageSummary[] = [];
			for await (const msg of client.fetch(
				pageUids,
				{
					uid: true,
					flags: true,
					envelope: true,
					internalDate: true,
					bodyStructure: true,
				},
				{ uid: true },
			)) {
				fetched.push(mapSummary(msg));
			}

			fetched.sort((a, b) => {
				const ta = a.date ? new Date(a.date).getTime() : 0;
				const tb = b.date ? new Date(b.date).getTime() : 0;
				return tb - ta;
			});

			return {
				folder,
				messages: fetched,
				total,
				unreadCount: statusUnread,
				page,
				limit,
			};
		} finally {
			lock.release();
		}
	});
}

function extractAddressList(addr?: AddressObject | AddressObject[]): string[] {
	if (!addr) return [];
	const items = Array.isArray(addr) ? addr : [addr];
	const out: string[] = [];
	for (const group of items) {
		for (const entry of group.value || []) {
			if (entry.address) out.push(entry.address);
		}
	}
	return out;
}

function extractFirstAddress(addr?: AddressObject | AddressObject[]): { name: string; email: string } {
	if (!addr) return { name: "", email: "" };
	const items = Array.isArray(addr) ? addr : [addr];
	const first = items[0]?.value?.[0];
	return {
		name: first?.name?.trim() || "",
		email: first?.address?.trim() || "",
	};
}

export async function getMailboxMessage(
	creds: ResolvedMailboxCredentials,
	uid: number,
	options: { folder?: MailboxFolder; markRead?: boolean } = {},
): Promise<MailboxMessageDetail | null> {
	const folder: MailboxFolder = options.folder === "SENT" ? "SENT" : "INBOX";
	const markRead = options.markRead !== false;

	return withImapClient(creds, async (client) => {
		const path = await resolveFolderPath(client, folder);
		const lock = await client.getMailboxLock(path);
		try {
			const msg = await client.fetchOne(
				String(uid),
				{
					uid: true,
					flags: true,
					source: true,
					internalDate: true,
				},
				{ uid: true },
			);

			if (!msg || !msg.source) return null;

			const parsed = await simpleParser(msg.source);
			let isRead = Boolean(msg.flags?.has("\\Seen"));

			if (markRead && !isRead && folder === "INBOX") {
				await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true }).catch(() => {});
				isRead = true;
			}

			const sender = extractFirstAddress(parsed.from);
			const replyToAddr = extractFirstAddress(parsed.replyTo);
			const attachments: MailboxAttachmentMeta[] = (parsed.attachments || []).map(
				(att: Attachment, index: number) => ({
					index,
					filename: att.filename || `attachment-${index + 1}`,
					contentType: att.contentType || "application/octet-stream",
					size: att.size || att.content?.length || 0,
				}),
			);

			const referencesRaw = parsed.references;
			const references = Array.isArray(referencesRaw)
				? referencesRaw.join(" ")
				: referencesRaw || "";

			const html =
				typeof parsed.html === "string" ? sanitizeEmailBodyHtml(parsed.html) : "";

			return {
				uid: msg.uid,
				messageId: parsed.messageId || "",
				subject: parsed.subject?.trim() || "(No subject)",
				fromName: sender.name || sender.email || "Unknown sender",
				fromEmail: sender.email,
				to: extractAddressList(parsed.to),
				cc: extractAddressList(parsed.cc),
				replyTo: replyToAddr.email || sender.email,
				inReplyTo: parsed.inReplyTo || "",
				references,
				date: parsed.date
					? parsed.date.toISOString()
					: msg.internalDate instanceof Date
						? msg.internalDate.toISOString()
						: null,
				isRead,
				hasAttachments: attachments.length > 0,
				text: parsed.text || "",
				html,
				attachments,
			};
		} finally {
			lock.release();
		}
	});
}

export async function getMailboxAttachment(
	creds: ResolvedMailboxCredentials,
	uid: number,
	index: number,
	folder: MailboxFolder = "INBOX",
): Promise<{ filename: string; contentType: string; content: Buffer } | null> {
	return withImapClient(creds, async (client) => {
		const path = await resolveFolderPath(client, folder);
		const lock = await client.getMailboxLock(path);
		try {
			const msg = await client.fetchOne(
				String(uid),
				{ uid: true, source: true },
				{ uid: true },
			);
			if (!msg || !msg.source) return null;

			const parsed = await simpleParser(msg.source);
			const att = parsed.attachments?.[index];
			if (!att || !att.content) return null;

			return {
				filename: att.filename || `attachment-${index + 1}`,
				contentType: att.contentType || "application/octet-stream",
				content: att.content,
			};
		} finally {
			lock.release();
		}
	});
}

export async function setMailboxMessageSeen(
	creds: ResolvedMailboxCredentials,
	uid: number,
	seen: boolean,
	folder: MailboxFolder = "INBOX",
): Promise<void> {
	await withImapClient(creds, async (client) => {
		const path = await resolveFolderPath(client, folder);
		const lock = await client.getMailboxLock(path);
		try {
			if (seen) {
				await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
			} else {
				await client.messageFlagsRemove(String(uid), ["\\Seen"], { uid: true });
			}
		} finally {
			lock.release();
		}
	});
}

export async function deleteMailboxMessage(
	creds: ResolvedMailboxCredentials,
	uid: number,
	folder: MailboxFolder = "INBOX",
): Promise<void> {
	await withImapClient(creds, async (client) => {
		const path = await resolveFolderPath(client, folder);
		const lock = await client.getMailboxLock(path);
		try {
			const mailboxes = await client.list();
			const trash = mailboxes.find(
				(mb) => mb.specialUse === "\\Trash" || mb.flags?.has("\\Trash"),
			);
			if (trash && trash.path !== path) {
				await client.messageMove(String(uid), trash.path, { uid: true });
			} else {
				await client.messageDelete(String(uid), { uid: true });
			}
		} finally {
			lock.release();
		}
	});
}

export async function sendMailboxReply(
	creds: ResolvedMailboxCredentials,
	params: {
		to: string;
		subject: string;
		text: string;
		inReplyTo?: string;
		references?: string;
	},
): Promise<void> {
	const transporter = nodemailer.createTransport({
		host: creds.smtpHost,
		port: creds.smtpPort,
		secure: creds.smtpPort === 465,
		auth: {
			user: creds.email,
			pass: creds.password,
		},
		connectionTimeout: 10000,
		greetingTimeout: 10000,
		socketTimeout: 15000,
	});

	await transporter.sendMail({
		from: creds.email,
		to: params.to,
		subject: params.subject,
		text: params.text,
		...(params.inReplyTo ? { inReplyTo: params.inReplyTo } : {}),
		...(params.references ? { references: params.references } : {}),
	});
}

export function formatImapErrorMessage(error: unknown): string {
	const err = error as { message?: string; responseText?: string; code?: string };
	const msg = `${err?.responseText || ""} ${err?.message || ""}`.toLowerCase();
	if (msg.includes("auth") || msg.includes("login") || msg.includes("invalid credentials")) {
		return "Authentication failed. Please check your Webhuset email password.";
	}
	if (msg.includes("timeout") || msg.includes("timed out") || err?.code === "ETIMEDOUT") {
		return "Connection to Webhuset mail server timed out. Please try again.";
	}
	if (msg.includes("enotfound") || err?.code === "ENOTFOUND") {
		return "Could not reach imap.webhuset.no. Please verify server connectivity.";
	}
	return err?.message || "Failed to communicate with Webhuset mail server.";
}
