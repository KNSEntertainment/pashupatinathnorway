"use client";

import { useState, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { EditableText } from "@/components/ui/EditableText";
import { AddSection } from "@/components/ui/AddSection";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { FileText, ShieldCheck, UserCheck, Scale } from "lucide-react";

interface CustomSection {
	id: string;
	title: string;
	content: string;
}

interface Settings {
	email?: string;
	website?: string;
	organizationNumber?: string;
	address?: string;
	[key: string]: unknown;
}

interface TitleDescItem {
	title: string;
	description: string;
	titleKey?: string;
}

interface TypePurposeItem {
	type: string;
	purpose: string;
	typeKey?: string;
}

interface PrivacyPolicyContent {
	title: string;
	lastUpdated: string;
	introduction: string;
	specialCategoryNotice?: {
		title: string;
		content: string;
	};
	informationWeCollect: {
		title: string;
		description: string;
		items: TitleDescItem[];
	};
	howWeUseInformation: {
		title: string;
		description: string;
		items: TypePurposeItem[];
	};
	dataProtection: {
		title: string;
		description: string;
		items: string[];
	};
	dataSharing: {
		title: string;
		description: string;
		items: TypePurposeItem[];
	};
	cookiesAndStorage?: {
		title: string;
		description: string;
		items: TitleDescItem[];
	};
	yourRights: {
		title: string;
		description: string;
		items: TitleDescItem[];
	};
	dataRetention: {
		title: string;
		description: string;
		items: string[];
	};
	childrensPrivacy: {
		title: string;
		content: string;
	};
	policyUpdates: {
		title: string;
		content: string;
	};
	contact: {
		title: string;
		description: string;
		email: string;
		website: string;
		organizationNumber: string;
	};
	customSections?: CustomSection[];
	[key: string]: unknown;
}

export default function PrivacyPolicy() {
	const [privacyPolicyContent, setPrivacyPolicyContent] = useState<PrivacyPolicyContent | null>(null);
	const [loading, setLoading] = useState(true);
	const [settings, setSettings] = useState<Settings | null>(null);

	useEffect(() => {
		fetchPrivacyPolicy();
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

	const fetchPrivacyPolicy = async () => {
		try {
			const response = await fetch("/api/privacy-policy");
			const result = await response.json();
			if (result.success) {
				setPrivacyPolicyContent(result.data);
			}
		} catch (error) {
			console.error("Error fetching privacy policy:", error);
		} finally {
			setLoading(false);
		}
	};

	const persistPolicy = async (updatedContent: PrivacyPolicyContent) => {
		const response = await fetch("/api/privacy-policy", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ content: updatedContent }),
		});
		if (!response.ok) {
			throw new Error("Failed to save");
		}
		setPrivacyPolicyContent(updatedContent);
	};

	const savePrivacyPolicy = async (section: string, newValue: string) => {
		if (!privacyPolicyContent) return;
		const updatedContent = { ...privacyPolicyContent };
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
		await persistPolicy(updatedContent);
	};

	const deleteSection = async (section: string) => {
		if (!privacyPolicyContent) return;
		const updatedContent = { ...privacyPolicyContent };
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
		await persistPolicy(updatedContent);
	};

	const addCustomSection = async (title: string, content: string) => {
		if (!privacyPolicyContent) return;
		const newSection: CustomSection = {
			id: Date.now().toString(),
			title,
			content,
		};
		const updatedContent: PrivacyPolicyContent = {
			...privacyPolicyContent,
			customSections: [...(privacyPolicyContent.customSections || []), newSection],
		};
		await persistPolicy(updatedContent);
	};

	const deleteCustomSection = async (sectionId: string) => {
		if (!privacyPolicyContent) return;
		const updatedContent: PrivacyPolicyContent = {
			...privacyPolicyContent,
			customSections: (privacyPolicyContent.customSections || []).filter((s) => s.id !== sectionId),
		};
		await persistPolicy(updatedContent);
	};

	const updateArraySection = async <T,>(
		sectionKey: "informationWeCollect" | "howWeUseInformation" | "dataSharing" | "cookiesAndStorage" | "yourRights",
		updater: (items: T[]) => T[],
	) => {
		if (!privacyPolicyContent) return;
		const sectionObj = privacyPolicyContent[sectionKey];
		if (!sectionObj) return;
		const nextItems = updater([...(sectionObj.items as T[])]);
		const updatedContent: PrivacyPolicyContent = {
			...privacyPolicyContent,
			[sectionKey]: {
				...sectionObj,
				items: nextItems,
			},
		};
		await persistPolicy(updatedContent);
	};

	const updateStringListSection = async (
		sectionKey: "dataProtection" | "dataRetention",
		updater: (items: string[]) => string[],
	) => {
		if (!privacyPolicyContent) return;
		const sectionObj = privacyPolicyContent[sectionKey];
		if (!sectionObj) return;
		const nextItems = updater([...sectionObj.items]);
		const updatedContent: PrivacyPolicyContent = {
			...privacyPolicyContent,
			[sectionKey]: {
				...sectionObj,
				items: nextItems,
			},
		};
		await persistPolicy(updatedContent);
	};

	if (loading) {
		return (
			<div className="flex justify-center items-center min-h-[60vh] bg-stone-50/70">
				<UniversalLoader text="Loading..." />
			</div>
		);
	}

	if (!privacyPolicyContent) {
		return (
			<div className="flex justify-center items-center min-h-[60vh] bg-stone-50/70 text-stone-700 text-base">
				Error loading privacy policy
			</div>
		);
	}

	const orgEmail = settings?.email || privacyPolicyContent.contact?.email || "norwaynepalihindutemple@gmail.com";
	const orgWebsite = settings?.website || privacyPolicyContent.contact?.website || "www.nepalihindu.no";
	const orgNumber = settings?.organizationNumber || privacyPolicyContent.contact?.organizationNumber || "926 499 211";

	return (
		<div className="bg-stone-50/70 py-10 sm:py-14">
			{/* Header */}
			<header className="max-w-4xl mx-auto px-4 sm:px-6 pb-8">
				<div className="h-1 w-14 bg-amber-500/80 mb-5" />
				<EditableText
					value={privacyPolicyContent.title}
					onSave={(value) => savePrivacyPolicy("title", value)}
					className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900"
					showDelete
					onDelete={() => deleteSection("title")}
				/>
				<div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600 tabular-nums">
					<EditableText
						value={`Last Updated: ${privacyPolicyContent.lastUpdated}`}
						onSave={(value) => savePrivacyPolicy("lastUpdated", value.replace("Last Updated: ", ""))}
						className="text-sm text-stone-600"
					/>
					<span aria-hidden="true">·</span>
					<span>Org. no. {orgNumber}</span>
					<span aria-hidden="true">·</span>
					<span>GDPR &amp; Norwegian Personal Data Act</span>
				</div>
			</header>

			{/* Main Content */}
			<main className="max-w-4xl mx-auto px-4 sm:px-6">
				<div className="bg-white rounded-xl border border-stone-200 shadow-sm p-6 sm:p-10 space-y-10">
					{/* Introduction */}
					<section>
						<EditableText
							value={privacyPolicyContent.introduction}
							onSave={(value) => savePrivacyPolicy("introduction", value)}
							className="text-base text-stone-700 leading-relaxed"
							multiline
							showDelete
							onDelete={() => deleteSection("introduction")}
						/>
					</section>

					{/* Special Category & National ID Notice */}
					{privacyPolicyContent.specialCategoryNotice && (
						<section className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-5 sm:p-6">
							<div className="flex items-start gap-3">
								<ShieldCheck className="w-5 h-5 text-amber-800 mt-1 flex-shrink-0" />
								<div className="flex-1 space-y-2">
									<EditableText
										value={privacyPolicyContent.specialCategoryNotice.title}
										onSave={(value) => savePrivacyPolicy("specialCategoryNotice.title", value)}
										className="text-lg sm:text-xl font-semibold text-stone-900"
										showDelete
										onDelete={() => deleteSection("specialCategoryNotice")}
									/>
									<EditableText
										value={privacyPolicyContent.specialCategoryNotice.content}
										onSave={(value) => savePrivacyPolicy("specialCategoryNotice.content", value)}
										className="text-sm text-stone-700 leading-relaxed"
										multiline
									/>
								</div>
							</div>
						</section>
					)}

					{/* Information We Collect */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.informationWeCollect.title}
							onSave={(value) => savePrivacyPolicy("informationWeCollect.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("informationWeCollect.title")}
						/>
						<EditableText
							value={privacyPolicyContent.informationWeCollect.description}
							onSave={(value) => savePrivacyPolicy("informationWeCollect.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="grid grid-cols-1 gap-3">
							{privacyPolicyContent.informationWeCollect.items.map((item, index) => (
								<InfoCard
									key={index}
									title={item.title}
									description={item.description}
									onSaveTitle={(value) =>
										updateArraySection<TitleDescItem>("informationWeCollect", (items) => {
											items[index] = { ...items[index], title: value };
											return items;
										})
									}
									onSaveContent={(value) =>
										updateArraySection<TitleDescItem>("informationWeCollect", (items) => {
											items[index] = { ...items[index], description: value };
											return items;
										})
									}
									onDelete={() =>
										updateArraySection<TitleDescItem>("informationWeCollect", (items) =>
											items.filter((_, i) => i !== index),
										)
									}
								/>
							))}
						</div>
					</section>

					{/* How We Use Information & Lawful Basis */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.howWeUseInformation.title}
							onSave={(value) => savePrivacyPolicy("howWeUseInformation.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("howWeUseInformation.title")}
						/>
						<EditableText
							value={privacyPolicyContent.howWeUseInformation.description}
							onSave={(value) => savePrivacyPolicy("howWeUseInformation.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="space-y-3">
							{privacyPolicyContent.howWeUseInformation.items.map((item, index) => (
								<ListEntry
									key={index}
									type={item.type}
									purpose={item.purpose}
									onSaveType={(value) =>
										updateArraySection<TypePurposeItem>("howWeUseInformation", (items) => {
											items[index] = { ...items[index], type: value };
											return items;
										})
									}
									onSavePurpose={(value) =>
										updateArraySection<TypePurposeItem>("howWeUseInformation", (items) => {
											items[index] = { ...items[index], purpose: value };
											return items;
										})
									}
									onDelete={() =>
										updateArraySection<TypePurposeItem>("howWeUseInformation", (items) =>
											items.filter((_, i) => i !== index),
										)
									}
								/>
							))}
						</div>
					</section>

					{/* Data Protection and Security */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.dataProtection.title}
							onSave={(value) => savePrivacyPolicy("dataProtection.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("dataProtection.title")}
						/>
						<EditableText
							value={privacyPolicyContent.dataProtection.description}
							onSave={(value) => savePrivacyPolicy("dataProtection.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-5 space-y-3">
							{privacyPolicyContent.dataProtection.items.map((item, index) => (
								<div key={index} className="flex items-start gap-3">
									<span className="mt-2 h-1.5 w-1.5 rounded-full bg-brand_secondary flex-shrink-0" />
									<EditableText
										value={item}
										onSave={(value) =>
											updateStringListSection("dataProtection", (items) => {
												items[index] = value;
												return items;
											})
										}
										className="text-sm text-stone-700 leading-relaxed"
										multiline
										showDelete
										onDelete={() =>
											updateStringListSection("dataProtection", (items) =>
												items.filter((_, i) => i !== index),
											)
										}
									/>
								</div>
							))}
						</div>
					</section>

					{/* Data Sharing & International Transfers */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.dataSharing.title}
							onSave={(value) => savePrivacyPolicy("dataSharing.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("dataSharing.title")}
						/>
						<EditableText
							value={privacyPolicyContent.dataSharing.description}
							onSave={(value) => savePrivacyPolicy("dataSharing.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="space-y-3">
							{privacyPolicyContent.dataSharing.items.map((item, index) => (
								<ListEntry
									key={index}
									type={item.type}
									purpose={item.purpose}
									onSaveType={(value) =>
										updateArraySection<TypePurposeItem>("dataSharing", (items) => {
											items[index] = { ...items[index], type: value };
											return items;
										})
									}
									onSavePurpose={(value) =>
										updateArraySection<TypePurposeItem>("dataSharing", (items) => {
											items[index] = { ...items[index], purpose: value };
											return items;
										})
									}
									onDelete={() =>
										updateArraySection<TypePurposeItem>("dataSharing", (items) =>
											items.filter((_, i) => i !== index),
										)
									}
								/>
							))}
						</div>
					</section>

					{/* Cookies & Local Browser Storage */}
					{privacyPolicyContent.cookiesAndStorage && (
						<section className="space-y-4">
							<EditableText
								value={privacyPolicyContent.cookiesAndStorage.title}
								onSave={(value) => savePrivacyPolicy("cookiesAndStorage.title", value)}
								className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
								showDelete
								onDelete={() => deleteSection("cookiesAndStorage")}
							/>
							<EditableText
								value={privacyPolicyContent.cookiesAndStorage.description}
								onSave={(value) => savePrivacyPolicy("cookiesAndStorage.description", value)}
								className="text-sm text-stone-600 leading-relaxed"
								multiline
							/>
							<div className="grid grid-cols-1 gap-3">
								{privacyPolicyContent.cookiesAndStorage.items.map((item, index) => (
									<InfoCard
										key={index}
										title={item.title}
										description={item.description}
										onSaveTitle={(value) =>
											updateArraySection<TitleDescItem>("cookiesAndStorage", (items) => {
												items[index] = { ...items[index], title: value };
												return items;
											})
										}
										onSaveContent={(value) =>
											updateArraySection<TitleDescItem>("cookiesAndStorage", (items) => {
												items[index] = { ...items[index], description: value };
												return items;
											})
										}
										onDelete={() =>
											updateArraySection<TitleDescItem>("cookiesAndStorage", (items) =>
												items.filter((_, i) => i !== index),
											)
										}
									/>
								))}
							</div>
						</section>
					)}

					{/* Data Retention */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.dataRetention.title}
							onSave={(value) => savePrivacyPolicy("dataRetention.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("dataRetention.title")}
						/>
						<EditableText
							value={privacyPolicyContent.dataRetention.description}
							onSave={(value) => savePrivacyPolicy("dataRetention.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="bg-stone-100/70 border border-stone-200 rounded-lg p-5 space-y-2.5 tabular-nums">
							{privacyPolicyContent.dataRetention.items.map((item, index) => (
								<div key={index} className="flex items-start gap-3">
									<span className="mt-2 h-1.5 w-1.5 rounded-full bg-stone-500 flex-shrink-0" />
									<EditableText
										value={item}
										onSave={(value) =>
											updateStringListSection("dataRetention", (items) => {
												items[index] = value;
												return items;
											})
										}
										className="text-sm text-stone-700 leading-relaxed"
										multiline
										showDelete
										onDelete={() =>
											updateStringListSection("dataRetention", (items) =>
												items.filter((_, i) => i !== index),
											)
										}
									/>
								</div>
							))}
						</div>
					</section>

					{/* Your Rights */}
					<section className="space-y-4">
						<EditableText
							value={privacyPolicyContent.yourRights.title}
							onSave={(value) => savePrivacyPolicy("yourRights.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("yourRights.title")}
						/>
						<EditableText
							value={privacyPolicyContent.yourRights.description}
							onSave={(value) => savePrivacyPolicy("yourRights.description", value)}
							className="text-sm text-stone-600 leading-relaxed"
							multiline
						/>
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{privacyPolicyContent.yourRights.items.map((item, index) => (
								<RightsCard
									key={index}
									title={item.title}
									description={item.description}
									onSaveTitle={(value) =>
										updateArraySection<TitleDescItem>("yourRights", (items) => {
											items[index] = { ...items[index], title: value };
											return items;
										})
									}
									onSaveContent={(value) =>
										updateArraySection<TitleDescItem>("yourRights", (items) => {
											items[index] = { ...items[index], description: value };
											return items;
										})
									}
									onDelete={() =>
										updateArraySection<TitleDescItem>("yourRights", (items) =>
											items.filter((_, i) => i !== index),
										)
									}
								/>
							))}
						</div>
					</section>

					{/* Children's Privacy & Automated Processing */}
					<section className="space-y-3">
						<EditableText
							value={privacyPolicyContent.childrensPrivacy.title}
							onSave={(value) => savePrivacyPolicy("childrensPrivacy.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900 border-b border-stone-200 pb-2"
							showDelete
							onDelete={() => deleteSection("childrensPrivacy.title")}
						/>
						<EditableText
							value={privacyPolicyContent.childrensPrivacy.content}
							onSave={(value) => savePrivacyPolicy("childrensPrivacy.content", value)}
							className="text-sm text-stone-700 leading-relaxed"
							multiline
						/>
					</section>

					{/* Policy Updates */}
					<section className="bg-stone-50/70 rounded-lg p-5 border border-stone-200 space-y-2">
						<EditableText
							value={privacyPolicyContent.policyUpdates.title}
							onSave={(value) => savePrivacyPolicy("policyUpdates.title", value)}
							className="text-lg font-semibold text-stone-900"
							showDelete
							onDelete={() => deleteSection("policyUpdates.title")}
						/>
						<EditableText
							value={privacyPolicyContent.policyUpdates.content}
							onSave={(value) => savePrivacyPolicy("policyUpdates.content", value)}
							className="text-sm text-stone-700 leading-relaxed"
							multiline
						/>
					</section>

					{/* Contact Information */}
					<section className="bg-stone-100/70 border-l-4 border-brand_secondary p-6 rounded-r-lg space-y-3">
						<EditableText
							value={privacyPolicyContent.contact.title}
							onSave={(value) => savePrivacyPolicy("contact.title", value)}
							className="text-lg sm:text-xl font-semibold text-stone-900"
							showDelete
							onDelete={() => deleteSection("contact.title")}
						/>
						<EditableText
							value={privacyPolicyContent.contact.description}
							onSave={(value) => savePrivacyPolicy("contact.description", value)}
							className="text-sm text-stone-700 leading-relaxed"
							multiline
						/>
						<div className="space-y-1.5 text-sm text-stone-800 tabular-nums">
							<div>
								<strong className="text-stone-900">Email:</strong>{" "}
								<a href={`mailto:${orgEmail}`} className="text-brand_secondary hover:underline">
									{orgEmail}
								</a>
							</div>
							<div>
								<strong className="text-stone-900">Website:</strong> {orgWebsite}
							</div>
							<div>
								<strong className="text-stone-900">Organization Number:</strong> {orgNumber}
							</div>
							<div>
								<strong className="text-stone-900">Supervisory Authority:</strong>{" "}
								<a
									href="https://www.datatilsynet.no"
									target="_blank"
									rel="noopener noreferrer"
									className="text-stone-900 underline underline-offset-2 hover:text-brand_secondary"
								>
									Datatilsynet (www.datatilsynet.no)
								</a>
								{" · "}P.O. Box 458 Sentrum, 0105 Oslo, Norway{" · "}Tel. 22 39 69 00
							</div>
						</div>
					</section>

					{/* Custom Sections */}
					{privacyPolicyContent.customSections && privacyPolicyContent.customSections.length > 0 && (
						<div className="space-y-6">
							{privacyPolicyContent.customSections.map((section) => (
								<section key={section.id} className="bg-stone-50/70 rounded-lg p-6 border border-stone-200 space-y-3">
									<EditableText
										value={section.title}
										onSave={(value) => {
											const updatedSections = privacyPolicyContent.customSections!.map((s) =>
												s.id === section.id ? { ...s, title: value } : s,
											);
											return persistPolicy({ ...privacyPolicyContent, customSections: updatedSections });
										}}
										className="text-lg sm:text-xl font-semibold text-stone-900"
										showDelete
										onDelete={() => deleteCustomSection(section.id)}
									/>
									<EditableText
										value={section.content}
										onSave={(value) => {
											const updatedSections = privacyPolicyContent.customSections!.map((s) =>
												s.id === section.id ? { ...s, content: value } : s,
											);
											return persistPolicy({ ...privacyPolicyContent, customSections: updatedSections });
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
								href="/terms-and-conditions"
								className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-900 hover:border-brand_secondary hover:text-brand_secondary transition-colors"
							>
								<FileText className="w-4 h-4" />
								Terms and Conditions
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
					© {new Date().getFullYear()} Pashupatinath Norway Temple · Org. no. {orgNumber} · Effective {privacyPolicyContent.lastUpdated}
				</p>
			</main>
		</div>
	);
}

function InfoCard({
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

function ListEntry({
	type,
	purpose,
	onSaveType,
	onSavePurpose,
	onDelete,
}: {
	type: string;
	purpose: string;
	onSaveType?: (value: string) => void;
	onSavePurpose?: (value: string) => void;
	onDelete?: () => void;
}) {
	return (
		<div className="flex items-start gap-3 pb-3 border-b border-stone-100 last:border-b-0 last:pb-0">
			<span className="mt-2 h-1.5 w-1.5 rounded-full bg-amber-500/80 flex-shrink-0" />
			<div className="text-sm text-stone-700 leading-relaxed flex-1">
				{onSaveType ? (
					<EditableText
						value={type}
						onSave={onSaveType}
						className="font-semibold text-stone-900 inline"
						showDelete={!!onDelete}
						onDelete={onDelete}
					/>
				) : (
					<span className="font-semibold text-stone-900">{type}</span>
				)}
				{" — "}
				{onSavePurpose ? (
					<EditableText
						value={purpose}
						onSave={onSavePurpose}
						className="text-stone-700 inline"
						multiline
					/>
				) : (
					<span>{purpose}</span>
				)}
			</div>
		</div>
	);
}

function RightsCard({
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
		<div className="bg-stone-50/70 rounded-lg p-4 border border-stone-200 border-t-2 border-t-emerald-600/70 space-y-1.5">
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
