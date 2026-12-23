export type EmailTemplateCategory =
	| "membership"
	| "donations_community"
	| "bookings_pujari"
	| "events_elections"
	| "auth_security"
	| "contact_admin";

export interface EmailTemplateCategoryMeta {
	id: EmailTemplateCategory;
	label: string;
	shortLabel: string;
	description: string;
}

export const EMAIL_TEMPLATE_CATEGORIES: EmailTemplateCategoryMeta[] = [
	{
		id: "membership",
		label: "Membership",
		shortLabel: "Membership",
		description: "Welcome, approval, age-15 promotion, and BRREG verification emails.",
	},
	{
		id: "donations_community",
		label: "Donations & Community",
		shortLabel: "Donations",
		description: "Donor thank-you receipts, accounting alerts, birthday wishes, and newsletter.",
	},
	{
		id: "bookings_pujari",
		label: "Bookings & Pujari",
		shortLabel: "Bookings",
		description: "Booking confirmations, Pujari decisions, role invites, and cancellations.",
	},
	{
		id: "events_elections",
		label: "Events & Elections",
		shortLabel: "Events & Voting",
		description: "Event QR passes, online links, election OTPs, and phase notifications.",
	},
	{
		id: "auth_security",
		label: "Auth & Security",
		shortLabel: "Auth & Security",
		description: "Password reset, email verification, and membership lookup OTP codes.",
	},
	{
		id: "contact_admin",
		label: "Contact & System",
		shortLabel: "Contact",
		description: "Contact form submissions sent to temple administrators.",
	},
];

export interface HeaderThemePreset {
	id: string;
	label: string;
	background: string;
	textColor: string;
	borderBottom?: string;
}

export const HEADER_THEME_PRESETS: HeaderThemePreset[] = [
	{
		id: "temple_crimson",
		label: "Temple Crimson",
		background: "linear-gradient(135deg, #CC0000 0%, #E32636 100%)",
		textColor: "#ffffff",
	},
	{
		id: "deep_crimson",
		label: "Deep Crimson + Gold",
		background: "#991b1b",
		textColor: "#ffffff",
		borderBottom: "3px solid #d97706",
	},
	{
		id: "solid_crimson",
		label: "Solid Crimson",
		background: "#CC0000",
		textColor: "#ffffff",
	},
	{
		id: "dark_crimson",
		label: "Burgundy",
		background: "#991b1b",
		textColor: "#ffffff",
	},
	{
		id: "booking_crimson",
		label: "Booking Crimson",
		background: "linear-gradient(135deg, #CC0000 0%, #990000 100%)",
		textColor: "#ffffff",
	},
	{
		id: "emerald",
		label: "Emerald",
		background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
		textColor: "#ffffff",
	},
	{
		id: "emerald_solid",
		label: "Emerald Solid",
		background: "#059669",
		textColor: "#ffffff",
	},
	{
		id: "amber",
		label: "Warm Amber",
		background: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
		textColor: "#ffffff",
	},
	{
		id: "saffron_gold",
		label: "Saffron Gold",
		background: "linear-gradient(135deg, #ffc445 0%, #FF7722 100%)",
		textColor: "#000000",
	},
	{
		id: "amber_red",
		label: "Amber to Crimson",
		background: "linear-gradient(135deg, #f59e0b 0%, #dc2626 100%)",
		textColor: "#ffffff",
	},
	{
		id: "children_pink",
		label: "Rose to Orange",
		background: "linear-gradient(135deg, #ec4899 0%, #f97316 100%)",
		textColor: "#ffffff",
	},
	{
		id: "birthday_rose",
		label: "Festive Rose",
		background: "linear-gradient(135deg, #d4418e 0%, #ff6b6b 100%)",
		textColor: "#ffffff",
	},
	{
		id: "indigo",
		label: "Indigo Purple",
		background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
		textColor: "#ffffff",
	},
	{
		id: "slate_dark",
		label: "Admin Slate",
		background: "#111827",
		textColor: "#ffffff",
	},
];

export type EmailRecipientType =
	| "Member"
	| "Donor"
	| "User"
	| "Devotee"
	| "Admin"
	| "Accounting"
	| "Pujari"
	| "Subscriber";

export type EmailShellVariant =
	| "classic"
	| "card_stone"
	| "card_gray"
	| "card_wrapper"
	| "compact_admin"
	| "simple_contact";

export interface EmailTemplateVariable {
	key: string;
	label: string;
	sampleValue: string;
	/** True when this placeholder injects a pre-formatted HTML block (button, table, QR pass, etc.) */
	isBlock?: boolean;
	description?: string;
}

export type EmailTemplateLanguage = "en" | "ne";

export interface EmailTemplateLocalizedContent {
	subject: string;
	headerTitle: string;
	headerSubtitle: string;
	headerBadge?: string;
	bodyHtml: string;
	footerText: string;
	sampleBlocks?: Record<string, string>;
}

export interface EmailTemplateDefinition {
	key: string;
	category: EmailTemplateCategory;
	name: string;
	description: string;
	recipientType: EmailRecipientType;
	language: "English" | "Nepali" | "Bilingual";
	fromLabel?: string;
	shellVariant: EmailShellVariant;
	extraCss?: string;
	maxWidth?: number;
	hasHeader: boolean;
	hasFooter: boolean;
	headerTitle: string;
	headerSubtitle: string;
	headerBadge?: string;
	headerBackground: string;
	headerTextColor: string;
	headerBorderBottom?: string;
	headerAlign?: "center" | "left";
	headerPadding?: string;
	bodyTextAlign?: "left" | "center";
	badgeStyle?: string;
	subject: string;
	bodyHtml: string;
	footerText: string;
	variables: EmailTemplateVariable[];
	/** Pre-rendered sample HTML blocks for live preview */
	sampleBlocks?: Record<string, string>;
	/** Optional pure single-language defaults (English only vs Nepali only) */
	translations?: Partial<Record<EmailTemplateLanguage, EmailTemplateLocalizedContent>>;
	notes?: string;
}

export interface EmailTemplateOverride {
	key: string;
	language?: EmailTemplateLanguage;
	subject?: string;
	headerTitle?: string;
	headerSubtitle?: string;
	headerBadge?: string;
	headerBackground?: string;
	bodyHtml?: string;
	footerText?: string;
	isActive?: boolean;
	updatedAt?: string;
	updatedBy?: {
		id?: string;
		name?: string;
		email?: string;
	};
}

export interface ResolvedEmailTemplate {
	key: string;
	language: EmailTemplateLanguage;
	subject: string;
	headerTitle: string;
	headerSubtitle: string;
	headerBadge: string;
	headerBackground: string;
	bodyHtml: string;
	footerText: string;
	isCustomized: boolean;
	updatedAt?: string;
	updatedBy?: {
		id?: string;
		name?: string;
		email?: string;
	};
}

export interface EmailTemplateEditorDraft {
	subject: string;
	headerTitle: string;
	headerSubtitle: string;
	headerBadge: string;
	headerBackground: string;
	bodyHtml: string;
	footerText: string;
}

export interface RenderedEmailOutput {
	subject: string;
	html: string;
	text: string;
}
