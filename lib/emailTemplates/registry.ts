import type { EmailTemplateCategory, EmailTemplateDefinition } from "./types";
import { MEMBERSHIP_EMAIL_TEMPLATES } from "./templates/membership";
import { DONATIONS_COMMUNITY_EMAIL_TEMPLATES } from "./templates/donationsCommunity";
import { BOOKINGS_PUJARI_EMAIL_TEMPLATES } from "./templates/bookingsPujari";
import { EVENTS_ELECTIONS_EMAIL_TEMPLATES } from "./templates/eventsElections";
import { AUTH_CONTACT_EMAIL_TEMPLATES } from "./templates/authContact";

export const EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
	...MEMBERSHIP_EMAIL_TEMPLATES,
	...DONATIONS_COMMUNITY_EMAIL_TEMPLATES,
	...BOOKINGS_PUJARI_EMAIL_TEMPLATES,
	...EVENTS_ELECTIONS_EMAIL_TEMPLATES,
	...AUTH_CONTACT_EMAIL_TEMPLATES,
];

const EMAIL_TEMPLATE_MAP = new Map<string, EmailTemplateDefinition>(
	EMAIL_TEMPLATES.map((tpl) => [tpl.key, tpl]),
);

export function getEmailTemplateDefinition(key: string): EmailTemplateDefinition | undefined {
	return EMAIL_TEMPLATE_MAP.get(key);
}

export function getEmailTemplatesByCategory(category: EmailTemplateCategory): EmailTemplateDefinition[] {
	return EMAIL_TEMPLATES.filter((tpl) => tpl.category === category);
}

export function isValidEmailTemplateKey(key: string): boolean {
	return EMAIL_TEMPLATE_MAP.has(key);
}
