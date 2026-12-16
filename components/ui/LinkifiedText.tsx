"use client";

import { Fragment } from "react";

interface LinkifiedTextProps {
	text?: string | null;
	linkClassName?: string;
}

const DEFAULT_LINK_CLASS =
	"text-brand_secondary hover:text-red-800 underline underline-offset-2 break-all font-medium transition-colors";

// Matches http(s) URLs, bare www. URLs, or email addresses without lookbehind for broad mobile/PWA compatibility.
const LINK_TOKEN_REGEX =
	/(https?:\/\/[^\s<>"'`]+|\bwww\.[^\s<>"'`]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

function stripTrailingPunctuation(raw: string): { clean: string; trailing: string } {
	let clean = raw;
	let trailing = "";

	while (clean.length > 0) {
		const lastChar = clean[clean.length - 1];
		if (/[.,;:!?\]}]/.test(lastChar)) {
			trailing = lastChar + trailing;
			clean = clean.slice(0, -1);
			continue;
		}
		if (lastChar === ")") {
			const openCount = (clean.match(/\(/g) || []).length;
			const closeCount = (clean.match(/\)/g) || []).length;
			if (closeCount > openCount) {
				trailing = lastChar + trailing;
				clean = clean.slice(0, -1);
				continue;
			}
		}
		break;
	}

	return { clean, trailing };
}

function buildSafeHref(token: string): { href: string; isExternal: boolean } | null {
	if (/^https?:\/\//i.test(token)) {
		try {
			const parsed = new URL(token);
			if (parsed.protocol === "http:" || parsed.protocol === "https:") {
				return { href: parsed.toString(), isExternal: true };
			}
		} catch {
			return null;
		}
		return null;
	}

	if (/^www\./i.test(token)) {
		try {
			const parsed = new URL(`https://${token}`);
			if (parsed.protocol === "https:") {
				return { href: parsed.toString(), isExternal: true };
			}
		} catch {
			return null;
		}
		return null;
	}

	if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(token)) {
		return { href: `mailto:${token}`, isExternal: false };
	}

	return null;
}

export default function LinkifiedText({ text, linkClassName = DEFAULT_LINK_CLASS }: LinkifiedTextProps) {
	if (!text) return null;

	const nodes: React.ReactNode[] = [];
	let lastIndex = 0;
	let keyCounter = 0;

	LINK_TOKEN_REGEX.lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = LINK_TOKEN_REGEX.exec(text)) !== null) {
		const matchIndex = match.index;
		const rawToken = match[0];

		// Skip bare www. inside hostnames/paths like foo.www.bar
		if (/^www\./i.test(rawToken) && matchIndex > 0 && /[\w./-]/.test(text[matchIndex - 1])) {
			continue;
		}

		const { clean, trailing } = stripTrailingPunctuation(rawToken);
		const resolved = clean ? buildSafeHref(clean) : null;

		if (!resolved) {
			continue;
		}

		if (matchIndex > lastIndex) {
			nodes.push(<Fragment key={`text-${keyCounter++}`}>{text.slice(lastIndex, matchIndex)}</Fragment>);
		}

		nodes.push(
			<a
				key={`link-${keyCounter++}`}
				href={resolved.href}
				target={resolved.isExternal ? "_blank" : undefined}
				rel={resolved.isExternal ? "noopener noreferrer" : undefined}
				onClick={(e) => e.stopPropagation()}
				className={linkClassName}
			>
				{clean}
			</a>
		);

		if (trailing) {
			nodes.push(<Fragment key={`trail-${keyCounter++}`}>{trailing}</Fragment>);
		}

		lastIndex = matchIndex + rawToken.length;
	}

	if (lastIndex < text.length) {
		nodes.push(<Fragment key={`text-${keyCounter++}`}>{text.slice(lastIndex)}</Fragment>);
	}

	return <>{nodes}</>;
}
