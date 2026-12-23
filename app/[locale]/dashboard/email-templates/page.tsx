"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import {
	Check,
	Code2,
	Copy,
	Eye,
	Monitor,
	Pencil,
	RotateCcw,
	Save,
	Search,
	Send,
	Smartphone,
} from "lucide-react";
import UniversalLoader from "@/components/ui/UniversalLoader";
import EmailRichTextEditor from "@/components/dashboard/EmailRichTextEditor";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	EMAIL_TEMPLATE_CATEGORIES,
	HEADER_THEME_PRESETS,
	type EmailTemplateCategory,
	type EmailTemplateDefinition,
	type EmailTemplateEditorDraft,
	type EmailTemplateLanguage,
	type ResolvedEmailTemplate,
} from "@/lib/emailTemplates/types";
import { renderSamplePreview } from "@/lib/emailTemplates/renderer";

interface TemplateEntry {
	definition: EmailTemplateDefinition;
	resolved: ResolvedEmailTemplate;
	resolvedByLanguage: Record<EmailTemplateLanguage, ResolvedEmailTemplate>;
}

function toDraft(resolved: ResolvedEmailTemplate): EmailTemplateEditorDraft {
	return {
		subject: resolved.subject,
		headerTitle: resolved.headerTitle,
		headerSubtitle: resolved.headerSubtitle,
		headerBadge: resolved.headerBadge || "",
		headerBackground: resolved.headerBackground,
		bodyHtml: resolved.bodyHtml,
		footerText: resolved.footerText,
	};
}

function draftsEqual(a: EmailTemplateEditorDraft | null, b: EmailTemplateEditorDraft | null): boolean {
	if (!a || !b) return true;
	return (
		a.subject === b.subject &&
		a.headerTitle === b.headerTitle &&
		a.headerSubtitle === b.headerSubtitle &&
		a.headerBadge === b.headerBadge &&
		a.headerBackground === b.headerBackground &&
		a.bodyHtml === b.bodyHtml &&
		a.footerText === b.footerText
	);
}

export default function EmailTemplatesDashboardPage() {
	const { data: session } = useSession();

	const [templates, setTemplates] = useState<TemplateEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const [activeCategory, setActiveCategory] = useState<EmailTemplateCategory>("membership");
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedKey, setSelectedKey] = useState<string>("");
	const [activeLanguage, setActiveLanguage] = useState<EmailTemplateLanguage>("en");
	const [workspaceTab, setWorkspaceTab] = useState<"edit" | "preview" | "source">("edit");
	const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");

	const [draft, setDraft] = useState<EmailTemplateEditorDraft | null>(null);
	const [syncVersion, setSyncVersion] = useState(0);
	const [saving, setSaving] = useState(false);
	const [resetting, setResetting] = useState(false);
	const [resetDialogOpen, setResetDialogOpen] = useState(false);

	const [testDialogOpen, setTestDialogOpen] = useState(false);
	const [testRecipient, setTestRecipient] = useState("");
	const [sendingTest, setSendingTest] = useState(false);

	const [copiedHtml, setCopiedHtml] = useState(false);
	const [pendingKey, setPendingKey] = useState<string | null>(null);
	const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

	const subjectInputRef = useRef<HTMLInputElement | null>(null);

	const fetchTemplates = useCallback(async () => {
		try {
			setLoading(true);
			setError(null);
			const res = await fetch("/api/admin/email-templates", { cache: "no-store" });
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to load email templates");
			const list: TemplateEntry[] = data.templates || [];
			setTemplates(list);
			setSelectedKey((prev) => {
				if (prev && list.some((t) => t.definition.key === prev)) return prev;
				const firstInCat = list.find((t) => t.definition.category === "membership") || list[0];
				return firstInCat?.definition.key || "";
			});
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load email templates");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchTemplates();
	}, [fetchTemplates]);

	useEffect(() => {
		if (session?.user?.email && !testRecipient) {
			setTestRecipient(session.user.email);
		}
	}, [session?.user?.email, testRecipient]);

	const selectedEntry = useMemo(
		() => templates.find((t) => t.definition.key === selectedKey) || null,
		[templates, selectedKey],
	);

	const selectedResolved = useMemo(() => {
		if (!selectedEntry) return null;
		return selectedEntry.resolvedByLanguage?.[activeLanguage] || selectedEntry.resolved;
	}, [selectedEntry, activeLanguage]);

	// Initialize draft when selected template or language changes
	useEffect(() => {
		if (!selectedResolved) return;
		setDraft(toDraft(selectedResolved));
		setSyncVersion((v) => v + 1);
	}, [selectedResolved]);

	const baselineDraft = useMemo(
		() => (selectedResolved ? toDraft(selectedResolved) : null),
		[selectedResolved],
	);

	const isDirty = useMemo(() => !draftsEqual(draft, baselineDraft), [draft, baselineDraft]);

	const categoryCounts = useMemo(() => {
		const counts = new Map<EmailTemplateCategory, number>();
		for (const cat of EMAIL_TEMPLATE_CATEGORIES) {
			counts.set(cat.id, 0);
		}
		for (const entry of templates) {
			counts.set(entry.definition.category, (counts.get(entry.definition.category) || 0) + 1);
		}
		return counts;
	}, [templates]);

	const customizedTotal = useMemo(
		() =>
			templates.filter(
				(t) =>
					t.resolvedByLanguage?.en?.isCustomized ||
					t.resolvedByLanguage?.ne?.isCustomized ||
					t.resolved.isCustomized,
			).length,
		[templates],
	);

	const visibleTemplates = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		if (q) {
			return templates.filter(
				(t) =>
					t.definition.name.toLowerCase().includes(q) ||
					t.definition.description.toLowerCase().includes(q) ||
					t.definition.key.toLowerCase().includes(q) ||
					t.definition.recipientType.toLowerCase().includes(q) ||
					t.resolved.subject.toLowerCase().includes(q),
			);
		}
		return templates.filter((t) => t.definition.category === activeCategory);
	}, [templates, activeCategory, searchQuery]);

	const livePreview = useMemo(() => {
		if (!selectedEntry || !draft) return null;
		return renderSamplePreview(selectedEntry.definition, draft, activeLanguage);
	}, [selectedEntry, draft, activeLanguage]);

	const activeCategoryMeta = useMemo(
		() => EMAIL_TEMPLATE_CATEGORIES.find((c) => c.id === activeCategory),
		[activeCategory],
	);

	const selectTemplateImmediately = (key: string) => {
		const entry = templates.find((t) => t.definition.key === key);
		if (entry && entry.definition.category !== activeCategory && !searchQuery.trim()) {
			setActiveCategory(entry.definition.category);
		}
		setSelectedKey(key);
	};

	const handleSelectTemplate = (key: string) => {
		if (key === selectedKey) return;
		if (isDirty) {
			setPendingKey(key);
			setDiscardDialogOpen(true);
			return;
		}
		selectTemplateImmediately(key);
	};

	const handleCategoryChange = (category: EmailTemplateCategory) => {
		setActiveCategory(category);
		setSearchQuery("");
		if (!isDirty) {
			const first = templates.find((t) => t.definition.category === category);
			if (first) setSelectedKey(first.definition.key);
		}
	};

	const updateDraftField = <K extends keyof EmailTemplateEditorDraft>(
		field: K,
		value: EmailTemplateEditorDraft[K],
	) => {
		setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
	};

	const insertVariableIntoSubject = (tokenKey: string) => {
		if (!draft) return;
		const token = `{{${tokenKey}}}`;
		const el = subjectInputRef.current;
		if (!el) {
			updateDraftField("subject", `${draft.subject}${token}`);
			return;
		}
		const start = el.selectionStart ?? draft.subject.length;
		const end = el.selectionEnd ?? draft.subject.length;
		const next = draft.subject.slice(0, start) + token + draft.subject.slice(end);
		updateDraftField("subject", next);
		requestAnimationFrame(() => {
			el.focus();
			el.setSelectionRange(start + token.length, start + token.length);
		});
	};

	const handleSave = async () => {
		if (!selectedEntry || !draft) return;
		if (!draft.subject.trim()) {
			toast.error("Subject line cannot be empty.");
			return;
		}
		if (!draft.bodyHtml.trim()) {
			toast.error("Email body cannot be empty.");
			return;
		}

		try {
			setSaving(true);
			const res = await fetch(`/api/admin/email-templates/${encodeURIComponent(selectedEntry.definition.key)}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ...draft, language: activeLanguage }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to save template");

			setTemplates((prev) =>
				prev.map((item) => {
					if (item.definition.key !== selectedEntry.definition.key) return item;
					const nextByLang = {
						...item.resolvedByLanguage,
						[activeLanguage]: data.resolved,
					};
					return {
						definition: data.definition,
						resolved: nextByLang.en || data.resolved,
						resolvedByLanguage: nextByLang,
					};
				}),
			);
			setDraft(toDraft(data.resolved));
			setSyncVersion((v) => v + 1);
			toast.success(`Saved "${selectedEntry.definition.name}" (${activeLanguage === "ne" ? "Nepali" : "English"})`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save template");
		} finally {
			setSaving(false);
		}
	};

	const handleReset = async () => {
		if (!selectedEntry) return;
		try {
			setResetting(true);
			const res = await fetch(
				`/api/admin/email-templates/${encodeURIComponent(selectedEntry.definition.key)}?language=${activeLanguage}`,
				{
					method: "DELETE",
				},
			);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to reset template");

			setTemplates((prev) =>
				prev.map((item) => {
					if (item.definition.key !== selectedEntry.definition.key) return item;
					const nextByLang = {
						...item.resolvedByLanguage,
						[activeLanguage]: data.resolved,
					};
					return {
						definition: data.definition,
						resolved: nextByLang.en || data.resolved,
						resolvedByLanguage: nextByLang,
					};
				}),
			);
			setDraft(toDraft(data.resolved));
			setSyncVersion((v) => v + 1);
			setResetDialogOpen(false);
			toast.success(`Reset ${activeLanguage === "ne" ? "Nepali" : "English"} version to default.`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to reset template");
		} finally {
			setResetting(false);
		}
	};

	const handleSendTest = async () => {
		if (!selectedEntry || !draft) return;
		const to = testRecipient.trim();
		if (!to) {
			toast.error("Please enter a recipient email address.");
			return;
		}
		try {
			setSendingTest(true);
			const res = await fetch(`/api/admin/email-templates/${encodeURIComponent(selectedEntry.definition.key)}/test`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ to, language: activeLanguage, draft }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to send test email");
			toast.success(`Test email sent to ${data.sentTo}`);
			setTestDialogOpen(false);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to send test email");
		} finally {
			setSendingTest(false);
		}
	};

	const handleCopyFullHtml = async () => {
		if (!livePreview) return;
		try {
			await navigator.clipboard.writeText(livePreview.html);
			setCopiedHtml(true);
			toast.success("Full HTML copied to clipboard.");
			setTimeout(() => setCopiedHtml(false), 1800);
		} catch {
			toast.error("Could not copy HTML.");
		}
	};

	if (loading) {
		return (
			<div className="flex items-center justify-center min-h-[60vh]">
				<UniversalLoader text="Loading email templates..." />
			</div>
		);
	}

	if (error) {
		return (
			<div className="bg-white border border-stone-200 rounded-xl p-8 text-center space-y-4">
				<p className="text-base text-red-700 font-medium">{error}</p>
				<button
					type="button"
					onClick={fetchTemplates}
					className="h-11 px-5 bg-brand_secondary text-white text-base font-medium rounded-lg hover:bg-red-800 transition-colors"
				>
					Try Again
				</button>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{/* Page Header */}
			<div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
				<div>
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						Email Templates
					</h1>
					<div className="h-1 w-14 bg-amber-500/80 mt-3 mb-3 rounded-full" />
					<p className="text-sm text-stone-600 max-w-2xl">
						Edit automated temple emails in a rich text editor while keeping each email&apos;s original layout intact. Changes apply immediately after saving.
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-3 text-sm text-stone-600 tabular-nums">
					<span className="px-3 py-1.5 bg-white border border-stone-200 rounded-lg shadow-sm">
						<strong className="text-stone-900">{templates.length}</strong> templates
					</span>
					<span className="px-3 py-1.5 bg-amber-50 border border-amber-200/80 text-amber-900 rounded-lg">
						<strong>{customizedTotal}</strong> customized
					</span>
				</div>
			</div>

			{/* Category Tabs & Search */}
			<div className="bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
				<div className="flex flex-col xl:flex-row xl:items-center xl:justify-between border-b border-stone-200 px-4 pt-2 gap-3">
					<div className="flex items-center gap-1 overflow-x-auto pb-0 -mb-px">
						{EMAIL_TEMPLATE_CATEGORIES.map((cat) => {
							const active = !searchQuery.trim() && activeCategory === cat.id;
							const count = categoryCounts.get(cat.id) || 0;
							return (
								<button
									key={cat.id}
									type="button"
									onClick={() => handleCategoryChange(cat.id)}
									className={`whitespace-nowrap px-3.5 py-3 text-sm font-medium border-b-2 transition-colors ${
										active
											? "border-brand_secondary text-brand_secondary"
											: "border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-300"
									}`}
								>
									{cat.shortLabel}
									<span className="ml-1.5 text-sm text-stone-500 tabular-nums">
										({count})
									</span>
								</button>
							);
						})}
					</div>

					<div className="relative pb-2 xl:pb-1.5 xl:w-72 shrink-0">
						<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
						<input
							type="search"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder="Search all email types..."
							className="w-full h-10 pl-9 pr-3 text-sm bg-stone-50/70 border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
						/>
					</div>
				</div>

				{/* Two-column Workspace */}
				<div className="grid grid-cols-1 lg:grid-cols-12 min-h-[700px]">
					{/* Left List */}
					<aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-stone-200 bg-stone-50/60">
						<div className="px-4 py-3 border-b border-stone-200/80">
							<p className="text-sm font-semibold text-stone-900">
								{searchQuery.trim()
									? `Search Results (${visibleTemplates.length})`
									: activeCategoryMeta?.label}
							</p>
							{!searchQuery.trim() && activeCategoryMeta && (
								<p className="text-sm text-stone-600 mt-0.5">
									{activeCategoryMeta.description}
								</p>
							)}
						</div>

						<div className="divide-y divide-stone-200/80 max-h-[420px] lg:max-h-[820px] overflow-y-auto">
							{visibleTemplates.length === 0 ? (
								<div className="p-6 text-center text-sm text-stone-500">
									No email templates match &ldquo;{searchQuery}&rdquo;.
								</div>
							) : (
								visibleTemplates.map((entry) => {
									const isSelected = entry.definition.key === selectedKey;
									return (
										<button
											key={entry.definition.key}
											type="button"
											onClick={() => handleSelectTemplate(entry.definition.key)}
											className={`w-full text-left px-4 py-3.5 transition-colors ${
												isSelected
													? "bg-amber-50/50 border-l-4 border-brand_secondary"
													: "hover:bg-stone-100/80 border-l-4 border-transparent"
											}`}
										>
											<div className="flex items-start justify-between gap-2">
												<span className="text-base font-semibold text-stone-900 leading-snug">
													{entry.definition.name}
												</span>
											</div>
											<p className="text-sm text-stone-600 mt-1 line-clamp-2">
												{entry.definition.description}
											</p>
											<div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-sm text-stone-500">
												<span>{entry.definition.recipientType}</span>
												{(entry.resolvedByLanguage?.en?.isCustomized ||
													entry.resolvedByLanguage?.ne?.isCustomized) && (
													<>
														<span>·</span>
														<span className="text-amber-900 font-medium">
															{[
																entry.resolvedByLanguage?.en?.isCustomized ? "EN" : "",
																entry.resolvedByLanguage?.ne?.isCustomized ? "NE" : "",
															]
																.filter(Boolean)
																.join("/")}{" "}
															customized
														</span>
													</>
												)}
											</div>
										</button>
									);
								})
							)}
						</div>
					</aside>

					{/* Right Editor & Preview */}
					<main className="lg:col-span-8 xl:col-span-9 flex flex-col bg-white">
						{!selectedEntry || !draft || !livePreview ? (
							<div className="flex-1 flex items-center justify-center p-12 text-stone-500 text-base">
								Select an email template from the list to view and edit it.
							</div>
						) : (
							<>
								{/* Selected Template Header */}
								<div className="px-5 py-4 border-b border-stone-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
									<div className="min-w-0">
										<div className="flex flex-wrap items-center gap-2.5">
											<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
												{selectedEntry.definition.name}
											</h2>
											{selectedResolved?.isCustomized ? (
												<span className="px-2.5 py-0.5 text-sm font-medium bg-amber-50 border border-amber-200/80 text-amber-900 rounded-md">
													{activeLanguage.toUpperCase()} Customized
												</span>
											) : (
												<span className="px-2.5 py-0.5 text-sm font-medium bg-stone-100 border border-stone-200 text-stone-700 rounded-md">
													{activeLanguage.toUpperCase()} Default
												</span>
											)}
											{isDirty && (
												<span className="text-sm font-medium text-brand_secondary">
													Unsaved changes
												</span>
											)}
										</div>
										<p className="text-sm text-stone-600 mt-1">
											{selectedEntry.definition.description}
											{selectedResolved?.isCustomized && selectedResolved.updatedAt && (
												<span className="ml-2 text-stone-500 tabular-nums">
													· Last updated{" "}
													{new Date(selectedResolved.updatedAt).toLocaleDateString("en-GB", {
														day: "numeric",
														month: "short",
														year: "numeric",
													})}
													{selectedResolved.updatedBy?.name
														? ` by ${selectedResolved.updatedBy.name}`
														: ""}
												</span>
											)}
										</p>
									</div>

									{/* Language & Sub-view Switchers */}
									<div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
										<div className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-100/80 p-1">
											{(
												[
													{ id: "en", label: "English" },
													{ id: "ne", label: "नेपाली" },
												] as const
											).map((langOption) => {
												const active = activeLanguage === langOption.id;
												return (
													<button
														key={langOption.id}
														type="button"
														onClick={() => {
															if (langOption.id === activeLanguage) return;
															if (isDirty) {
																toast.error("Please save or discard your current edits before switching language.");
																return;
															}
															setActiveLanguage(langOption.id);
														}}
														className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
															active
																? "bg-brand_secondary text-white shadow-sm"
																: "text-stone-700 hover:text-stone-900"
														}`}
													>
														{langOption.label}
													</button>
												);
											})}
										</div>

										<div className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-1">
										<button
											type="button"
											onClick={() => setWorkspaceTab("edit")}
											className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
												workspaceTab === "edit"
													? "bg-white text-stone-900 shadow-sm"
													: "text-stone-600 hover:text-stone-900"
											}`}
										>
											<Pencil className="w-4 h-4" />
											Edit
										</button>
										<button
											type="button"
											onClick={() => setWorkspaceTab("preview")}
											className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
												workspaceTab === "preview"
													? "bg-white text-stone-900 shadow-sm"
													: "text-stone-600 hover:text-stone-900"
											}`}
										>
											<Eye className="w-4 h-4" />
											Preview
										</button>
										<button
											type="button"
											onClick={() => setWorkspaceTab("source")}
											className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
												workspaceTab === "source"
													? "bg-white text-stone-900 shadow-sm"
													: "text-stone-600 hover:text-stone-900"
											}`}
										>
											<Code2 className="w-4 h-4" />
											Full HTML
										</button>
										</div>
									</div>
								</div>

								{/* Workspace Content */}
								<div className="flex-1 p-5 space-y-6">
									{selectedEntry.definition.notes && (
										<div className="bg-amber-50/70 border border-amber-200/80 text-amber-900 rounded-lg px-4 py-3 text-sm">
											{selectedEntry.definition.notes}
										</div>
									)}

									{workspaceTab === "edit" && (
										<div className="space-y-6">
											{/* Subject Line */}
											<div className="space-y-2">
												<label className="block text-sm font-semibold text-stone-900">
													Subject Line <span className="text-brand_secondary">*</span>
												</label>
												<input
													ref={subjectInputRef}
													type="text"
													value={draft.subject}
													onChange={(e) => updateDraftField("subject", e.target.value)}
													className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
												/>
												{selectedEntry.definition.variables.some((v) => !v.isBlock) && (
													<div className="flex flex-wrap items-center gap-1.5 pt-0.5">
														<span className="text-sm text-stone-500 mr-1">Insert in subject:</span>
														{selectedEntry.definition.variables
															.filter((v) => !v.isBlock)
															.map((v) => (
																<button
																	key={v.key}
																	type="button"
																	onClick={() => insertVariableIntoSubject(v.key)}
																	className="px-2 py-0.5 text-sm font-mono bg-stone-50 border border-stone-200 text-stone-700 rounded hover:border-brand_secondary hover:text-brand_secondary transition-colors"
																>
																	{`{{${v.key}}}`}
																</button>
															))}
													</div>
												)}
											</div>

											{/* Header Layout Settings */}
											{selectedEntry.definition.hasHeader && (
												<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 space-y-4">
													<div className="flex items-center justify-between gap-2">
														<h3 className="text-base font-semibold text-stone-900">
															Email Header Banner
														</h3>
														<span className="text-sm text-stone-500">
															Layout shell is preserved automatically
														</span>
													</div>

													<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
														<div className="space-y-1.5">
															<label className="block text-sm font-medium text-stone-700">
																Header Title
															</label>
															<input
																type="text"
																value={draft.headerTitle}
																onChange={(e) => updateDraftField("headerTitle", e.target.value)}
																className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
															/>
														</div>
														<div className="space-y-1.5">
															<label className="block text-sm font-medium text-stone-700">
																Header Subtitle
															</label>
															<input
																type="text"
																value={draft.headerSubtitle}
																onChange={(e) => updateDraftField("headerSubtitle", e.target.value)}
																placeholder="Optional subtitle"
																className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
															/>
														</div>
													</div>

													{selectedEntry.definition.headerBadge !== undefined && (
														<div className="space-y-1.5 max-w-md">
															<label className="block text-sm font-medium text-stone-700">
																Top Badge Label (optional)
															</label>
															<input
																type="text"
																value={draft.headerBadge}
																onChange={(e) => updateDraftField("headerBadge", e.target.value)}
																placeholder="e.g. Confirmation"
																className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
															/>
														</div>
													)}

													{/* Header Color Theme Presets */}
													<div className="space-y-2">
														<label className="block text-sm font-medium text-stone-700">
															Header Theme Color
														</label>
														<div className="flex flex-wrap items-center gap-2">
															{HEADER_THEME_PRESETS.map((preset) => {
																const isSelected = draft.headerBackground === preset.background;
																return (
																	<button
																		key={preset.id}
																		type="button"
																		title={preset.label}
																		onClick={() => updateDraftField("headerBackground", preset.background)}
																		className={`w-8 h-8 rounded-md border transition-transform hover:scale-105 ${
																			isSelected
																				? "ring-2 ring-offset-2 ring-brand_secondary border-stone-900"
																				: "border-stone-300"
																		}`}
																		style={{ background: preset.background }}
																	/>
																);
															})}
														</div>
													</div>
												</div>
											)}

											{/* Rich Text Body Editor */}
											<div className="space-y-2">
												<label className="block text-sm font-semibold text-stone-900">
													Email Body <span className="text-brand_secondary">*</span>
												</label>
												<EmailRichTextEditor
													value={draft.bodyHtml}
													onChange={(html) => updateDraftField("bodyHtml", html)}
													variables={selectedEntry.definition.variables}
													syncKey={`${selectedEntry.definition.key}-${activeLanguage}-${syncVersion}`}
												/>
											</div>

											{/* Footer Text */}
											{selectedEntry.definition.hasFooter && (
												<div className="space-y-1.5">
													<label className="block text-sm font-semibold text-stone-900">
														Footer Text
													</label>
													<input
														type="text"
														value={draft.footerText}
														onChange={(e) => updateDraftField("footerText", e.target.value)}
														className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
													/>
												</div>
											)}
										</div>
									)}

									{workspaceTab === "preview" && (
										<div className="space-y-4">
											{/* Preview Controls */}
											<div className="flex flex-wrap items-center justify-between gap-3">
												<p className="text-sm text-stone-600">
													Live preview rendered with realistic sample data and the exact HTML email layout sent by Resend.
												</p>
												<div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-1">
													<button
														type="button"
														onClick={() => setPreviewViewport("desktop")}
														className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
															previewViewport === "desktop"
																? "bg-white text-stone-900 shadow-sm"
																: "text-stone-600 hover:text-stone-900"
														}`}
													>
														<Monitor className="w-4 h-4" />
														Desktop
													</button>
													<button
														type="button"
														onClick={() => setPreviewViewport("mobile")}
														className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
															previewViewport === "mobile"
																? "bg-white text-stone-900 shadow-sm"
																: "text-stone-600 hover:text-stone-900"
														}`}
													>
														<Smartphone className="w-4 h-4" />
														Mobile
													</button>
												</div>
											</div>

											{/* Inbox Envelope Frame */}
											<div className="border border-stone-200 rounded-xl overflow-hidden shadow-sm bg-stone-100/70">
												<div className="bg-white border-b border-stone-200 px-5 py-3.5 space-y-1 text-sm">
													<div className="flex gap-2">
														<span className="text-stone-500 w-16 shrink-0">From:</span>
														<span className="text-stone-900 font-medium">
															Pashupatinath Norway Temple &lt;post@nepalihindu.no&gt;
														</span>
													</div>
													<div className="flex gap-2">
														<span className="text-stone-500 w-16 shrink-0">To:</span>
														<span className="text-stone-700">
															{selectedEntry.definition.recipientType} (Sample Preview)
														</span>
													</div>
													<div className="flex gap-2">
														<span className="text-stone-500 w-16 shrink-0">Subject:</span>
														<span className="text-stone-900 font-semibold">
															{livePreview.subject}
														</span>
													</div>
												</div>

												<div className="p-4 sm:p-6 flex justify-center">
													<iframe
														key={`${selectedEntry.definition.key}-${previewViewport}`}
														title={`Preview of ${selectedEntry.definition.name}`}
														sandbox="allow-same-origin"
														srcDoc={livePreview.html}
														className="bg-white border border-stone-200 rounded-lg shadow-sm transition-all duration-200"
														style={{
															width: previewViewport === "mobile" ? "375px" : "100%",
															maxWidth: previewViewport === "mobile" ? "375px" : "760px",
															height: "700px",
														}}
													/>
												</div>
											</div>
										</div>
									)}

									{workspaceTab === "source" && (
										<div className="space-y-3">
											<div className="flex flex-wrap items-center justify-between gap-2">
												<p className="text-sm text-stone-600">
													Complete compiled email HTML document (sample data applied).
												</p>
												<button
													type="button"
													onClick={handleCopyFullHtml}
													className="inline-flex items-center gap-1.5 h-9 px-3.5 text-sm font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-50 transition-colors"
												>
													{copiedHtml ? (
														<Check className="w-4 h-4 text-emerald-700" />
													) : (
														<Copy className="w-4 h-4" />
													)}
													{copiedHtml ? "Copied" : "Copy HTML"}
												</button>
											</div>
											<pre className="p-4 rounded-xl bg-stone-900 text-stone-100 text-sm font-mono overflow-x-auto max-h-[680px] leading-relaxed">
												{livePreview.html}
											</pre>
										</div>
									)}
								</div>

								{/* Bottom Action Bar */}
								<div className="sticky bottom-0 z-10 border-t border-stone-200 bg-stone-50/95 backdrop-blur px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
									<div className="flex flex-wrap items-center gap-2">
										<button
											type="button"
											onClick={() => setTestDialogOpen(true)}
											className="inline-flex items-center gap-2 h-11 px-4 text-base font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-100 transition-colors"
										>
											<Send className="w-4 h-4" />
											Send Test Email
										</button>
										<button
											type="button"
											disabled={!selectedResolved?.isCustomized || resetting}
											onClick={() => setResetDialogOpen(true)}
											className="inline-flex items-center gap-2 h-11 px-4 text-base font-medium bg-white border border-stone-300 text-stone-700 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-45 disabled:pointer-events-none transition-colors"
										>
											<RotateCcw className="w-4 h-4" />
											Reset to Default
										</button>
									</div>

									<div className="flex items-center gap-3">
										{isDirty && (
											<button
												type="button"
												onClick={() => {
													if (baselineDraft) {
														setDraft(baselineDraft);
														setSyncVersion((v) => v + 1);
													}
												}}
												className="h-11 px-3 text-sm font-medium text-stone-600 hover:text-stone-900"
											>
												Discard
											</button>
										)}
										<button
											type="button"
											disabled={saving || !isDirty}
											onClick={handleSave}
											className="inline-flex items-center gap-2 h-12 px-6 text-base font-semibold bg-brand_secondary text-white rounded-lg hover:bg-red-800 disabled:opacity-50 disabled:pointer-events-none transition-colors"
										>
											<Save className="w-4 h-4" />
											{saving ? "Saving..." : "Save Changes"}
										</button>
									</div>
								</div>
							</>
						)}
					</main>
				</div>
			</div>

			{/* Send Test Email Dialog */}
			<Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
				<DialogContent className="sm:max-w-md bg-white border-stone-200">
					<DialogHeader>
						<DialogTitle className="text-xl font-semibold text-stone-900">
							Send Test Email
						</DialogTitle>
						<DialogDescription className="text-sm text-stone-600">
							Sends your current editor content (including unsaved edits) filled with sample data. The subject is prefixed with <code>[TEST]</code>.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2 py-2">
						<label className="block text-sm font-medium text-stone-700">
							Recipient Email Address <span className="text-brand_secondary">*</span>
						</label>
						<input
							type="email"
							value={testRecipient}
							onChange={(e) => setTestRecipient(e.target.value)}
							placeholder="admin@nepalihindu.no"
							className="w-full h-11 px-3.5 text-base bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:border-brand_secondary focus:ring-2 focus:ring-brand_secondary/15"
						/>
					</div>
					<DialogFooter className="gap-2 sm:gap-0">
						<button
							type="button"
							onClick={() => setTestDialogOpen(false)}
							className="h-11 px-4 text-base font-medium text-stone-700 hover:bg-stone-100 rounded-lg"
						>
							Cancel
						</button>
						<button
							type="button"
							disabled={sendingTest}
							onClick={handleSendTest}
							className="inline-flex items-center justify-center gap-2 h-11 px-5 text-base font-semibold bg-brand_secondary text-white rounded-lg hover:bg-red-800 disabled:opacity-50"
						>
							<Send className="w-4 h-4" />
							{sendingTest ? "Sending..." : "Send Test"}
						</button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Reset to Default Confirmation */}
			<AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
				<AlertDialogContent className="bg-white border-stone-200">
					<AlertDialogHeader>
						<AlertDialogTitle className="text-xl font-semibold text-stone-900">
							Reset template to default?
						</AlertDialogTitle>
						<AlertDialogDescription className="text-sm text-stone-600">
							This removes your saved customization for <strong>{selectedEntry?.definition.name}</strong> and restores the original built-in email layout and copy immediately.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel className="h-11 text-base border-stone-300">
							Cancel
						</AlertDialogCancel>
						<AlertDialogAction
							onClick={handleReset}
							disabled={resetting}
							className="h-11 text-base bg-red-700 hover:bg-red-800 text-white"
						>
							{resetting ? "Resetting..." : "Reset to Default"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Unsaved Changes Confirmation when switching templates */}
			<AlertDialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
				<AlertDialogContent className="bg-white border-stone-200">
					<AlertDialogHeader>
						<AlertDialogTitle className="text-xl font-semibold text-stone-900">
							Discard unsaved changes?
						</AlertDialogTitle>
						<AlertDialogDescription className="text-sm text-stone-600">
							You have unsaved edits on <strong>{selectedEntry?.definition.name}</strong>. Switching templates will discard those edits.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel
							onClick={() => setPendingKey(null)}
							className="h-11 text-base border-stone-300"
						>
							Keep Editing
						</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								if (pendingKey) {
									selectTemplateImmediately(pendingKey);
									setPendingKey(null);
								}
								setDiscardDialogOpen(false);
							}}
							className="h-11 text-base bg-brand_secondary hover:bg-red-800 text-white"
						>
							Discard &amp; Switch
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
