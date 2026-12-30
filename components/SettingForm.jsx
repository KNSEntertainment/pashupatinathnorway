"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
	SOCIAL_KEYS,
	SOCIAL_PLATFORMS,
	sanitizeSocialUrl,
	validateSocialField,
} from "@/lib/socialLinks";

const EMPTY_FORM = {
	name: "",
	address: "",
	email: "",
	phone: "",
	mobile: "",
	facebook: "",
	youtube: "",
	instagram: "",
	linkedin: "",
	businessHoursMF: "",
	companyLogo: "",
	organizationNumber: "",
	dateOfEstablishment: "",
	website: "",
};

const SOCIAL_KEY_SET = new Set(SOCIAL_KEYS);

export default function SettingForm({ settingdata }) {
	const router = useRouter();
	const { toast } = useToast();
	const [formData, setFormData] = useState(EMPTY_FORM);
	const [submitting, setSubmitting] = useState(false);
	const [message, setMessage] = useState("");
	const [error, setError] = useState("");

	useEffect(() => {
		if (settingdata && settingdata.length > 0) {
			setFormData({ ...EMPTY_FORM, ...settingdata[0] });
		}
	}, [settingdata]);

	const handleChange = (e) => {
		const { name, value } = e.target;
		setFormData((prev) => ({ ...prev, [name]: value }));
	};

	const handleImageChange = async (e) => {
		const file = e.target.files[0];
		if (file) {
			setFormData((prev) => ({ ...prev, [e.target.name]: file }));
		}
	};

	const handleSubmit = async (e) => {
		e.preventDefault();
		setError("");
		setMessage("");

		// Validate social media URLs client-side before sending
		for (const platform of SOCIAL_PLATFORMS) {
			const check = validateSocialField(formData[platform.key], platform.label);
			if (!check.valid) {
				setError(check.error);
				toast({
					title: "Invalid social link",
					description: check.error,
					variant: "destructive",
				});
				return;
			}
		}

		setSubmitting(true);

		try {
			let url = "/api/settings";
			let method = "POST";
			if (formData._id) {
				url = `/api/settings/${formData._id}`;
				method = "PUT";
			}

			let body;
			let headers = {};

			if (formData.companyLogo instanceof File) {
				const form = new FormData();
				Object.keys(formData).forEach((key) => {
					const val = formData[key];
					if (key === "companyLogo") {
						form.append(key, val);
					} else if (SOCIAL_KEY_SET.has(key)) {
						// Always include social fields so empty strings clear previously saved URLs
						form.append(key, typeof val === "string" ? val.trim() : "");
					} else if (val !== undefined && val !== null && val !== "") {
						form.append(key, val);
					}
				});
				body = form;
			} else {
				headers = { "Content-Type": "application/json" };
				body = JSON.stringify(formData);
			}

			const response = await fetch(url, {
				method,
				headers,
				body,
			});

			const result = await response.json().catch(() => ({}));
			if (!response.ok) {
				throw new Error(
					result?.error ||
						(method === "POST" ? "Failed to create settings" : "Failed to update settings"),
				);
			}

			if (result.setting) {
				setFormData((prev) => ({ ...prev, ...result.setting }));
				if (typeof window !== "undefined") {
					window.dispatchEvent(
						new CustomEvent("settings-updated", { detail: result.setting }),
					);
				}
			}
			router.refresh();

			const successMsg =
				method === "POST" ? "Profile created successfully" : "Profile updated successfully";
			toast({
				title: "Settings saved",
				description: successMsg,
			});
			setMessage(successMsg);
		} catch (err) {
			const errMsg = err instanceof Error ? err.message : "Profile not updated. Please try again.";
			toast({
				title: "Update failed",
				description: errMsg,
				variant: "destructive",
			});
			setError(errMsg);
		} finally {
			setSubmitting(false);
		}
	};

	const companyLogoPreview =
		typeof formData.companyLogo === "string" && formData.companyLogo
			? formData.companyLogo
			: null;

	return (
		<form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 md:gap-12 bg-white px-2 md:px-12 md:pt-6 pb-2 md:pb-8">
			<div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="name">
						Name
					</label>
					<input type="text" id="name" name="name" value={formData.name || ""} onChange={handleChange} required className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>

				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="address">
						Address
					</label>
					<input type="text" id="address" name="address" value={formData.address || ""} onChange={handleChange} required className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="email">
						Email
					</label>
					<input type="email" id="email" name="email" value={formData.email || ""} onChange={handleChange} required className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="phone">
						Phone
					</label>
					<input type="tel" id="phone" name="phone" value={formData.phone || ""} onChange={handleChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="mobile">
						Mobile
					</label>
					<input type="tel" id="mobile" name="mobile" value={formData.mobile || ""} onChange={handleChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="businessHoursMF">
						Business Hours (Mon-Fri)
					</label>
					<input type="text" id="businessHoursMF" name="businessHoursMF" value={formData.businessHoursMF || ""} onChange={handleChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="organizationNumber">
						Organization Number
					</label>
					<input type="text" id="organizationNumber" name="organizationNumber" value={formData.organizationNumber || ""} onChange={handleChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" placeholder="e.g., 123456789" />
				</div>
				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="dateOfEstablishment">
						Date of Establishment
					</label>
					<input type="date" id="dateOfEstablishment" name="dateOfEstablishment" value={formData.dateOfEstablishment || ""} onChange={handleChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
			</div>
			<div>
				{SOCIAL_PLATFORMS.map((platform) => {
					const rawValue = formData[platform.key] || "";
					const testHref = sanitizeSocialUrl(rawValue);
					return (
						<div key={platform.key} className="mb-4">
							<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor={platform.key}>
								{platform.label}
							</label>
							<div className="flex gap-2">
								<input
									type="url"
									id={platform.key}
									name={platform.key}
									value={rawValue}
									onChange={handleChange}
									placeholder={platform.placeholder}
									className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline"
								/>
								{testHref && (
									<a
										href={testHref}
										target="_blank"
										rel="noopener noreferrer"
										title={`Open ${platform.label} link`}
										aria-label={`Open ${platform.label} link`}
										className="inline-flex items-center justify-center px-3 border border-stone-300 rounded text-stone-600 hover:text-brand_secondary hover:border-stone-400 transition-colors shrink-0"
									>
										<ExternalLink className="w-4 h-4" />
									</a>
								)}
							</div>
						</div>
					);
				})}

				<div className="mb-4">
					<label className="block text-gray-900 text-sm font-bold mb-2" htmlFor="companyLogo">
						Company Logo
					</label>
					{companyLogoPreview && <Image src={companyLogoPreview} alt="Company Logo" width={100} height={100} className="w-auto h-24 mb-2 rounded-full" />}
					<input type="file" id="companyLogo" name="companyLogo" onChange={handleImageChange} className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-900 leading-tight focus:outline-none focus:shadow-outline" />
				</div>
				<div className="grid justify-items-end gap-2 mt-8">
					<button type="submit" disabled={submitting} className={`px-4 py-2 rounded ${submitting ? "bg-neutral-400 cursor-not-allowed" : "bg-brand_primary hover:bg-brand_secondary hover:text-white"} text-gray-700 font-bold transition-colors`}>
						{submitting ? "Updating Profile..." : "Update Profile"}
					</button>
				</div>
				{error && <p className="text-brand_secondary mt-4 text-right text-sm">{error}</p>}
				{message && <p className="text-green-700 mt-4 text-right text-sm">{message}</p>}
			</div>
		</form>
	);
}
