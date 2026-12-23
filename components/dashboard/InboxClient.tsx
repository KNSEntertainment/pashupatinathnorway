"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
	AlertCircle,
	CheckCircle2,
	ChevronLeft,
	ChevronRight,
	Download,
	Inbox as InboxIcon,
	Lock,
	Mail,
	MailOpen,
	MessageSquareText,
	Paperclip,
	RefreshCw,
	Reply,
	Search,
	Send,
	Settings2,
	Trash2,
	Unplug,
	X,
} from "lucide-react";

type MailboxStatus = {
	email: string;
	connected: boolean;
	source: "database" | "env" | null;
	imapHost: string;
	imapPort: number;
	smtpHost: string;
	smtpPort: number;
	lastVerifiedAt: string | null;
};

type EmailSummary = {
	uid: number;
	messageId: string;
	subject: string;
	fromName: string;
	fromEmail: string;
	to: string[];
	date: string | null;
	isRead: boolean;
	hasAttachments: boolean;
};

type EmailAttachment = {
	index: number;
	filename: string;
	contentType: string;
	size: number;
};

type EmailDetail = EmailSummary & {
	cc: string[];
	replyTo: string;
	inReplyTo: string;
	references: string;
	text: string;
	html: string;
	attachments: EmailAttachment[];
};

type ContactMessage = {
	_id: string;
	name: string;
	email: string;
	recipientEmail?: string;
	message: string;
	isRead?: boolean;
	repliedAt?: string | null;
	createdAt: string;
};

type ActiveTab = "email" | "contact";
type FolderType = "INBOX" | "SENT";

function formatShortDate(iso?: string | null): string {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	const now = new Date();
	const isSameDay =
		d.getFullYear() === now.getFullYear() &&
		d.getMonth() === now.getMonth() &&
		d.getDate() === now.getDate();
	if (isSameDay) {
		return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
	}
	return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
}

function formatFullDate(iso?: string | null): string {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	return d.toLocaleString([], {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function formatFileSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildIframeDoc(html: string): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.6;color:#1c1917;margin:0;padding:16px;word-break:break-word;}img{max-width:100%;height:auto;}pre{white-space:pre-wrap;}a{color:#cc0000;}</style></head><body>${html}</body></html>`;
}

export default function InboxClient() {
	const { data: session } = useSession();
	const sessionEmail = session?.user?.email?.trim().toLowerCase() || "";

	const [activeTab, setActiveTab] = useState<ActiveTab>("email");
	const [folder, setFolder] = useState<FolderType>("INBOX");
	const [status, setStatus] = useState<MailboxStatus | null>(null);
	const [statusLoading, setStatusLoading] = useState(true);

	// Real email state
	const [emails, setEmails] = useState<EmailSummary[]>([]);
	const [emailsLoading, setEmailsLoading] = useState(false);
	const [emailsError, setEmailsError] = useState("");
	const [emailUnread, setEmailUnread] = useState(0);
	const [emailTotal, setEmailTotal] = useState(0);
	const [emailPage, setEmailPage] = useState(1);
	const [emailSearchInput, setEmailSearchInput] = useState("");
	const [emailSearch, setEmailSearch] = useState("");
	const [selectedEmailUid, setSelectedEmailUid] = useState<number | null>(null);
	const [emailDetail, setEmailDetail] = useState<EmailDetail | null>(null);
	const [detailLoading, setDetailLoading] = useState(false);
	const [viewPlainText, setViewPlainText] = useState(false);

	// Contact form state
	const [contacts, setContacts] = useState<ContactMessage[]>([]);
	const [contactsLoading, setContactsLoading] = useState(false);
	const [contactsError, setContactsError] = useState("");
	const [contactUnread, setContactUnread] = useState(0);
	const [contactSearchInput, setContactSearchInput] = useState("");
	const [contactSearch, setContactSearch] = useState("");
	const [selectedContactId, setSelectedContactId] = useState<string | null>(null);

	// Reply state
	const [replyOpen, setReplyOpen] = useState(false);
	const [replySubject, setReplySubject] = useState("");
	const [replyBody, setReplyBody] = useState("");
	const [replySending, setReplySending] = useState(false);
	const [replyFeedback, setReplyFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

	// Connection modal state
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [passwordInput, setPasswordInput] = useState("");
	const [smtpPortInput, setSmtpPortInput] = useState<number>(465);
	const [savingCreds, setSavingCreds] = useState(false);
	const [credsError, setCredsError] = useState("");
	const [credsSuccess, setCredsSuccess] = useState("");

	const loadStatus = useCallback(async () => {
		setStatusLoading(true);
		try {
			const res = await fetch("/api/inbox/credentials", { cache: "no-store" });
			if (res.ok) {
				const data: MailboxStatus = await res.json();
				setStatus(data);
				setSmtpPortInput(data.smtpPort || 465);
			}
		} catch {
			// keep UI usable
		}
		setStatusLoading(false);
	}, []);

	const loadContacts = useCallback(async (search: string) => {
		setContactsLoading(true);
		setContactsError("");
		try {
			const params = new URLSearchParams();
			if (search) params.set("search", search);
			const res = await fetch(`/api/inbox/contact?${params.toString()}`, { cache: "no-store" });
			const data = await res.json();
			if (!res.ok) {
				setContactsError(data.error || "Failed to load contact form messages.");
			} else {
				setContacts(data.messages || []);
				setContactUnread(data.unreadCount || 0);
			}
		} catch {
			setContactsError("Failed to load contact form messages.");
		}
		setContactsLoading(false);
	}, []);

	const loadEmails = useCallback(
		async (targetFolder: FolderType, page: number, search: string) => {
			setEmailsLoading(true);
			setEmailsError("");
			try {
				const params = new URLSearchParams({
					folder: targetFolder,
					page: String(page),
					limit: "25",
				});
				if (search) params.set("search", search);
				const res = await fetch(`/api/inbox/emails?${params.toString()}`, { cache: "no-store" });
				const data = await res.json();
				if (!res.ok) {
					setEmailsError(data.error || "Failed to load emails from Webhuset.");
				} else if (!data.connected) {
					setEmails([]);
					setEmailTotal(0);
					setEmailUnread(0);
				} else {
					setEmails(data.messages || []);
					setEmailTotal(data.total || 0);
					if (targetFolder === "INBOX") {
						setEmailUnread(data.unreadCount || 0);
					}
				}
			} catch {
				setEmailsError("Failed to reach the mailbox server.");
			}
			setEmailsLoading(false);
		},
		[],
	);

	useEffect(() => {
		loadStatus();
	}, [loadStatus]);

	useEffect(() => {
		loadContacts(contactSearch);
	}, [contactSearch, loadContacts]);

	useEffect(() => {
		if (status?.connected) {
			loadEmails(folder, emailPage, emailSearch);
		}
	}, [status?.connected, folder, emailPage, emailSearch, loadEmails]);

	const selectedContact = contacts.find((c) => c._id === selectedContactId) || null;

	const openEmail = async (summary: EmailSummary) => {
		setSelectedEmailUid(summary.uid);
		setDetailLoading(true);
		setViewPlainText(false);
		setReplyOpen(false);
		setReplyFeedback(null);
		setEmailsError("");
		try {
			const res = await fetch(`/api/inbox/emails/${summary.uid}?folder=${folder}`, {
				cache: "no-store",
			});
			const data = await res.json();
			if (!res.ok) {
				setEmailsError(data.error || "Failed to open email.");
				setEmailDetail(null);
			} else {
				setEmailDetail(data.message);
				if (!summary.isRead && folder === "INBOX") {
					setEmails((prev) =>
						prev.map((m) => (m.uid === summary.uid ? { ...m, isRead: true } : m)),
					);
					setEmailUnread((prev) => Math.max(0, prev - 1));
				}
			}
		} catch {
			setEmailsError("Failed to open email.");
		}
		setDetailLoading(false);
	};

	const openContact = async (msg: ContactMessage) => {
		setSelectedContactId(msg._id);
		setReplyOpen(false);
		setReplyFeedback(null);
		if (!msg.isRead) {
			try {
				const res = await fetch("/api/inbox/contact", {
					method: "PATCH",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ id: msg._id, isRead: true }),
				});
				if (res.ok) {
					setContacts((prev) =>
						prev.map((m) => (m._id === msg._id ? { ...m, isRead: true } : m)),
					);
					setContactUnread((prev) => Math.max(0, prev - 1));
				}
			} catch {
				// non-fatal
			}
		}
	};

	const toggleEmailRead = async (detail: EmailDetail) => {
		const nextRead = !detail.isRead;
		try {
			const res = await fetch(`/api/inbox/emails/${detail.uid}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ isRead: nextRead, folder }),
			});
			if (res.ok) {
				setEmailDetail({ ...detail, isRead: nextRead });
				setEmails((prev) =>
					prev.map((m) => (m.uid === detail.uid ? { ...m, isRead: nextRead } : m)),
				);
				if (folder === "INBOX") {
					setEmailUnread((prev) => Math.max(0, prev + (nextRead ? -1 : 1)));
				}
			}
		} catch {
			setEmailsError("Failed to update read status.");
		}
	};

	const deleteEmail = async (uid: number) => {
		if (!window.confirm("Move this email to Trash?")) return;
		try {
			const res = await fetch(`/api/inbox/emails/${uid}?folder=${folder}`, {
				method: "DELETE",
			});
			if (res.ok) {
				setEmails((prev) => prev.filter((m) => m.uid !== uid));
				setEmailTotal((prev) => Math.max(0, prev - 1));
				setSelectedEmailUid(null);
				setEmailDetail(null);
			} else {
				const data = await res.json();
				setEmailsError(data.error || "Failed to delete email.");
			}
		} catch {
			setEmailsError("Failed to delete email.");
		}
	};

	const toggleContactRead = async (msg: ContactMessage) => {
		const nextRead = !msg.isRead;
		try {
			const res = await fetch("/api/inbox/contact", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ id: msg._id, isRead: nextRead }),
			});
			if (res.ok) {
				setContacts((prev) =>
					prev.map((m) => (m._id === msg._id ? { ...m, isRead: nextRead } : m)),
				);
				setContactUnread((prev) => Math.max(0, prev + (nextRead ? -1 : 1)));
			}
		} catch {
			setContactsError("Failed to update message status.");
		}
	};

	const deleteContact = async (id: string) => {
		if (!window.confirm("Delete this contact form message permanently?")) return;
		try {
			const res = await fetch(`/api/inbox/contact?id=${encodeURIComponent(id)}`, {
				method: "DELETE",
			});
			if (res.ok) {
				const removed = contacts.find((c) => c._id === id);
				setContacts((prev) => prev.filter((m) => m._id !== id));
				if (removed && !removed.isRead) {
					setContactUnread((prev) => Math.max(0, prev - 1));
				}
				if (selectedContactId === id) setSelectedContactId(null);
			} else {
				const data = await res.json();
				setContactsError(data.error || "Failed to delete message.");
			}
		} catch {
			setContactsError("Failed to delete message.");
		}
	};

	const openReplyForEmail = (detail: EmailDetail) => {
		const subj = detail.subject.toLowerCase().startsWith("re:")
			? detail.subject
			: `Re: ${detail.subject}`;
		setReplySubject(subj);
		setReplyBody("");
		setReplyFeedback(null);
		setReplyOpen(true);
	};

	const openReplyForContact = () => {
		setReplySubject("Re: Your message to Pashupatinath Norway Temple");
		setReplyBody("");
		setReplyFeedback(null);
		setReplyOpen(true);
	};

	const sendReply = async (e: React.FormEvent) => {
		e.preventDefault();
		setReplyFeedback(null);

		const isEmail = activeTab === "email" && emailDetail;
		const isContact = activeTab === "contact" && selectedContact;
		if (!isEmail && !isContact) return;

		const to = isEmail
			? emailDetail.replyTo || emailDetail.fromEmail
			: selectedContact!.email;

		setReplySending(true);
		try {
			const res = await fetch("/api/inbox/reply", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					to,
					subject: replySubject.trim(),
					message: replyBody.trim(),
					...(isEmail
						? {
								inReplyTo: emailDetail.messageId || undefined,
								references: [emailDetail.references, emailDetail.messageId]
									.filter(Boolean)
									.join(" ") || undefined,
							}
						: { contactMessageId: selectedContact!._id }),
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				setReplyFeedback({ type: "error", text: data.error || "Failed to send reply." });
			} else {
				const via = data.transport === "smtp" ? "Webhuset SMTP" : "Resend";
				setReplyFeedback({ type: "success", text: `Reply sent via ${via}.` });
				setReplyBody("");
				if (isContact) {
					setContacts((prev) =>
						prev.map((m) =>
							m._id === selectedContact!._id
								? { ...m, isRead: true, repliedAt: new Date().toISOString() }
								: m,
						),
					);
				}
			}
		} catch {
			setReplyFeedback({ type: "error", text: "Failed to send reply." });
		}
		setReplySending(false);
	};

	const handleSaveCredentials = async (e: React.FormEvent) => {
		e.preventDefault();
		setCredsError("");
		setCredsSuccess("");
		setSavingCreds(true);
		try {
			const res = await fetch("/api/inbox/credentials", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					password: passwordInput,
					imapPort: 993,
					smtpPort: smtpPortInput,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				setCredsError(data.error || "Could not verify Webhuset credentials.");
			} else {
				setStatus(data);
				setPasswordInput("");
				setCredsSuccess("Connected and verified against imap.webhuset.no.");
				setEmailPage(1);
				loadEmails(folder, 1, emailSearch);
			}
		} catch {
			setCredsError("Failed to save mailbox settings.");
		}
		setSavingCreds(false);
	};

	const handleDisconnect = async () => {
		if (!window.confirm("Disconnect your saved Webhuset email password?")) return;
		setCredsError("");
		setCredsSuccess("");
		setSavingCreds(true);
		try {
			const res = await fetch("/api/inbox/credentials", { method: "DELETE" });
			const data = await res.json();
			if (res.ok) {
				setStatus(data);
				setEmails([]);
				setEmailDetail(null);
				setSelectedEmailUid(null);
				setCredsSuccess("Saved mailbox credentials removed.");
			} else {
				setCredsError(data.error || "Failed to disconnect mailbox.");
			}
		} catch {
			setCredsError("Failed to disconnect mailbox.");
		}
		setSavingCreds(false);
	};

	const handleRefresh = () => {
		if (activeTab === "email") {
			if (status?.connected) loadEmails(folder, emailPage, emailSearch);
			else loadStatus();
		} else {
			loadContacts(contactSearch);
		}
	};

	const totalPages = Math.max(1, Math.ceil(emailTotal / 25));

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			{/* Header */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-stone-200 pb-5">
				<div>
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						Inbox
					</h1>
					<p className="text-sm text-stone-600 mt-1.5 flex flex-wrap items-center gap-2">
						<span>Viewing mailbox for</span>
						<span className="font-semibold text-stone-900">{sessionEmail || "your account"}</span>
						<span>·</span>
						{statusLoading ? (
							<span className="text-stone-500">Checking Webhuset connection...</span>
						) : status?.connected ? (
							<span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
								<CheckCircle2 className="w-4 h-4" />
								Webhuset connected
							</span>
						) : (
							<span className="text-stone-500">Webhuset not connected</span>
						)}
					</p>
				</div>

				<div className="flex items-center gap-2.5">
					<button
						type="button"
						onClick={handleRefresh}
						className="h-11 px-4 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-800 hover:bg-stone-50 transition-colors inline-flex items-center gap-2"
					>
						<RefreshCw className="w-4 h-4" />
						Refresh
					</button>
					<button
						type="button"
						onClick={() => {
							setCredsError("");
							setCredsSuccess("");
							setSettingsOpen(true);
						}}
						className="h-11 px-4 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-800 hover:bg-stone-50 transition-colors inline-flex items-center gap-2"
					>
						<Settings2 className="w-4 h-4" />
						Email Settings
					</button>
				</div>
			</div>

			{/* Tabs */}
			<div className="flex items-center gap-6 border-b border-stone-200">
				<button
					type="button"
					onClick={() => {
						setActiveTab("email");
						setReplyOpen(false);
						setReplyFeedback(null);
					}}
					className={`pb-3 text-base font-medium border-b-2 transition-colors inline-flex items-center gap-2 ${
						activeTab === "email"
							? "border-brand_secondary text-stone-900"
							: "border-transparent text-stone-600 hover:text-stone-900"
					}`}
				>
					<Mail className="w-4 h-4" />
					Webhuset Email
					{emailUnread > 0 && (
						<span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-sm font-semibold tabular-nums">
							{emailUnread}
						</span>
					)}
				</button>
				<button
					type="button"
					onClick={() => {
						setActiveTab("contact");
						setReplyOpen(false);
						setReplyFeedback(null);
					}}
					className={`pb-3 text-base font-medium border-b-2 transition-colors inline-flex items-center gap-2 ${
						activeTab === "contact"
							? "border-brand_secondary text-stone-900"
							: "border-transparent text-stone-600 hover:text-stone-900"
					}`}
				>
					<MessageSquareText className="w-4 h-4" />
					Contact Form
					{contactUnread > 0 && (
						<span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-sm font-semibold tabular-nums">
							{contactUnread}
						</span>
					)}
				</button>
			</div>

			{/* Webhuset Email Tab */}
			{activeTab === "email" && (
				<>
					{!statusLoading && !status?.connected ? (
						<div className="rounded-2xl border border-stone-200 bg-white shadow-sm p-8 sm:p-10 max-w-2xl">
							<div className="w-12 h-12 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700 mb-5">
								<InboxIcon className="w-6 h-6" />
							</div>
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
								Connect your Webhuset mailbox
							</h2>
							<p className="text-sm text-stone-600 mt-2 leading-relaxed">
								Link <strong className="text-stone-900">{sessionEmail}</strong> to read incoming mail
								and reply directly through Webhuset. Your password is verified live and encrypted with
								AES-256-GCM before saving.
							</p>
							<div className="mt-5 p-4 rounded-xl bg-stone-50/70 border border-stone-200 text-sm text-stone-700 space-y-1 tabular-nums">
								<p>
									<span className="font-medium text-stone-900">Incoming (IMAPS):</span>{" "}
									{status?.imapHost || "imap.webhuset.no"}:{status?.imapPort || 993} (SSL/TLS)
								</p>
								<p>
									<span className="font-medium text-stone-900">Outgoing (SMTP):</span>{" "}
									{status?.smtpHost || "smtp.webhuset.no"}:{status?.smtpPort || 465} (SSL/TLS)
								</p>
							</div>
							<button
								type="button"
								onClick={() => setSettingsOpen(true)}
								className="mt-6 h-12 px-6 rounded-lg bg-brand_secondary text-white text-base font-semibold hover:bg-red-800 transition-colors inline-flex items-center gap-2"
							>
								<Lock className="w-4 h-4" />
								Connect Webhuset Email
							</button>
						</div>
					) : (
						<div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
							{/* List pane */}
							<div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col bg-stone-50/40">
								<div className="p-4 border-b border-stone-200 space-y-3 bg-white">
									<div className="flex items-center gap-2">
										<button
											type="button"
											onClick={() => {
												setFolder("INBOX");
												setEmailPage(1);
												setSelectedEmailUid(null);
												setEmailDetail(null);
											}}
											className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors ${
												folder === "INBOX"
													? "bg-stone-900 text-white"
													: "bg-stone-100 text-stone-700 hover:bg-stone-200"
											}`}
										>
											Inbox
										</button>
										<button
											type="button"
											onClick={() => {
												setFolder("SENT");
												setEmailPage(1);
												setSelectedEmailUid(null);
												setEmailDetail(null);
											}}
											className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors ${
												folder === "SENT"
													? "bg-stone-900 text-white"
													: "bg-stone-100 text-stone-700 hover:bg-stone-200"
											}`}
										>
											Sent
										</button>
									</div>

									<form
										onSubmit={(e) => {
											e.preventDefault();
											setEmailPage(1);
											setEmailSearch(emailSearchInput.trim());
										}}
										className="flex gap-2"
									>
										<div className="relative flex-1">
											<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
											<input
												type="text"
												value={emailSearchInput}
												onChange={(e) => setEmailSearchInput(e.target.value)}
												placeholder="Search subject or sender..."
												className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
											/>
										</div>
										<button
											type="submit"
											className="h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50"
										>
											Search
										</button>
									</form>
								</div>

								{emailsError && (
									<div className="m-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
										<AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
										<span>{emailsError}</span>
									</div>
								)}

								<div className="flex-1 overflow-y-auto divide-y divide-stone-200 max-h-[540px]">
									{emailsLoading ? (
										<div className="p-8 text-center text-sm text-stone-500">
											Loading emails...
										</div>
									) : emails.length === 0 ? (
										<div className="p-8 text-center text-sm text-stone-500">
											No emails found in {folder === "INBOX" ? "Inbox" : "Sent"}.
										</div>
									) : (
										emails.map((msg) => {
											const isSelected = selectedEmailUid === msg.uid;
											return (
												<button
													key={msg.uid}
													type="button"
													onClick={() => openEmail(msg)}
													className={`w-full text-left px-4 py-3.5 transition-colors block ${
														isSelected
															? "bg-amber-50/60"
															: msg.isRead
																? "bg-white hover:bg-stone-50"
																: "bg-stone-50/80 hover:bg-amber-50/35"
													}`}
												>
													<div className="flex items-start justify-between gap-2">
														<div className="flex items-center gap-2 min-w-0">
															{!msg.isRead && folder === "INBOX" && (
																<span className="w-2 h-2 rounded-full bg-brand_secondary shrink-0" />
															)}
															<span
																className={`text-sm truncate ${
																	msg.isRead
																		? "font-medium text-stone-700"
																		: "font-semibold text-stone-900"
																}`}
															>
																{folder === "SENT"
																	? msg.to.join(", ") || "(No recipient)"
																	: msg.fromName}
															</span>
														</div>
														<span className="text-sm text-stone-500 tabular-nums shrink-0">
															{formatShortDate(msg.date)}
														</span>
													</div>
													<div className="flex items-center justify-between gap-2 mt-1">
														<p
															className={`text-base truncate ${
																msg.isRead
																	? "font-normal text-stone-800"
																	: "font-semibold text-stone-900"
															}`}
														>
															{msg.subject}
														</p>
														{msg.hasAttachments && (
															<Paperclip className="w-4 h-4 text-stone-400 shrink-0" />
														)}
													</div>
												</button>
											);
										})
									)}
								</div>

								{emailTotal > 25 && (
									<div className="p-3 border-t border-stone-200 bg-white flex items-center justify-between text-sm text-stone-600 tabular-nums">
										<span>
											Page {emailPage} of {totalPages}
										</span>
										<div className="flex gap-1.5">
											<button
												type="button"
												disabled={emailPage <= 1}
												onClick={() => setEmailPage((p) => Math.max(1, p - 1))}
												className="h-8 w-8 rounded-md border border-stone-300 flex items-center justify-center disabled:opacity-40 hover:bg-stone-50"
											>
												<ChevronLeft className="w-4 h-4" />
											</button>
											<button
												type="button"
												disabled={emailPage >= totalPages}
												onClick={() => setEmailPage((p) => Math.min(totalPages, p + 1))}
												className="h-8 w-8 rounded-md border border-stone-300 flex items-center justify-center disabled:opacity-40 hover:bg-stone-50"
											>
												<ChevronRight className="w-4 h-4" />
											</button>
										</div>
									</div>
								)}
							</div>

							{/* Detail pane */}
							<div className="lg:col-span-7 flex flex-col bg-white">
								{detailLoading ? (
									<div className="flex-1 flex items-center justify-center p-10 text-sm text-stone-500">
										Loading message...
									</div>
								) : !emailDetail ? (
									<div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-stone-500">
										<MailOpen className="w-10 h-10 text-stone-300 mb-3" />
										<p className="text-base font-medium text-stone-700">
											Select an email to read
										</p>
										<p className="text-sm text-stone-500 mt-1">
											Messages are loaded directly from {status?.imapHost || "imap.webhuset.no"}.
										</p>
									</div>
								) : (
									<div className="flex flex-col h-full">
										<div className="p-5 sm:p-6 border-b border-stone-200 space-y-3">
											<div className="flex flex-wrap items-start justify-between gap-3">
												<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
													{emailDetail.subject}
												</h2>
												<div className="flex items-center gap-2">
													<button
														type="button"
														onClick={() => openReplyForEmail(emailDetail)}
														className="h-9 px-3 rounded-lg bg-brand_secondary text-white text-sm font-medium hover:bg-red-800 inline-flex items-center gap-1.5"
													>
														<Reply className="w-4 h-4" />
														Reply
													</button>
													<button
														type="button"
														onClick={() => toggleEmailRead(emailDetail)}
														className="h-9 px-3 rounded-lg border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
													>
														{emailDetail.isRead ? "Mark unread" : "Mark read"}
													</button>
													<button
														type="button"
														onClick={() => deleteEmail(emailDetail.uid)}
														aria-label="Delete email"
														className="h-9 w-9 rounded-lg border border-stone-300 text-red-600 hover:bg-red-50 flex items-center justify-center"
													>
														<Trash2 className="w-4 h-4" />
													</button>
												</div>
											</div>

											<div className="text-sm text-stone-600 space-y-1">
												<p>
													<span className="font-medium text-stone-900">From:</span>{" "}
													{emailDetail.fromName}
													{emailDetail.fromEmail && emailDetail.fromName !== emailDetail.fromEmail
														? ` <${emailDetail.fromEmail}>`
														: ""}
												</p>
												{emailDetail.to.length > 0 && (
													<p>
														<span className="font-medium text-stone-900">To:</span>{" "}
														{emailDetail.to.join(", ")}
													</p>
												)}
												{emailDetail.cc.length > 0 && (
													<p>
														<span className="font-medium text-stone-900">Cc:</span>{" "}
														{emailDetail.cc.join(", ")}
													</p>
												)}
												<p className="tabular-nums">
													<span className="font-medium text-stone-900">Date:</span>{" "}
													{formatFullDate(emailDetail.date)}
												</p>
											</div>

											{emailDetail.attachments.length > 0 && (
												<div className="pt-2 flex flex-wrap gap-2">
													{emailDetail.attachments.map((att) => (
														<a
															key={att.index}
															href={`/api/inbox/emails/${emailDetail.uid}/attachments/${att.index}?folder=${folder}`}
															className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-sm text-stone-800 hover:bg-stone-100 transition-colors"
														>
															<Download className="w-3.5 h-3.5 text-stone-500" />
															<span className="truncate max-w-[200px]">{att.filename}</span>
															<span className="text-stone-500 tabular-nums">
																{formatFileSize(att.size)}
															</span>
														</a>
													))}
												</div>
											)}

											{emailDetail.html && (
												<div className="pt-1">
													<button
														type="button"
														onClick={() => setViewPlainText((v) => !v)}
														className="text-sm text-stone-600 hover:text-stone-900 underline"
													>
														{viewPlainText ? "Show HTML view" : "Show plain text"}
													</button>
												</div>
											)}
										</div>

										<div className="flex-1 min-h-[280px]">
											{emailDetail.html && !viewPlainText ? (
												<iframe
													title={emailDetail.subject}
													sandbox="allow-popups allow-popups-to-escape-sandbox"
													srcDoc={buildIframeDoc(emailDetail.html)}
													className="w-full h-full min-h-[340px] border-0 bg-white"
												/>
											) : (
												<pre className="p-6 text-sm text-stone-800 whitespace-pre-wrap font-sans leading-relaxed">
													{emailDetail.text || "(Empty message body)"}
												</pre>
											)}
										</div>

										{replyOpen && (
											<form
												onSubmit={sendReply}
												className="p-5 border-t border-stone-200 bg-stone-50/70 space-y-3"
											>
												<div className="flex items-center justify-between">
													<p className="text-sm font-semibold text-stone-900">
														Reply to {emailDetail.replyTo || emailDetail.fromEmail}
													</p>
													<button
														type="button"
														onClick={() => setReplyOpen(false)}
														className="text-stone-500 hover:text-stone-800"
													>
														<X className="w-4 h-4" />
													</button>
												</div>
												<input
													type="text"
													value={replySubject}
													onChange={(e) => setReplySubject(e.target.value)}
													required
													className="w-full h-11 px-3 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
													placeholder="Subject"
												/>
												<textarea
													value={replyBody}
													onChange={(e) => setReplyBody(e.target.value)}
													required
													rows={4}
													className="w-full px-3 py-2.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary resize-y"
													placeholder="Write your reply..."
												/>
												{replyFeedback && (
													<p
														className={`text-sm font-medium ${
															replyFeedback.type === "success"
																? "text-emerald-700"
																: "text-red-700"
														}`}
													>
														{replyFeedback.text}
													</p>
												)}
												<button
													type="submit"
													disabled={replySending}
													className="h-11 px-5 rounded-lg bg-brand_secondary text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50 inline-flex items-center gap-2"
												>
													<Send className="w-4 h-4" />
													{replySending ? "Sending..." : "Send Reply"}
												</button>
											</form>
										)}
									</div>
								)}
							</div>
						</div>
					)}
				</>
			)}

			{/* Contact Form Tab */}
			{activeTab === "contact" && (
				<div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
					<div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col bg-stone-50/40">
						<div className="p-4 border-b border-stone-200 bg-white">
							<form
								onSubmit={(e) => {
									e.preventDefault();
									setContactSearch(contactSearchInput.trim());
								}}
								className="flex gap-2"
							>
								<div className="relative flex-1">
									<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
									<input
										type="text"
										value={contactSearchInput}
										onChange={(e) => setContactSearchInput(e.target.value)}
										placeholder="Search sender or message..."
										className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
									/>
								</div>
								<button
									type="submit"
									className="h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50"
								>
									Search
								</button>
							</form>
						</div>

						{contactsError && (
							<div className="m-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
								<AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
								<span>{contactsError}</span>
							</div>
						)}

						<div className="flex-1 overflow-y-auto divide-y divide-stone-200 max-h-[560px]">
							{contactsLoading ? (
								<div className="p-8 text-center text-sm text-stone-500">
									Loading contact messages...
								</div>
							) : contacts.length === 0 ? (
								<div className="p-8 text-center text-sm text-stone-500">
									No contact form messages sent to {sessionEmail} yet.
								</div>
							) : (
								contacts.map((msg) => {
									const isSelected = selectedContactId === msg._id;
									return (
										<button
											key={msg._id}
											type="button"
											onClick={() => openContact(msg)}
											className={`w-full text-left px-4 py-3.5 transition-colors block ${
												isSelected
													? "bg-amber-50/60"
													: msg.isRead
														? "bg-white hover:bg-stone-50"
														: "bg-stone-50/80 hover:bg-amber-50/35"
											}`}
										>
											<div className="flex items-start justify-between gap-2">
												<div className="flex items-center gap-2 min-w-0">
													{!msg.isRead && (
														<span className="w-2 h-2 rounded-full bg-brand_secondary shrink-0" />
													)}
													<span
														className={`text-base truncate ${
															msg.isRead
																? "font-medium text-stone-800"
																: "font-semibold text-stone-900"
														}`}
													>
														{msg.name}
													</span>
												</div>
												<span className="text-sm text-stone-500 tabular-nums shrink-0">
													{formatShortDate(msg.createdAt)}
												</span>
											</div>
											<p className="text-sm text-stone-600 truncate mt-0.5">
												{msg.email}
												{msg.repliedAt ? " · Replied" : ""}
											</p>
											<p className="text-sm text-stone-700 line-clamp-2 mt-1">
												{msg.message}
											</p>
										</button>
									);
								})
							)}
						</div>
					</div>

					<div className="lg:col-span-7 flex flex-col bg-white">
						{!selectedContact ? (
							<div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-stone-500">
								<MessageSquareText className="w-10 h-10 text-stone-300 mb-3" />
								<p className="text-base font-medium text-stone-700">
									Select a contact form message
								</p>
								<p className="text-sm text-stone-500 mt-1">
									Showing submissions addressed to {sessionEmail}.
								</p>
							</div>
						) : (
							<div className="flex flex-col h-full">
								<div className="p-5 sm:p-6 border-b border-stone-200 space-y-3">
									<div className="flex flex-wrap items-start justify-between gap-3">
										<div>
											<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
												{selectedContact.name}
											</h2>
											<p className="text-sm text-stone-600 mt-0.5">
												{selectedContact.email} · {formatFullDate(selectedContact.createdAt)}
											</p>
										</div>
										<div className="flex items-center gap-2">
											<button
												type="button"
												onClick={() => openReplyForContact()}
												className="h-9 px-3 rounded-lg bg-brand_secondary text-white text-sm font-medium hover:bg-red-800 inline-flex items-center gap-1.5"
											>
												<Reply className="w-4 h-4" />
												Reply
											</button>
											<button
												type="button"
												onClick={() => toggleContactRead(selectedContact)}
												className="h-9 px-3 rounded-lg border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
											>
												{selectedContact.isRead ? "Mark unread" : "Mark read"}
											</button>
											<button
												type="button"
												onClick={() => deleteContact(selectedContact._id)}
												aria-label="Delete message"
												className="h-9 w-9 rounded-lg border border-stone-300 text-red-600 hover:bg-red-50 flex items-center justify-center"
											>
												<Trash2 className="w-4 h-4" />
											</button>
										</div>
									</div>
								</div>

								<div className="flex-1 p-6">
									<div className="rounded-xl border border-stone-200 bg-stone-50/70 p-5 text-base text-stone-900 whitespace-pre-wrap leading-relaxed">
										{selectedContact.message}
									</div>
								</div>

								{replyOpen && (
									<form
										onSubmit={sendReply}
										className="p-5 border-t border-stone-200 bg-stone-50/70 space-y-3"
									>
										<div className="flex items-center justify-between">
											<p className="text-sm font-semibold text-stone-900">
												Reply to {selectedContact.email}{" "}
												<span className="font-normal text-stone-600">
													({status?.connected ? "via Webhuset SMTP" : "via Resend"})
												</span>
											</p>
											<button
												type="button"
												onClick={() => setReplyOpen(false)}
												className="text-stone-500 hover:text-stone-800"
											>
												<X className="w-4 h-4" />
											</button>
										</div>
										<input
											type="text"
											value={replySubject}
											onChange={(e) => setReplySubject(e.target.value)}
											required
											className="w-full h-11 px-3 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
										/>
										<textarea
											value={replyBody}
											onChange={(e) => setReplyBody(e.target.value)}
											required
											rows={4}
											className="w-full px-3 py-2.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary resize-y"
											placeholder="Write your reply..."
										/>
										{replyFeedback && (
											<p
												className={`text-sm font-medium ${
													replyFeedback.type === "success"
														? "text-emerald-700"
														: "text-red-700"
												}`}
											>
												{replyFeedback.text}
											</p>
										)}
										<button
											type="submit"
											disabled={replySending}
											className="h-11 px-5 rounded-lg bg-brand_secondary text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50 inline-flex items-center gap-2"
										>
											<Send className="w-4 h-4" />
											{replySending ? "Sending..." : "Send Reply"}
										</button>
									</form>
								)}
							</div>
						)}
					</div>
				</div>
			)}

			{/* Webhuset Connection Settings Modal */}
			{settingsOpen && (
				<div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
					<div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white shadow-sm p-6 space-y-5">
						<div className="flex items-start justify-between gap-4">
							<div>
								<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
									Webhuset Email Connection
								</h2>
								<p className="text-sm text-stone-600 mt-1">
									Connect your mailbox for <strong className="text-stone-900">{sessionEmail}</strong>.
								</p>
							</div>
							<button
								type="button"
								onClick={() => setSettingsOpen(false)}
								className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100"
								aria-label="Close settings"
							>
								<X className="w-5 h-5" />
							</button>
						</div>

						<div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-700 space-y-1 tabular-nums">
							<p>
								<span className="font-medium text-stone-900">IMAP:</span>{" "}
								{status?.imapHost || "imap.webhuset.no"}:{status?.imapPort || 993} (SSL/TLS)
							</p>
							<p>
								<span className="font-medium text-stone-900">SMTP:</span>{" "}
								{status?.smtpHost || "smtp.webhuset.no"}:{smtpPortInput} (
								{smtpPortInput === 465 ? "SSL/TLS" : "STARTTLS"})
							</p>
							{status?.connected && (
								<p className="text-emerald-700 font-medium pt-1">
									Status: Connected ({status.source === "env" ? "server environment variable" : "saved encrypted password"})
								</p>
							)}
						</div>

						<form onSubmit={handleSaveCredentials} className="space-y-4">
							<div className="space-y-1.5">
								<label htmlFor="mailbox-password" className="text-sm font-medium text-stone-800 block">
									Webhuset Email Password <span className="text-brand_secondary">*</span>
								</label>
								<input
									id="mailbox-password"
									type="password"
									value={passwordInput}
									onChange={(e) => setPasswordInput(e.target.value)}
									required
									autoComplete="new-password"
									placeholder="Enter your Webhuset email password"
									className="w-full h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
								/>
							</div>

							<div className="space-y-1.5">
								<label htmlFor="smtp-port" className="text-sm font-medium text-stone-800 block">
									Outgoing SMTP Port
								</label>
								<select
									id="smtp-port"
									value={smtpPortInput}
									onChange={(e) => setSmtpPortInput(Number(e.target.value))}
									className="w-full h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary"
								>
									<option value={465}>465 (SSL/TLS — Recommended)</option>
									<option value={587}>587 (STARTTLS)</option>
								</select>
							</div>

							{credsError && (
								<div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
									{credsError}
								</div>
							)}
							{credsSuccess && (
								<div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
									{credsSuccess}
								</div>
							)}

							<p className="text-sm text-stone-500">
								Passwords are tested against Webhuset before saving and stored encrypted using
								AES-256-GCM. Only your signed-in account can access this mailbox.
							</p>

							<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
								{status?.source === "database" ? (
									<button
										type="button"
										onClick={handleDisconnect}
										disabled={savingCreds}
										className="h-11 px-4 rounded-lg border border-red-200 text-red-700 text-sm font-medium hover:bg-red-50 inline-flex items-center gap-2 disabled:opacity-50"
									>
										<Unplug className="w-4 h-4" />
										Disconnect
									</button>
								) : (
									<span />
								)}
								<div className="flex items-center gap-2.5">
									<button
										type="button"
										onClick={() => setSettingsOpen(false)}
										className="h-11 px-4 rounded-lg border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
									>
										Close
									</button>
									<button
										type="submit"
										disabled={savingCreds}
										className="h-11 px-5 rounded-lg bg-brand_secondary text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
									>
										{savingCreds ? "Verifying..." : "Verify & Save"}
									</button>
								</div>
							</div>
						</form>
					</div>
				</div>
			)}
		</div>
	);
}
