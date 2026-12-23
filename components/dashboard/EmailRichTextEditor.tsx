"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	Bold,
	Code2,
	Eye,
	Heading2,
	Heading3,
	Italic,
	Link2,
	List,
	ListOrdered,
	Minus,
	Palette,
	Pilcrow,
	Redo2,
	RemoveFormatting,
	Strikethrough,
	Underline,
	Undo2,
} from "lucide-react";
import type { EmailTemplateVariable } from "@/lib/emailTemplates/types";

interface EmailRichTextEditorProps {
	value: string;
	onChange: (html: string) => void;
	variables: EmailTemplateVariable[];
	/** Increment or change when switching templates or resetting to force canvas resync */
	syncKey: string;
}

const TEXT_COLORS = [
	{ label: "Charcoal", value: "#1c1917" },
	{ label: "Temple Crimson", value: "#CC0000" },
	{ label: "Deep Crimson", value: "#991b1b" },
	{ label: "Warm Amber", value: "#b45309" },
	{ label: "Emerald", value: "#059669" },
	{ label: "Muted Stone", value: "#57534e" },
];

export default function EmailRichTextEditor({
	value,
	onChange,
	variables,
	syncKey,
}: EmailRichTextEditorProps) {
	const [mode, setMode] = useState<"visual" | "html">("visual");
	const [showLinkPopover, setShowLinkPopover] = useState(false);
	const [linkUrl, setLinkUrl] = useState("https://");
	const [linkText, setLinkText] = useState("");
	const [showColorMenu, setShowColorMenu] = useState(false);

	const editorRef = useRef<HTMLDivElement | null>(null);
	const textareaRef = useRef<HTMLTextAreaElement | null>(null);
	const lastSyncedKeyRef = useRef<string>("");
	const lastEmittedValueRef = useRef<string>(value);
	const savedRangeRef = useRef<Range | null>(null);

	// Sync editor innerHTML only on template change, reset, or switching back to visual mode
	useEffect(() => {
		if (mode !== "visual" || !editorRef.current) return;
		const keyChanged = lastSyncedKeyRef.current !== syncKey;
		const externalChange = value !== lastEmittedValueRef.current;
		if (keyChanged || externalChange) {
			editorRef.current.innerHTML = value;
			lastSyncedKeyRef.current = syncKey;
			lastEmittedValueRef.current = value;
		}
	}, [mode, syncKey, value]);

	const emitVisualChange = useCallback(() => {
		if (!editorRef.current) return;
		const html = editorRef.current.innerHTML;
		lastEmittedValueRef.current = html;
		onChange(html);
	}, [onChange]);

	const saveSelection = useCallback(() => {
		const sel = window.getSelection();
		if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
		const range = sel.getRangeAt(0);
		if (editorRef.current.contains(range.commonAncestorContainer)) {
			savedRangeRef.current = range.cloneRange();
		}
	}, []);

	const restoreSelection = useCallback(() => {
		const editor = editorRef.current;
		if (!editor) return;
		editor.focus();
		const sel = window.getSelection();
		if (!sel) return;
		if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
			sel.removeAllRanges();
			sel.addRange(savedRangeRef.current);
		}
	}, []);

	const exec = useCallback(
		(command: string, arg?: string) => {
			if (mode !== "visual") return;
			restoreSelection();
			document.execCommand(command, false, arg);
			saveSelection();
			emitVisualChange();
		},
		[mode, restoreSelection, saveSelection, emitVisualChange],
	);

	const insertToken = useCallback(
		(tokenKey: string) => {
			const token = `{{${tokenKey}}}`;
			if (mode === "html") {
				const el = textareaRef.current;
				if (!el) {
					onChange(`${value}${token}`);
					return;
				}
				const start = el.selectionStart ?? value.length;
				const end = el.selectionEnd ?? value.length;
				const next = value.slice(0, start) + token + value.slice(end);
				lastEmittedValueRef.current = next;
				onChange(next);
				requestAnimationFrame(() => {
					el.focus();
					el.setSelectionRange(start + token.length, start + token.length);
				});
				return;
			}

			restoreSelection();
			const ok = document.execCommand("insertText", false, token);
			if (!ok && editorRef.current) {
				editorRef.current.innerHTML += token;
			}
			saveSelection();
			emitVisualChange();
		},
		[mode, value, onChange, restoreSelection, saveSelection, emitVisualChange],
	);

	const openLinkPopover = () => {
		saveSelection();
		const sel = window.getSelection();
		setLinkText(sel?.toString() || "");
		setLinkUrl("https://");
		setShowColorMenu(false);
		setShowLinkPopover((prev) => !prev);
	};

	const applyLink = () => {
		const trimmedUrl = linkUrl.trim();
		if (!trimmedUrl || /^javascript:/i.test(trimmedUrl)) {
			setShowLinkPopover(false);
			return;
		}
		restoreSelection();
		if (linkText.trim() && (!window.getSelection()?.toString())) {
			const safeText = linkText
				.trim()
				.replace(/&/g, "&amp;")
				.replace(/</g, "&lt;")
				.replace(/>/g, "&gt;");
			const safeHref = trimmedUrl.replace(/"/g, "&quot;");
			document.execCommand(
				"insertHTML",
				false,
				`<a href="${safeHref}" style="color:#991b1b;text-decoration:underline;">${safeText}</a>`,
			);
		} else {
			document.execCommand("createLink", false, trimmedUrl);
		}
		setShowLinkPopover(false);
		saveSelection();
		emitVisualChange();
	};

	const handleModeSwitch = (nextMode: "visual" | "html") => {
		if (nextMode === mode) return;
		if (nextMode === "visual") {
			// Force sync on next render when coming back from raw HTML
			lastSyncedKeyRef.current = "";
		}
		setShowLinkPopover(false);
		setShowColorMenu(false);
		setMode(nextMode);
	};

	const plainVars = variables.filter((v) => !v.isBlock);
	const blockVars = variables.filter((v) => v.isBlock);

	return (
		<div className="border border-stone-200 rounded-lg bg-white overflow-hidden shadow-sm">
			{/* Top mode & formatting bar */}
			<div className="bg-stone-50 border-b border-stone-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-0.5">
					<ToolbarButton
						title="Undo"
						disabled={mode !== "visual"}
						onClick={() => exec("undo")}
					>
						<Undo2 className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Redo"
						disabled={mode !== "visual"}
						onClick={() => exec("redo")}
					>
						<Redo2 className="w-4 h-4" />
					</ToolbarButton>

					<span className="w-px h-5 bg-stone-200 mx-1" />

					<ToolbarButton
						title="Paragraph"
						disabled={mode !== "visual"}
						onClick={() => exec("formatBlock", "P")}
					>
						<Pilcrow className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Heading 2"
						disabled={mode !== "visual"}
						onClick={() => exec("formatBlock", "H2")}
					>
						<Heading2 className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Heading 3"
						disabled={mode !== "visual"}
						onClick={() => exec("formatBlock", "H3")}
					>
						<Heading3 className="w-4 h-4" />
					</ToolbarButton>

					<span className="w-px h-5 bg-stone-200 mx-1" />

					<ToolbarButton
						title="Bold"
						disabled={mode !== "visual"}
						onClick={() => exec("bold")}
					>
						<Bold className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Italic"
						disabled={mode !== "visual"}
						onClick={() => exec("italic")}
					>
						<Italic className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Underline"
						disabled={mode !== "visual"}
						onClick={() => exec("underline")}
					>
						<Underline className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Strikethrough"
						disabled={mode !== "visual"}
						onClick={() => exec("strikeThrough")}
					>
						<Strikethrough className="w-4 h-4" />
					</ToolbarButton>

					{/* Color picker dropdown */}
					<div className="relative">
						<ToolbarButton
							title="Text color"
							disabled={mode !== "visual"}
							onClick={() => {
								saveSelection();
								setShowLinkPopover(false);
								setShowColorMenu((prev) => !prev);
							}}
						>
							<Palette className="w-4 h-4" />
						</ToolbarButton>
						{showColorMenu && mode === "visual" && (
							<div className="absolute left-0 top-full mt-1 z-20 bg-white border border-stone-200 rounded-lg shadow-sm p-2 flex items-center gap-1.5">
								{TEXT_COLORS.map((c) => (
									<button
										key={c.value}
										type="button"
										title={c.label}
										onMouseDown={(e) => e.preventDefault()}
										onClick={() => {
											exec("foreColor", c.value);
											setShowColorMenu(false);
										}}
										className="w-6 h-6 rounded border border-stone-300 hover:scale-110 transition-transform"
										style={{ backgroundColor: c.value }}
									/>
								))}
							</div>
						)}
					</div>

					<span className="w-px h-5 bg-stone-200 mx-1" />

					<ToolbarButton
						title="Bullet list"
						disabled={mode !== "visual"}
						onClick={() => exec("insertUnorderedList")}
					>
						<List className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Numbered list"
						disabled={mode !== "visual"}
						onClick={() => exec("insertOrderedList")}
					>
						<ListOrdered className="w-4 h-4" />
					</ToolbarButton>

					<span className="w-px h-5 bg-stone-200 mx-1" />

					<ToolbarButton
						title="Align left"
						disabled={mode !== "visual"}
						onClick={() => exec("justifyLeft")}
					>
						<AlignLeft className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Align center"
						disabled={mode !== "visual"}
						onClick={() => exec("justifyCenter")}
					>
						<AlignCenter className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Align right"
						disabled={mode !== "visual"}
						onClick={() => exec("justifyRight")}
					>
						<AlignRight className="w-4 h-4" />
					</ToolbarButton>

					<span className="w-px h-5 bg-stone-200 mx-1" />

					<ToolbarButton
						title="Insert link"
						disabled={mode !== "visual"}
						onClick={openLinkPopover}
					>
						<Link2 className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Horizontal divider"
						disabled={mode !== "visual"}
						onClick={() => exec("insertHorizontalRule")}
					>
						<Minus className="w-4 h-4" />
					</ToolbarButton>
					<ToolbarButton
						title="Clear formatting"
						disabled={mode !== "visual"}
						onClick={() => exec("removeFormat")}
					>
						<RemoveFormatting className="w-4 h-4" />
					</ToolbarButton>
				</div>

				{/* Visual / HTML toggle */}
				<div className="inline-flex rounded-md border border-stone-200 bg-white p-0.5">
					<button
						type="button"
						onClick={() => handleModeSwitch("visual")}
						className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium rounded transition-colors ${
							mode === "visual"
								? "bg-stone-900 text-white"
								: "text-stone-600 hover:text-stone-900"
						}`}
					>
						<Eye className="w-3.5 h-3.5" />
						Visual
					</button>
					<button
						type="button"
						onClick={() => handleModeSwitch("html")}
						className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium rounded transition-colors ${
							mode === "html"
								? "bg-stone-900 text-white"
								: "text-stone-600 hover:text-stone-900"
						}`}
					>
						<Code2 className="w-3.5 h-3.5" />
						HTML
					</button>
				</div>
			</div>

			{/* Inline Link Popover */}
			{showLinkPopover && mode === "visual" && (
				<div className="bg-stone-50/80 border-b border-stone-200 px-3 py-2.5 flex flex-wrap items-end gap-2">
					<div className="flex-1 min-w-[180px]">
						<label className="block text-sm font-medium text-stone-700 mb-1">Link URL</label>
						<input
							type="url"
							value={linkUrl}
							onChange={(e) => setLinkUrl(e.target.value)}
							placeholder="https://nepalihindu.no"
							className="w-full h-9 px-3 text-sm bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary"
						/>
					</div>
					<div className="flex-1 min-w-[150px]">
						<label className="block text-sm font-medium text-stone-700 mb-1">Link Text (optional)</label>
						<input
							type="text"
							value={linkText}
							onChange={(e) => setLinkText(e.target.value)}
							placeholder="Click here"
							className="w-full h-9 px-3 text-sm bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary"
						/>
					</div>
					<button
						type="button"
						onClick={applyLink}
						className="h-9 px-3.5 text-sm font-medium bg-brand_secondary text-white rounded-md hover:bg-red-800 transition-colors"
					>
						Apply
					</button>
					<button
						type="button"
						onClick={() => setShowLinkPopover(false)}
						className="h-9 px-3 text-sm font-medium text-stone-600 hover:text-stone-900"
					>
						Cancel
					</button>
				</div>
			)}

			{/* Click-to-insert placeholder strip */}
			{variables.length > 0 && (
				<div className="bg-stone-100/70 border-b border-stone-200 px-3 py-2 space-y-1.5">
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="text-sm font-medium text-stone-600 mr-1">Insert variable:</span>
						{plainVars.map((v) => (
							<button
								key={v.key}
								type="button"
								onMouseDown={(e) => e.preventDefault()}
								onClick={() => insertToken(v.key)}
								title={v.description || `Insert {{${v.key}}} (e.g. ${v.sampleValue})`}
								className="px-2 py-0.5 text-sm font-mono bg-white border border-stone-300 text-stone-800 rounded hover:border-brand_secondary hover:text-brand_secondary transition-colors"
							>
								{`{{${v.key}}}`}
							</button>
						))}
					</div>
					{blockVars.length > 0 && (
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-sm font-medium text-amber-900 mr-1">Dynamic blocks:</span>
							{blockVars.map((v) => (
								<button
									key={v.key}
									type="button"
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => insertToken(v.key)}
									title={v.description || `Auto-generated HTML block: {{${v.key}}}`}
									className="px-2 py-0.5 text-sm font-mono bg-amber-50 border border-amber-200/80 text-amber-900 rounded hover:bg-amber-100 transition-colors"
								>
									{`{{${v.key}}}`}
								</button>
							))}
						</div>
					)}
				</div>
			)}

			{/* Editable Surface */}
			{mode === "visual" ? (
				<div
					ref={editorRef}
					contentEditable
					suppressContentEditableWarning
					onInput={emitVisualChange}
					onKeyUp={saveSelection}
					onMouseUp={saveSelection}
					onBlur={saveSelection}
					className="email-rich-canvas min-h-[380px] max-h-[620px] overflow-y-auto p-5 text-[15px] leading-relaxed text-stone-900 focus:outline-none"
				/>
			) : (
				<textarea
					ref={textareaRef}
					value={value}
					onChange={(e) => {
						lastEmittedValueRef.current = e.target.value;
						onChange(e.target.value);
					}}
					spellCheck={false}
					className="w-full min-h-[380px] max-h-[620px] p-4 font-mono text-sm leading-relaxed text-stone-800 bg-stone-50/40 focus:outline-none resize-y"
				/>
			)}

			{/* Scoped email-like styling for the WYSIWYG canvas */}
			<style jsx global>{`
				.email-rich-canvas p {
					margin: 0 0 12px 0;
				}
				.email-rich-canvas h2 {
					font-size: 1.25rem;
					font-weight: 700;
					margin: 16px 0 8px 0;
					color: #1c1917;
				}
				.email-rich-canvas h3 {
					font-size: 1.05rem;
					font-weight: 700;
					margin: 14px 0 6px 0;
					color: #1c1917;
				}
				.email-rich-canvas ul {
					list-style: disc;
					padding-left: 24px;
					margin: 8px 0 12px 0;
				}
				.email-rich-canvas ol {
					list-style: decimal;
					padding-left: 24px;
					margin: 8px 0 12px 0;
				}
				.email-rich-canvas li {
					margin: 4px 0;
				}
				.email-rich-canvas a {
					color: #991b1b;
					text-decoration: underline;
				}
				.email-rich-canvas hr {
					border: 0;
					border-top: 2px solid #e7e5e4;
					margin: 20px 0;
				}
				.email-rich-canvas .id-box {
					background: #f5f5f4;
					border-left: 4px solid #cc0000;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .notice-box {
					background: #fffbeb;
					border: 1px solid #fde68a;
					border-left: 4px solid #d97706;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .steps-box,
				.email-rich-canvas .features,
				.email-rich-canvas .feature-list,
				.email-rich-canvas .benefits-list {
					background: #fafaf9;
					border: 1px solid #e7e5e4;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .box,
				.email-rich-canvas .welcome-box,
				.email-rich-canvas .donation-details {
					background: #f0fdf4;
					border-left: 4px solid #10b981;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .success-box {
					background: #d1fae5;
					border-left: 4px solid #10b981;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .warning-box,
				.email-rich-canvas .warning {
					background: #fef3c7;
					border-left: 4px solid #f59e0b;
					padding: 14px 16px;
					margin: 14px 0;
					border-radius: 6px;
				}
				.email-rich-canvas .code-box {
					background: #f8f9fa;
					border: 2px solid #ffc445;
					padding: 16px;
					margin: 14px 0;
					border-radius: 8px;
					text-align: center;
				}
				.email-rich-canvas .code {
					font-size: 26px;
					font-weight: 700;
					letter-spacing: 6px;
					color: #ff7722;
					font-family: monospace;
				}
				.email-rich-canvas .mantra-box {
					background: #fff5f5;
					border: 2px dashed #ff6b6b;
					padding: 16px;
					margin: 14px 0;
					border-radius: 10px;
					text-align: center;
				}
				.email-rich-canvas .mantra-sanskrit {
					font-size: 20px;
					color: #b71c1c;
					font-weight: 700;
					display: block;
				}
				.email-rich-canvas .age-badge {
					background: #ff6b6b;
					color: #ffffff;
					padding: 6px 16px;
					border-radius: 999px;
					display: inline-block;
					font-weight: 700;
					margin: 8px 0;
				}
				.email-rich-canvas .button {
					display: inline-block;
					background: #cc0000;
					color: #ffffff !important;
					padding: 10px 22px;
					text-decoration: none !important;
					border-radius: 6px;
					font-weight: 700;
					font-size: 14px;
				}
			`}</style>
		</div>
	);
}

function ToolbarButton({
	title,
	disabled,
	onClick,
	children,
}: {
	title: string;
	disabled?: boolean;
	onClick: () => void;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			title={title}
			aria-label={title}
			disabled={disabled}
			onMouseDown={(e) => e.preventDefault()}
			onClick={onClick}
			className="h-8 w-8 inline-flex items-center justify-center rounded text-stone-700 hover:bg-stone-200/70 hover:text-stone-900 disabled:opacity-40 disabled:pointer-events-none transition-colors"
		>
			{children}
		</button>
	);
}
