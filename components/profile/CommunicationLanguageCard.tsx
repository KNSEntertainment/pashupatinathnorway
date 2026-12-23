"use client";

import { useEffect, useState } from "react";
import { Check, Languages } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type LanguageOption = "en" | "ne";

const OPTIONS: ReadonlyArray<{
	value: LanguageOption;
	label: string;
	nativeLabel: string;
	description: string;
}> = [
	{
		value: "en",
		label: "English",
		nativeLabel: "English",
		description: "Receive temple emails and updates in English only.",
	},
	{
		value: "ne",
		label: "Nepali",
		nativeLabel: "नेपाली",
		description: "मन्दिरका सबै इमेल र सूचनाहरू नेपाली भाषामा मात्र प्राप्त गर्नुहोस्।",
	},
];

export default function CommunicationLanguageCard() {
	const { toast } = useToast();
	const [selected, setSelected] = useState<LanguageOption>("en");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		let cancelled = false;
		fetch("/api/users/communication-preferences", { cache: "no-store" })
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (!cancelled && (data?.preferredLanguage === "en" || data?.preferredLanguage === "ne")) {
					setSelected(data.preferredLanguage);
				}
			})
			.catch((err) => {
				console.error("Failed to load communication language:", err);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const handleSelect = async (next: LanguageOption) => {
		if (next === selected || saving) return;
		const previous = selected;
		setSelected(next);
		setSaving(true);
		try {
			const res = await fetch("/api/users/communication-preferences", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ preferredLanguage: next }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to update preference");
			toast({
				title: next === "ne" ? "भाषा अपडेट गरियो" : "Preference updated",
				description:
					data?.message ||
					(next === "ne"
						? "सञ्चार भाषा नेपालीमा सेट गरियो।"
						: "Communication language set to English."),
			});
		} catch (error) {
			setSelected(previous);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Could not save language preference",
				variant: "destructive",
			});
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="mb-6 bg-stone-50/70 border border-stone-200 rounded-xl shadow-sm p-5 sm:p-6">
			<div className="flex items-start gap-3 mb-4">
				<div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
					<Languages className="w-4 h-4 text-amber-900" />
				</div>
				<div>
					<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
						Communication Language
					</h2>
					<p className="text-sm text-stone-600 mt-0.5">
						Choose whether you want to receive all automated temple emails in English only or Nepali only.
					</p>
				</div>
			</div>

			<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{OPTIONS.map((option) => {
					const active = selected === option.value;
					return (
						<button
							key={option.value}
							type="button"
							disabled={loading || saving}
							onClick={() => handleSelect(option.value)}
							className={`text-left rounded-lg border p-4 transition-colors disabled:opacity-60 ${
								active
									? "border-brand_secondary bg-amber-50/35"
									: "border-stone-200 bg-white hover:border-stone-300"
							}`}
						>
							<div className="flex items-center justify-between gap-2">
								<span className="text-base font-semibold text-stone-900">
									{option.nativeLabel}
									{option.nativeLabel !== option.label && (
										<span className="ml-2 text-sm font-normal text-stone-500">
											· {option.label}
										</span>
									)}
								</span>
								{active && (
									<span className="inline-flex items-center gap-1 text-sm font-medium text-brand_secondary">
										<Check className="w-4 h-4" />
										Selected
									</span>
								)}
							</div>
							<p className="text-sm text-stone-600 mt-1.5">{option.description}</p>
						</button>
					);
				})}
			</div>
		</div>
	);
}
