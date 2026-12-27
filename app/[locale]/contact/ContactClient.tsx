"use client";
import { Mail, MapPin, Phone, Send, CheckCircle, AlertCircle } from "lucide-react";
import React, { useState } from "react";
import { DEFAULT_CONTACT_RECIPIENT_EMAIL } from "@/lib/contactRecipients";
import { toTelHref } from "@/lib/phone";

type Setting = {
	_id?: string;
	address?: string;
	phone?: string;
	email?: string;
};

type RecipientOption = {
	key: string;
	email: string;
	label: string;
};

interface Translations {
	title: string;
	subtitle: string;
	description: string;
	form: {
		recipient: string;
		recipient_placeholder: string;
		name: string;
		name_placeholder: string;
		email: string;
		email_placeholder: string;
		message: string;
		message_placeholder: string;
		send: string;
		sending: string;
	};
	success: string;
	error: string;
	info: {
		title: string;
		address: string;
		phone: string;
		email: string;
		emails: string;
	};
}

interface Props {
	settings: Setting[];
	translations: Translations;
	recipients: RecipientOption[];
}

export default function ContactPageClient({ settings, translations: t, recipients }: Props) {
	const defaultRecipient = recipients.some((r) => r.email === DEFAULT_CONTACT_RECIPIENT_EMAIL)
		? DEFAULT_CONTACT_RECIPIENT_EMAIL
		: recipients[0]?.email || DEFAULT_CONTACT_RECIPIENT_EMAIL;

	const [form, setForm] = useState({
		recipientEmail: defaultRecipient,
		name: "",
		email: "",
		message: "",
	});
	const [success, setSuccess] = useState("");
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const setting = settings?.[0] || {};
	const extraSettingEmail =
		setting.email &&
		!recipients.some((recipient) => recipient.email.toLowerCase() === setting.email?.trim().toLowerCase())
			? setting.email.trim()
			: null;

	function handleChange(
		e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
	) {
		if (error) setError("");
		if (success) setSuccess("");
		setForm({ ...form, [e.target.name]: e.target.value });
	}

	async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setSuccess("");
		setError("");

		const trimmedName = form.name.trim();
		const trimmedEmail = form.email.trim();
		const trimmedMessage = form.message.trim();

		if (!form.recipientEmail) {
			setError("Please select a recipient department.");
			return;
		}

		if (trimmedName.length < 2) {
			setError("Name must be at least 2 characters long.");
			return;
		}

		if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
			setError("Please enter a valid email address.");
			return;
		}

		if (trimmedMessage.length < 10) {
			setError("Message must be at least 10 characters long.");
			return;
		}

		setSubmitting(true);
		try {
			const res = await fetch("/api/contact", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					recipientEmail: form.recipientEmail,
					name: trimmedName,
					email: trimmedEmail,
					message: trimmedMessage,
				}),
			});
			const data = await res.json();

			if (res.status === 200) {
				setSuccess(t.success);
				setForm({
					recipientEmail: defaultRecipient,
					name: "",
					email: "",
					message: "",
				});
			} else if (res.status === 207) {
				setSuccess(data.warning || t.success);
				setForm({
					recipientEmail: defaultRecipient,
					name: "",
					email: "",
					message: "",
				});
			} else {
				setError(data.error || t.error);
			}
		} catch {
			setError(t.error);
		}
		setSubmitting(false);
	}

	return (
		<main className="py-12 md:py-16 bg-stone-50/70">
			<div className="container mx-auto px-4 max-w-7xl">
				<header className="text-center mb-10 md:mb-12">
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						{t.title}
					</h1>
					<div className="w-12 h-0.5 bg-amber-500/80 mx-auto my-4" />
					<p className="text-base text-stone-600 max-w-2xl mx-auto leading-relaxed">
						{t.description}
					</p>
				</header>

				<div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
					{/* Left: Contact Information */}
					<aside className="lg:col-span-5 bg-stone-100/70 border-b lg:border-b-0 lg:border-r border-stone-200 p-6 md:p-10">
						<h2 className="text-lg sm:text-xl font-semibold text-stone-900 mb-6">
							{t.info.title}
						</h2>

						<div className="space-y-6">
							{setting.address && (
								<div className="flex items-start gap-3.5">
									<div className="mt-0.5 p-2 rounded-lg bg-white border border-stone-200 text-stone-600 shrink-0">
										<MapPin className="w-4 h-4" />
									</div>
									<div>
										<p className="text-sm font-medium text-stone-600">{t.info.address}</p>
										<address className="not-italic text-base text-stone-900 mt-0.5">
											{setting.address}
										</address>
									</div>
								</div>
							)}

							{setting.phone?.trim() && (
								<div className="flex items-start gap-3.5">
									<div className="mt-0.5 p-2 rounded-lg bg-white border border-stone-200 text-stone-600 shrink-0">
										<Phone className="w-4 h-4" />
									</div>
									<div>
										<p className="text-sm font-medium text-stone-600">{t.info.phone}</p>
										<a
											href={`tel:${toTelHref(setting.phone)}`}
											className="text-base text-stone-900 hover:text-brand_secondary transition-colors mt-0.5 inline-block tabular-nums"
										>
											{setting.phone.trim()}
										</a>
									</div>
								</div>
							)}

							<div className="pt-4 border-t border-stone-200">
								<div className="flex items-center gap-2.5 mb-4">
									<div className="p-2 rounded-lg bg-white border border-stone-200 text-stone-600 shrink-0">
										<Mail className="w-4 h-4" />
									</div>
									<p className="text-sm font-semibold text-stone-900">{t.info.emails}</p>
								</div>

								<ul className="divide-y divide-stone-200/80 rounded-xl border border-stone-200 bg-white overflow-hidden">
									{recipients.map((recipient) => (
										<li key={recipient.key}>
											<a
												href={`mailto:${recipient.email}`}
												className="block px-4 py-3 hover:bg-amber-50/35 transition-colors group"
											>
												<p className="text-base font-medium text-stone-900 group-hover:text-brand_secondary transition-colors">
													{recipient.label}
												</p>
												<p className="text-sm text-stone-600 break-words mt-0.5">
													{recipient.email}
												</p>
											</a>
										</li>
									))}
									{extraSettingEmail && (
										<li>
											<a
												href={`mailto:${extraSettingEmail}`}
												className="block px-4 py-3 hover:bg-amber-50/35 transition-colors group"
											>
												<p className="text-base font-medium text-stone-900 group-hover:text-brand_secondary transition-colors">
													{t.info.email}
												</p>
												<p className="text-sm text-stone-600 break-words mt-0.5">
													{extraSettingEmail}
												</p>
											</a>
										</li>
									)}
								</ul>
							</div>
						</div>
					</aside>

					{/* Right: Contact Form */}
					<div className="lg:col-span-7 p-6 md:p-10">
						<h2 className="text-lg sm:text-xl font-semibold text-stone-900 mb-6">
							{t.subtitle}
						</h2>

						<form onSubmit={handleSubmit} className="space-y-5" noValidate>
							<div className="space-y-1.5">
								<label htmlFor="recipientEmail" className="text-sm font-medium text-stone-800 block">
									{t.form.recipient} <span className="text-brand_secondary">*</span>
								</label>
								<select
									id="recipientEmail"
									name="recipientEmail"
									value={form.recipientEmail}
									onChange={handleChange}
									required
									className="w-full h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary transition-colors"
								>
									{recipients.map((recipient) => (
										<option key={recipient.key} value={recipient.email}>
											{recipient.label} ({recipient.email})
										</option>
									))}
								</select>
							</div>

							<div className="grid sm:grid-cols-2 gap-5">
								<div className="space-y-1.5">
									<label htmlFor="name" className="text-sm font-medium text-stone-800 block">
										{t.form.name} <span className="text-brand_secondary">*</span>
									</label>
									<input
										id="name"
										name="name"
										type="text"
										value={form.name}
										onChange={handleChange}
										required
										className="w-full h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary transition-colors"
										placeholder={t.form.name_placeholder}
									/>
								</div>
								<div className="space-y-1.5">
									<label htmlFor="email" className="text-sm font-medium text-stone-800 block">
										{t.form.email} <span className="text-brand_secondary">*</span>
									</label>
									<input
										id="email"
										name="email"
										type="email"
										value={form.email}
										onChange={handleChange}
										required
										className="w-full h-11 px-3.5 rounded-lg border border-stone-300 bg-white text-base text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary transition-colors"
										placeholder={t.form.email_placeholder}
									/>
								</div>
							</div>

							<div className="space-y-1.5">
								<label htmlFor="message" className="text-sm font-medium text-stone-800 block">
									{t.form.message} <span className="text-brand_secondary">*</span>
								</label>
								<textarea
									id="message"
									name="message"
									value={form.message}
									onChange={handleChange}
									required
									rows={6}
									className="w-full px-3.5 py-3 rounded-lg border border-stone-300 bg-white text-base text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand_secondary/20 focus:border-brand_secondary transition-colors resize-y"
									placeholder={t.form.message_placeholder}
								/>
							</div>

							<button
								type="submit"
								disabled={submitting}
								className="w-full sm:w-auto h-12 px-8 bg-brand_secondary text-white text-base font-semibold rounded-lg shadow-sm hover:bg-red-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
							>
								{submitting ? (
									t.form.sending
								) : (
									<>
										{t.form.send}
										<Send className="w-4 h-4" />
									</>
								)}
							</button>

							{success && (
								<div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg">
									<CheckCircle className="w-5 h-5 shrink-0" />
									<p className="text-sm font-medium">{success}</p>
								</div>
							)}
							{error && (
								<div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
									<AlertCircle className="w-5 h-5 shrink-0" />
									<p className="text-sm font-medium">{error}</p>
								</div>
							)}
						</form>
					</div>
				</div>
			</div>
		</main>
	);
}
