"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter, useParams } from "next/navigation";
import { Eye, EyeOff, CheckCircle } from "lucide-react";

interface Translations {
	title: string;
	subtitle: string;
	newPassword: string;
	confirmPassword: string;
	setPassword: string;
	passwordMismatch: string;
	passwordTooShort: string;
	success: string;
	successMessage: string;
	error: string;
	invalidToken: string;
	redirecting: string;
	goToLogin: string;
}

interface Props {
	translations: Translations;
}

export default function SetPasswordClient({ translations: t }: Props) {
	const searchParams = useSearchParams();
	const router = useRouter();
	const params = useParams();
	const locale = params.locale as string;
	const token = searchParams.get("token");

	const [formData, setFormData] = useState({
		email: "",
		password: "",
		confirmPassword: "",
	});
	const [requiresEmailSetup, setRequiresEmailSetup] = useState(false);
	const [currentEmail, setCurrentEmail] = useState("");
	const [memberName, setMemberName] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [showConfirmPassword, setShowConfirmPassword] = useState(false);
	const [error, setError] = useState("");
	const [success, setSuccess] = useState(false);
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		if (!token) {
			setError(t.invalidToken);
			return;
		}

		fetch(`/api/password/reset?token=${encodeURIComponent(token)}`)
			.then((res) => res.json())
			.then((data) => {
				if (data.valid) {
					setRequiresEmailSetup(Boolean(data.requiresEmailSetup));
					setCurrentEmail(data.currentEmail || "");
					setMemberName(data.memberName || "");
				}
			})
			.catch(() => {
				// Fallback gracefully; POST will still validate token
			});
	}, [token, t]);

	const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		setFormData({
			...formData,
			[e.target.name]: e.target.value,
		});
		setError("");
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");

		if (requiresEmailSetup) {
			const trimmedEmail = formData.email.trim();
			if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
				setError("Please enter your own valid personal email address.");
				return;
			}
			if (currentEmail && trimmedEmail.toLowerCase() === currentEmail.toLowerCase()) {
				setError("This email is shared with another family member. Please enter your own unique email address.");
				return;
			}
		}

		if (formData.password.length < 6) {
			setError(t.passwordTooShort);
			return;
		}

		if (formData.password !== formData.confirmPassword) {
			setError(t.passwordMismatch);
			return;
		}

		setLoading(true);

		try {
			const response = await fetch("/api/password/reset", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					token,
					password: formData.password,
					...(formData.email.trim() ? { email: formData.email.trim() } : {}),
				}),
			});

			const data = await response.json();

			if (!response.ok) {
				setError(data.error || t.error);
				setLoading(false);
				return;
			}

			setSuccess(true);
			setTimeout(() => {
				router.push(`/${locale}/login`);
			}, 3000);
		} catch (error) {
			setError(error instanceof Error ? error.message : String(error));
			setLoading(false);
		}
	};

	if (success) {
		return (
			<div className="min-h-screen flex items-center justify-center p-4">
				<div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full text-center">
					<div className="flex justify-center mb-4">
						<CheckCircle className="w-16 h-16 text-success0" />
					</div>
					<h2 className="text-2xl font-bold text-gray-900 mb-2">{t.success}</h2>
					<p className="text-gray-900 mb-4">{t.successMessage}</p>
					<p className="text-sm text-gray-900">{t.redirecting}</p>
					<button onClick={() => router.push(`/${locale}/login`)} className="mt-4 text-brand_primary hover:text-brand_primary underline">
						{t.goToLogin}
					</button>
				</div>
			</div>
		);
	}

	return (
		<div className="h-[600px] flex items-center justify-center p-4">
			<div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
				<h1 className="text-3xl font-bold text-gray-900 mb-2">{t.title}</h1>
				<p className="text-gray-900 mb-6">{t.subtitle}</p>

				{error && <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded mb-4">{error}</div>}

				<form onSubmit={handleSubmit} className="space-y-4">
					{requiresEmailSetup && (
						<div className="bg-blue-50 border border-blue-200 rounded-lg p-3 space-y-2">
							<p className="text-xs text-blue-800">
								{memberName ? `Welcome, ${memberName}! ` : ""}Your account currently shares a family email ({currentEmail}). Please enter your own unique email address for your login:
							</p>
							<div>
								<label htmlFor="email" className="block text-sm font-medium text-gray-900 mb-1">
									Personal Email Address *
								</label>
								<input
									type="email"
									id="email"
									name="email"
									value={formData.email}
									onChange={handleChange}
									placeholder="your.email@example.com"
									className="w-full px-4 py-2 border border-light rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
									required
									disabled={!token || loading}
								/>
							</div>
						</div>
					)}
					<div>
						<label htmlFor="password" className="block text-sm font-medium text-gray-900 mb-1">
							{t.newPassword}
						</label>
						<div className="relative">
							<input type={showPassword ? "text" : "password"} id="password" name="password" value={formData.password} onChange={handleChange} className="w-full px-4 py-2 border border-light rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required disabled={!token || loading} />
							<button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-900 hover:text-gray-900">
								{showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
							</button>
						</div>
					</div>

					<div>
						<label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-900 mb-1">
							{t.confirmPassword}
						</label>
						<div className="relative">
							<input type={showConfirmPassword ? "text" : "password"} id="confirmPassword" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} className="w-full px-4 py-2 border border-light rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required disabled={!token || loading} />
							<button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-900 hover:text-gray-900">
								{showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
							</button>
						</div>
					</div>

					<button type="submit" disabled={!token || loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors disabled:bg-neutral-400 disabled:cursor-not-allowed">
						{loading ? "Setting Password..." : t.setPassword}
					</button>
				</form>

				<div className="mt-6 text-center">
					<p className="text-sm text-gray-900">Password must be at least 6 characters long</p>
				</div>
			</div>
		</div>
	);
}
