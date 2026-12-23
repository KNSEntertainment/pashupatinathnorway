"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Languages } from "lucide-react";
import UniversalLoader from "@/components/ui/UniversalLoader";

type LanguageOption = "en" | "ne";

function CommunicationPreferencesContent() {
	const searchParams = useSearchParams();
	const email = searchParams.get("email") || "";
	const token = searchParams.get("token") || "";

	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [selected, setSelected] = useState<LanguageOption>("en");
	const [error, setError] = useState<string | null>(null);
	const [savedMessage, setSavedMessage] = useState<string | null>(null);

	const loadPreference = useCallback(async () => {
		if (!email || !token) {
			setError("This preference link is missing required details. Please open it directly from a recent temple email.");
			setLoading(false);
			return;
		}
		try {
			setLoading(true);
			setError(null);
			const res = await fetch(
				`/api/public/communication-preferences?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`,
				{ cache: "no-store" },
			);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Invalid or expired preference link.");
			setSelected(data.preferredLanguage === "ne" ? "ne" : "en");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not load your email language preference.");
		} finally {
			setLoading(false);
		}
	}, [email, token]);

	useEffect(() => {
		loadPreference();
	}, [loadPreference]);

	const handleSave = async (lang: LanguageOption) => {
		if (saving) return;
		setSaving(true);
		setSavedMessage(null);
		setError(null);
		try {
			const res = await fetch("/api/public/communication-preferences", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email, token, preferredLanguage: lang }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to update preference.");
			setSelected(lang);
			setSavedMessage(
				lang === "ne"
					? "तपाईंको सञ्चार भाषा नेपालीमा सुरक्षित गरिएको छ।"
					: "Your communication language has been saved as English.",
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save your preference.");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="min-h-[70vh] bg-stone-50/70 py-14 px-4">
			<div className="max-w-xl mx-auto bg-white border border-stone-200 rounded-xl shadow-sm p-6 sm:p-8 space-y-6">
				<div className="text-center space-y-2">
					<div className="w-11 h-11 mx-auto rounded-lg bg-amber-50 border border-amber-200/80 flex items-center justify-center">
						<Languages className="w-5 h-5 text-amber-900" />
					</div>
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						Email Language
					</h1>
					<div className="h-1 w-12 bg-amber-500/80 mx-auto rounded-full" />
					<p className="text-sm text-stone-600 pt-1">
						Choose whether you prefer temple emails in English only or Nepali only.
					</p>
				</div>

				{loading ? (
					<div className="py-8 flex justify-center">
						<UniversalLoader text="Loading preference..." />
					</div>
				) : error ? (
					<div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
						{error}
					</div>
				) : (
					<div className="space-y-4">
						<p className="text-sm text-stone-600 text-center">
							Account: <strong className="text-stone-900">{email}</strong>
						</p>

						<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{(
								[
									{
										value: "en",
										title: "English",
										subtitle: "Receive emails in English only",
									},
									{
										value: "ne",
										title: "नेपाली",
										subtitle: "इमेल नेपाली भाषामा मात्र प्राप्त गर्नुहोस्",
									},
								] as const
							).map((opt) => {
								const active = selected === opt.value;
								return (
									<button
										key={opt.value}
										type="button"
										disabled={saving}
										onClick={() => handleSave(opt.value)}
										className={`text-left rounded-lg border p-4 transition-colors disabled:opacity-60 ${
											active
												? "border-brand_secondary bg-amber-50/35"
												: "border-stone-200 bg-white hover:border-stone-300"
										}`}
									>
										<div className="flex items-center justify-between gap-2">
											<span className="text-base font-semibold text-stone-900">
												{opt.title}
											</span>
											{active && <Check className="w-4 h-4 text-brand_secondary" />}
										</div>
										<p className="text-sm text-stone-600 mt-1">{opt.subtitle}</p>
									</button>
								);
							})}
						</div>

						{savedMessage && (
							<div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-sm text-center font-medium">
								{savedMessage}
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}

export default function CommunicationPreferencesPage() {
	return (
		<Suspense
			fallback={
				<div className="min-h-[60vh] flex items-center justify-center">
					<UniversalLoader text="Loading..." />
				</div>
			}
		>
			<CommunicationPreferencesContent />
		</Suspense>
	);
}
