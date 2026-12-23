export const CONTACT_RECIPIENTS = [
	{
		key: "post",
		email: "post@nepalihindu.no",
		defaultLabel: "General Inquiries",
	},
	{
		key: "leder",
		email: "leder@nepalihindu.no",
		defaultLabel: "Chairperson / President",
	},
	{
		key: "regnskap",
		email: "regnskap@nepalihindu.no",
		defaultLabel: "Accounting & Donations",
	},
	{
		key: "valg",
		email: "valg@nepalihindu.no",
		defaultLabel: "Election Committee",
	},
	{
		key: "varsel",
		email: "varsel@nepalihindu.no",
		defaultLabel: "Reporting & Notifications",
	},
] as const;

export type ContactRecipient = (typeof CONTACT_RECIPIENTS)[number];
export type ContactRecipientKey = ContactRecipient["key"];
export type ContactRecipientEmail = ContactRecipient["email"];

export const DEFAULT_CONTACT_RECIPIENT_EMAIL: ContactRecipientEmail = "post@nepalihindu.no";

const RECIPIENT_BY_EMAIL = new Map<string, ContactRecipient>(
	CONTACT_RECIPIENTS.map((recipient) => [recipient.email.toLowerCase(), recipient]),
);

export function getContactRecipientByEmail(email?: string | null): ContactRecipient | undefined {
	if (!email || typeof email !== "string") return undefined;
	return RECIPIENT_BY_EMAIL.get(email.trim().toLowerCase());
}
