"use client";

import { useState, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { EditableText } from "@/components/ui/EditableText";
import { AddSection } from "@/components/ui/AddSection";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { ShieldCheck, UserCheck, Scale, AlertCircle } from "lucide-react";

interface CustomSection {
	id: string;
	title: string;
	content: string;
}

interface Settings {
	email?: string;
	website?: string;
	organizationNumber?: string;
	[key: string]: unknown;
}

interface TermsContent {
	title: string;
	subtitle: string;
	importantNotice: string;
	aboutOrganization: string;
	membershipTerms: {
		free: string;
		freeTitle?: string;
		age: string;
		ageTitle?: string;
		individual: string;
		individualTitle?: string;
		accurate: string;
		accurateTitle?: string;
		single: string;
		singleTitle?: string;
	};
	serviceTerms?: {
		title?: string;
		donationsTitle?: string;
		donations?: string;
		bookingsTitle?: string;
		bookings?: string;
		storeTitle?: string;
		store?: string;
		eventsTitle?: string;
		events?: string;
		electionsTitle?: string;
		elections?: string;
	};
	dataProtection: string;
	membershipRights: {
		participation: string;
		participationTitle?: string;
		voting: string;
		votingTitle?: string;
		conduct: string;
		conductTitle?: string;
		communication: string;
		communicationTitle?: string;
	};
	cancellation: string;
	governingLaw?: string;
	modification: string;
	contact: {
		email: string;
		website: string;
		organizationNumber: string;
	};
	customSections?: CustomSection[];
	importantNoticeTitle?: string;
	aboutOrganizationTitle?: string;
	membershipTermsTitle?: string;
	dataProtectionTitle?: string;
	membershipRightsTitle?: string;
	cancellationTitle?: string;
	governingLawTitle?: string;
	modificationTitle?: string;
	contactTitle?: string;
	[key: string]: unknown;
}

export default function TermsAndConditions() {
	const [termsContent, setTermsContent] = useState<TermsContent | null>(null);
	const [loading, setLoading] = useState(true);
	const [settings, setSettings] = useState<Settings | null>(null);

	useEffect(() => {
		fetchTerms();
		fetchSettings();
	}, []);

	const fetchSettings = async () => {
		try {
			const response = await fetch("/api/settings");
			const data = await response.json();
			if (Array.isArray(data) && data.length > 0) {
				setSettings(data[0]);
			}
		} catch (error) {
			console.error("Error fetching settings:", error);
		}
	};

	const fetchTerms = async () => {
		try {
			const response = await fetch("/api/terms");
			const result = await response.json();
			if (result.success) {
				setTermsContent(result.data);
			}
		} catch (error) {
			console.error("Error fetching terms:", error);
		} finally {
			setLoading(false);
		}
	};

	const persistTerms = async (updatedContent: TermsContent) => {
		const response = await fetch("/api/terms", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ content: updatedContent }),
		});
		if (!response.ok) {
			throw new Error("Failed to save");
		}
		setTermsContent(updatedContent);
	};

	const saveTerms = async (section: string, newValue: string) => {
		if (!termsContent) return;
		const updatedContent = { ...termsContent };
		if (section.includes(".")) {
			const [parent, child] = section.split(".");
			const parentObj = ((updatedContent as Record<string, unknown>)[parent] as Record<string, unknown>) || {};
			(updatedContent as Record<string, unknown>)[parent] = {
				...parentObj,
				[child]: newValue,
			};
		} else {
			(updatedContent as Record<string, unknown>)[section] = newValue;
		}
		await persistTerms(updatedContent);
	};

	const deleteSection = async (section: string) => {
		if (!termsContent) return;
		const updatedContent = { ...termsContent };
		if (section.includes(".")) {
			const [parent, child] = section.split(".");
			if (updatedContent[parent] && typeof updatedContent[parent] === "object") {
				const parentObj = { ...(updatedContent[parent] as Record<string, unknown>) };
				delete parentObj[child];
				updatedContent[parent] = parentObj;
			}
		} else {
			delete (updatedContent as Record<string, unknown>)[section];
		}
		await persistTerms(updatedContent);
	};

	const addCustomSection = async (title: string, content: string) => {
		if (!termsContent) return;
		const newSection: CustomSection = {
			id: Date.now().toString(),
			title,
			content,
		};
		const updatedContent: TermsContent = {
			...termsContent,
			customSections: [...(termsContent.customSections || []), newSection],
		};
		await persistTerms(updatedContent);
	};

	const deleteCustomSection = async (sectionId: string) => {
		if (!termsContent) return;
		const updatedContent: TermsContent = {
			...termsContent,
			customSections: (termsContent.customSections || []).filter((s) => s.id !== sectionId),
		};
		await persistTerms(updatedContent);
	};

	if (loading) {
		return (
			<div className="flex justify-center items-center min-h-[60vh] bg-stone-50/70">
				<UniversalLoader text="Loading..." />
			</div>
		);
	}

	if (!termsContent) {
		return (
			<div className="flex justify-center items-center min-h-[60vh] bg-stone-50/70 text-stone-700 text-base">
				Error loading terms
			</div>
		);
	}

	const orgEmail = settings?.email || termsContent.contact?.email || "norwaynepalihindutemple@gmail.com";
	const orgWebsite = settings?.website || termsContent.contact?.website || "www.nepalihindu.no";
	const orgNumber = settings?.organizationNumber || termsContent.contact?.organizationNumber || "926 499 211";

	return (
		<div className="bg-stone-50/70 py-10 sm:py-14">
			{/* Header */}
			<header className="max-w-4xl mx-auto px-4 sm:px-6 pb-8">
				<div className="h-1 w-14 bg-amber-500/80 mb-5" />
				<EditableText
					value={termsContent.title}
					onSave={(value) => saveTerms("title", value)}
					className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900"
				/>
				<div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600 tabular-nums">
					<EditableText
						value={termsContent.subtitle}
						onSave={(value) => saveTerms("subtitle", value)}
						className="text-sm text-stone-600"
					/>
					<span aria-hidden="true">·</span>
					<span>Org. no. {orgNumber}</span>
				</div>
			</header>

			{/* Main Content */}
			<main className="max-w-4xl mx-auto px-4 sm:px-6">
				<div className="bg-white rounded-xl border border-stone-200 shadow-sm p-6 sm:p-10 space-y-10">
					{/* Important Notice */}
					<section className="bg-amber-50/40 border border-amber-200/80 border-l-4 border-l-brand_secondary p-5 sm:p-6 rounded-r-lg space-y-2">
						<div className="flex items-center gap-2">
							<AlertCircle className="w-5 h-5 text-brand_secondary flex-shrink-0" />
							<EditableText
								value={(termsContent.importantNoticeTitle as string) || "Important Notice"}
								onSave={(value) => saveTerms("importantNoticeTitle", value)}
								className="text-base font-semibold text-stone-900 uppercase tracking-wide"
								showDelete
								onDelete={() => deleteSection("importantNoticeTitle")}
							/>
						</div>
						<EditableText
							value={termsContent.importantNotice}
							onSave={(value) => saveTerms("importantNotice", value)}
							className="text-sm text-stone-700 leading-relaxed"
							multiline
						/>
					</section>

					{/* About Organization */}
					<section className="space-y-3">
						<EditableText
							value={(termsContent.aboutOrganizationTitle as string) || "About Our Organization"}
							onSave={(value) => saveTerms("aboutOrganizationTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("aboutOrganizationTitle")}
						/>
						<EditableText
							value={termsContent.aboutOrganization}
							onSave={(value) => saveTerms("aboutOrganization", value)}
							className="text-sm text-stone-700 leading-relaxed whitespace-pre-line"
							multiline
						/>
					</section>

					{/* Membership Terms */}
					<section className="space-y-4">
						<EditableText
							value={(termsContent.membershipTermsTitle as string) || "Membership Terms"}
							onSave={(value) => saveTerms("membershipTermsTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("membershipTermsTitle")}
						/>
						<div className="grid grid-cols-1 gap-3">
							<TermCard
								title={termsContent.membershipTerms?.freeTitle || "Free Membership"}
								description={termsContent.membershipTerms.free}
								onSaveTitle={(value) => saveTerms("membershipTerms.freeTitle", value)}
								onSaveContent={(value) => saveTerms("membershipTerms.free", value)}
								onDelete={() => deleteSection("membershipTerms.free")}
							/>
							<TermCard
								title={termsContent.membershipTerms?.ageTitle || "Age Requirements"}
								description={termsContent.membershipTerms.age}
								onSaveTitle={(value) => saveTerms("membershipTerms.ageTitle", value)}
								onSaveContent={(value) => saveTerms("membershipTerms.age", value)}
								onDelete={() => deleteSection("membershipTerms.age")}
							/>
							<TermCard
								title={termsContent.membershipTerms?.individualTitle || "Individual Applications"}
								description={termsContent.membershipTerms.individual}
								onSaveTitle={(value) => saveTerms("membershipTerms.individualTitle", value)}
								onSaveContent={(value) => saveTerms("membershipTerms.individual", value)}
								onDelete={() => deleteSection("membershipTerms.individual")}
							/>
							<TermCard
								title={termsContent.membershipTerms?.accurateTitle || "Accurate Information"}
								description={termsContent.membershipTerms.accurate}
								onSaveTitle={(value) => saveTerms("membershipTerms.accurateTitle", value)}
								onSaveContent={(value) => saveTerms("membershipTerms.accurate", value)}
								onDelete={() => deleteSection("membershipTerms.accurate")}
							/>
							<TermCard
								title={termsContent.membershipTerms?.singleTitle || "Single Membership"}
								description={termsContent.membershipTerms.single}
								onSaveTitle={(value) => saveTerms("membershipTerms.singleTitle", value)}
								onSaveContent={(value) => saveTerms("membershipTerms.single", value)}
								onDelete={() => deleteSection("membershipTerms.single")}
							/>
						</div>
					</section>

					{/* Platform & Service Terms */}
					{termsContent.serviceTerms && (
						<section className="space-y-4">
							<EditableText
								value={termsContent.serviceTerms.title || "Donations, Bookings, Store, Events & Elections"}
								onSave={(value) => saveTerms("serviceTerms.title", value)}
								className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
								showDelete
								onDelete={() => deleteSection("serviceTerms")}
							/>
							<div className="grid grid-cols-1 gap-3">
								{termsContent.serviceTerms.donations && (
									<TermCard
										title={termsContent.serviceTerms.donationsTitle || "Donations & Tax Deductions"}
										description={termsContent.serviceTerms.donations}
										onSaveTitle={(value) => saveTerms("serviceTerms.donationsTitle", value)}
										onSaveContent={(value) => saveTerms("serviceTerms.donations", value)}
									/>
								)}
								{termsContent.serviceTerms.bookings && (
									<TermCard
										title={termsContent.serviceTerms.bookingsTitle || "Puja & Temple Hall Bookings"}
										description={termsContent.serviceTerms.bookings}
										onSaveTitle={(value) => saveTerms("serviceTerms.bookingsTitle", value)}
										onSaveContent={(value) => saveTerms("serviceTerms.bookings", value)}
									/>
								)}
								{termsContent.serviceTerms.store && (
									<TermCard
										title={termsContent.serviceTerms.storeTitle || "Online Store Purchases"}
										description={termsContent.serviceTerms.store}
										onSaveTitle={(value) => saveTerms("serviceTerms.storeTitle", value)}
										onSaveContent={(value) => saveTerms("serviceTerms.store", value)}
									/>
								)}
								{termsContent.serviceTerms.events && (
									<TermCard
										title={termsContent.serviceTerms.eventsTitle || "Events, QR Passes & Attendance"}
										description={termsContent.serviceTerms.events}
										onSaveTitle={(value) => saveTerms("serviceTerms.eventsTitle", value)}
										onSaveContent={(value) => saveTerms("serviceTerms.events", value)}
									/>
								)}
								{termsContent.serviceTerms.elections && (
									<TermCard
										title={termsContent.serviceTerms.electionsTitle || "Community Elections & Secret Ballot"}
										description={termsContent.serviceTerms.elections}
										onSaveTitle={(value) => saveTerms("serviceTerms.electionsTitle", value)}
										onSaveContent={(value) => saveTerms("serviceTerms.elections", value)}
									/>
								)}
							</div>
						</section>
					)}

					{/* Data Protection */}
					<section className="space-y-3">
						<EditableText
							value={(termsContent.dataProtectionTitle as string) || "Data Protection and Privacy"}
							onSave={(value) => saveTerms("dataProtectionTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("dataProtectionTitle")}
						/>
						<EditableText
							value={termsContent.dataProtection}
							onSave={(value) => saveTerms("dataProtection", value)}
							className="text-sm text-stone-700 leading-relaxed whitespace-pre-line"
							multiline
						/>
					</section>

					{/* Membership Rights and Responsibilities */}
					<section className="space-y-4">
						<EditableText
							value={(termsContent.membershipRightsTitle as string) || "Membership Rights and Responsibilities"}
							onSave={(value) => saveTerms("membershipRightsTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("membershipRightsTitle")}
						/>
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
							<TermCard
								title={termsContent.membershipRights?.participationTitle || "Participation Rights"}
								description={termsContent.membershipRights.participation}
								onSaveTitle={(value) => saveTerms("membershipRights.participationTitle", value)}
								onSaveContent={(value) => saveTerms("membershipRights.participation", value)}
								onDelete={() => deleteSection("membershipRights.participation")}
							/>
							<TermCard
								title={termsContent.membershipRights?.votingTitle || "Voting Rights"}
								description={termsContent.membershipRights.voting}
								onSaveTitle={(value) => saveTerms("membershipRights.votingTitle", value)}
								onSaveContent={(value) => saveTerms("membershipRights.voting", value)}
								onDelete={() => deleteSection("membershipRights.voting")}
							/>
							<TermCard
								title={termsContent.membershipRights?.conductTitle || "Code of Conduct"}
								description={termsContent.membershipRights.conduct}
								onSaveTitle={(value) => saveTerms("membershipRights.conductTitle", value)}
								onSaveContent={(value) => saveTerms("membershipRights.conduct", value)}
								onDelete={() => deleteSection("membershipRights.conduct")}
							/>
							<TermCard
								title={termsContent.membershipRights?.communicationTitle || "Communication"}
								description={termsContent.membershipRights.communication}
								onSaveTitle={(value) => saveTerms("membershipRights.communicationTitle", value)}
								onSaveContent={(value) => saveTerms("membershipRights.communication", value)}
								onDelete={() => deleteSection("membershipRights.communication")}
							/>
						</div>
					</section>

					{/* Membership Cancellation */}
					<section className="space-y-3">
						<EditableText
							value={(termsContent.cancellationTitle as string) || "Membership Cancellation"}
							onSave={(value) => saveTerms("cancellationTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("cancellationTitle")}
						/>
						<EditableText
							value={termsContent.cancellation}
							onSave={(value) => saveTerms("cancellation", value)}
							className="text-sm text-stone-700 leading-relaxed whitespace-pre-line"
							multiline
						/>
					</section>

					{/* Governing Law */}
					{termsContent.governingLaw && (
						<section className="space-y-3">
							<EditableText
								value={(termsContent.governingLawTitle as string) || "Governing Law & Dispute Resolution"}
								onSave={(value) => saveTerms("governingLawTitle", value)}
								className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
								showDelete
								onDelete={() => deleteSection("governingLaw")}
							/>
							<EditableText
								value={termsContent.governingLaw}
								onSave={(value) => saveTerms("governingLaw", value)}
								className="text-sm text-stone-700 leading-relaxed whitespace-pre-line"
								multiline
							/>
						</section>
					)}

					{/* Terms Modification */}
					<section className="bg-stone-50/70 rounded-lg p-5 border border-stone-200 space-y-2">
						<EditableText
							value={(termsContent.modificationTitle as string) || "Terms Modification"}
							onSave={(value) => saveTerms("modificationTitle", value)}
							className="text-lg font-semibold text-stone-900"
							showDelete
							onDelete={() => deleteSection("modificationTitle")}
						/>
						<EditableText
							value={termsContent.modification}
							onSave={(value) => saveTerms("modification", value)}
							className="text-sm text-stone-700 leading-relaxed"
							multiline
						/>
					</section>

					{/* Contact Information */}
					<section className="bg-stone-100/70 border-l-4 border-brand_secondary p-6 rounded-r-lg space-y-3">
						<EditableText
							value={(termsContent.contactTitle as string) || "Contact Information"}
							onSave={(value) => saveTerms("contactTitle", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900"
							showDelete
							onDelete={() => deleteSection("contactTitle")}
						/>
						<div className="space-y-1.5 text-sm text-stone-800 tabular-nums">
							<p>
								<strong className="text-stone-900">Email:</strong>{" "}
								<a href={`mailto:${orgEmail}`} className="text-brand_secondary hover:underline">
									{orgEmail}
								</a>
							</p>
							<p>
								<strong className="text-stone-900">Website:</strong> {orgWebsite}
							</p>
							<p>
								<strong className="text-stone-900">Organization Number:</strong> {orgNumber}
							</p>
						</div>
					</section>

					{/* Custom Sections */}
					{termsContent.customSections && termsContent.customSections.length > 0 && (
						<div className="space-y-6">
							{termsContent.customSections.map((section) => (
								<section key={section.id} className="bg-stone-50/70 rounded-lg p-6 border border-stone-200 space-y-3">
									<EditableText
										value={section.title}
										onSave={(value) => {
											const updatedSections = termsContent.customSections!.map((s) =>
												s.id === section.id ? { ...s, title: value } : s,
											);
											return persistTerms({ ...termsContent, customSections: updatedSections });
										}}
										className="text-lg sm:text-xl font-semibold text-stone-900"
										showDelete
										onDelete={() => deleteCustomSection(section.id)}
									/>
									<EditableText
										value={section.content}
										onSave={(value) => {
											const updatedSections = termsContent.customSections!.map((s) =>
												s.id === section.id ? { ...s, content: value } : s,
											);
											return persistTerms({ ...termsContent, customSections: updatedSections });
										}}
										className="text-sm text-stone-700 leading-relaxed"
										multiline
									/>
								</section>
							))}
						</div>
					)}

					<AddSection onAdd={addCustomSection} />

					{/* Related Documents */}
					<section className="border-t border-stone-200 pt-6">
						<h3 className="text-lg font-semibold text-stone-900 mb-4">Related Documents</h3>
						<div className="flex flex-wrap gap-3">
							<Link
								href="/privacy-policy"
								className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-900 hover:border-brand_secondary hover:text-brand_secondary transition-colors"
							>
								<ShieldCheck className="w-4 h-4" />
								Privacy Policy
							</Link>
							<Link
								href="/sales-terms-and-conditions"
								className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-900 hover:border-brand_secondary hover:text-brand_secondary transition-colors"
							>
								<Scale className="w-4 h-4" />
								Sales Terms
							</Link>
							<Link
								href="/cancellation-policy"
								className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-900 hover:border-brand_secondary hover:text-brand_secondary transition-colors"
							>
								Cancellation Policy
							</Link>
							<Link
								href="/membership"
								className="inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-brand_secondary text-sm font-medium text-white hover:bg-brand_secondary/90 transition-colors"
							>
								<UserCheck className="w-4 h-4" />
								Membership Application
							</Link>
						</div>
					</section>
				</div>

				<p className="text-center text-sm text-stone-500 mt-6 tabular-nums">
					© {new Date().getFullYear()} Pashupatinath Norway Temple · Org. no. {orgNumber}
				</p>
			</main>
		</div>
	);
}

function TermCard({
	title,
	description,
	onSaveTitle,
	onSaveContent,
	onDelete,
}: {
	title: string;
	description: string;
	onSaveTitle?: (value: string) => void;
	onSaveContent?: (value: string) => void;
	onDelete?: () => void;
}) {
	return (
		<div className="bg-stone-50/70 rounded-lg p-4 border border-stone-200 space-y-1.5">
			{onSaveTitle ? (
				<EditableText
					value={title}
					onSave={onSaveTitle}
					className="text-base font-semibold text-stone-900"
					showDelete={!!onDelete}
					onDelete={onDelete}
				/>
			) : (
				<h3 className="text-base font-semibold text-stone-900">{title}</h3>
			)}
			{onSaveContent ? (
				<EditableText
					value={description}
					onSave={onSaveContent}
					className="text-sm text-stone-600 leading-relaxed"
					multiline
				/>
			) : (
				<p className="text-sm text-stone-600 leading-relaxed">{description}</p>
			)}
		</div>
	);
}
