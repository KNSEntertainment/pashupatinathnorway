"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
// import SimpleMemberStats from "@/components/membership/SimpleMemberStats";
import { MembershipTranslations } from "@/components/membership/types/membership";
import { useMembershipForm } from "@/app/[locale]/membership/hooks/useMembershipForm";
import { useParentAddChild } from "@/app/[locale]/membership/hooks/useParentAddChild";
import { useOTPVerification } from "@/app/[locale]/membership/hooks/useOTPVerification";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { useAddressAutocomplete } from "@/app/[locale]/membership/hooks/useAddressAutocomplete";
import { OTPModal } from "@/components/membership/OTPModal";
import { SuccessModal } from "@/components/membership/SuccessModal";
import { AddressField } from "@/components/membership/AddressField";
import { FamilyMemberCard } from "@/components/membership/FamilyMemberCard";
import { FormField, StyledInput } from "@/components/membership/FormField";

interface Props {
	translations: MembershipTranslations;
	locale: string;
}

export default function MembershipPageClient({ translations: t, locale }: Props) {
	const tr = useTranslations("membership");
	const [mode, setMode] = useState<"new" | "add-child">("new");

	// --- Hooks ---
	const form = useMembershipForm();
	const parentAddChild = useParentAddChild();

	const otp = useOTPVerification({
		phone: form.formData.phone,
		onVerified: async () => {
			await form.submitForm();
		},
	});

	const address = useAddressAutocomplete({
		address: form.formData.address,
		onApply: form.applyAddressSuggestion,
	});

	const switchToAddChildMode = () => {
		if (form.formData.personalNumber) {
			parentAddChild.prefillParentPersonalNumber(form.formData.personalNumber);
		}
		setMode("add-child");
	};

	// --- Submit handler ---
	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		const valid = form.validateAll();
		if (!valid) {
			requestAnimationFrame(() => {
				const firstError = document.querySelector("form .text-red-600");
				firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
			});
			return;
		}

		const personalNumbersAvailable = await form.verifyAllPersonalNumbersAvailable();
		if (!personalNumbersAvailable) {
			requestAnimationFrame(() => {
				const firstError = document.querySelector("form .text-red-600");
				firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
			});
			return;
		}

		if (!otp.phoneVerified) {
			await otp.openModal();
			return;
		}

		await form.submitForm();
	};

	const handleParentAddChildSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const ok = await parentAddChild.submitChildren();
		if (!ok) {
			requestAnimationFrame(() => {
				const firstError = document.querySelector("form .text-red-600");
				firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
			});
		}
	};

	// --- Family member labels (avoids prop-drilling repetition) ---
	const familyMemberLabels = {
		title: tr("family_member_title"),
		remove: tr("remove"),
		firstName: tr("family_member_first_name"),
		firstNamePlaceholder: tr("family_member_first_name_placeholder"),
		middleName: tr("family_member_middle_name"),
		middleNamePlaceholder: tr("family_member_middle_name_placeholder"),
		lastName: tr("family_member_last_name"),
		lastNamePlaceholder: tr("family_member_last_name_placeholder"),
		personalNumber: tr("family_member_personal_number"),
		personalNumberPlaceholder: tr("family_member_personal_number_placeholder"),
		email: tr("family_member_email_address"),
		emailPlaceholder: tr("family_member_email_address_placeholder"),
		phone: tr("family_member_phone_number"),
		phonePlaceholder: tr("family_member_phone_number_placeholder"),
	};

	return (
		<>
			<OTPModal
				show={mode === "new" ? otp.showOTPModal : parentAddChild.showOTPModal}
				phone={mode === "new" ? form.formData.phone : parentAddChild.parentPhone}
				otpCode={mode === "new" ? otp.otpCode : parentAddChild.otpCode}
				otpSent={mode === "new" ? otp.otpSent : parentAddChild.otpSent}
				otpSending={mode === "new" ? otp.otpSending : parentAddChild.otpSending}
				otpError={mode === "new" ? otp.otpError : parentAddChild.otpError}
				verifying={mode === "new" ? otp.verifying : parentAddChild.verifying}
				countdown={mode === "new" ? otp.countdown : parentAddChild.countdown}
				onOtpChange={mode === "new" ? otp.setOtpCode : parentAddChild.setOtpCode}
				onVerify={mode === "new" ? otp.verifyOTPCode : parentAddChild.verifyParentOTPCode}
				onResend={mode === "new" ? otp.resendOTP : parentAddChild.resendParentOTP}
				onClose={mode === "new" ? otp.closeModal : parentAddChild.closeOTPModal}
				submitLabel={mode === "add-child" ? "Verify Parent" : "Verify & Submit"}
			/>

			<SuccessModal
				show={mode === "new" ? form.showSuccessModal : parentAddChild.showSuccessModal}
				message={mode === "new" ? form.successMessage : parentAddChild.successMessage}
				submitAnotherLabel={t.submit_another}
				onSubmitAnother={() => {
					if (mode === "new") {
						form.setShowSuccessModal(false);
						form.resetForm();
						otp.reset();
					} else {
						parentAddChild.setShowSuccessModal(false);
						parentAddChild.resetAll();
					}
				}}
				onGoHome={() => {
					form.setShowSuccessModal(false);
					parentAddChild.setShowSuccessModal(false);
					window.location.href = "/";
				}}
			/>

			<div className="container mx-auto md:px-4 md:pb-12">
				<div className="grid grid-cols-1 md:grid-cols-3 gap-8">
					{/* ── Membership Form ── */}
					<div className="md:col-span-2 md:mt-8 md:shadow-md p-8 md:px-12 bg-brand_primary relative overflow-hidden">
						<div className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-50" />

						<div className="relative z-10 flex flex-col items-start md:items-center md:text-center mb-6">
							<h2 className="text-2xl md:text-3xl font-bold text-stone-900 mb-2">{t.title}</h2>
							<p className="text-stone-900 mb-4">{t.subtitle}</p>
							<div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 rounded-lg bg-stone-50/90 border border-stone-200 text-sm text-stone-800 shadow-sm">
								<span>{tr("already_member_prompt")}</span>
								<Link
									href="/membership-status"
									className="font-semibold text-brand_secondary hover:text-brand_secondary_light underline underline-offset-4 transition-colors duration-200"
								>
									{tr("check_here")}
								</Link>
							</div>
						</div>

						{/* ── Mode Switcher ── */}
						<div className="relative z-10 mb-6 border-b border-stone-300/80 flex flex-wrap gap-4" role="tablist" aria-label="Membership registration mode">
							<button
								type="button"
								role="tab"
								aria-selected={mode === "new"}
								onClick={() => setMode("new")}
								className={`pb-3 text-sm sm:text-base transition-colors border-b-2 -mb-px ${
									mode === "new"
										? "border-brand_secondary text-stone-900 font-semibold"
										: "border-transparent text-stone-600 hover:text-stone-900 font-medium"
								}`}
							>
								{tr("mode_new_member")}
							</button>
							<button
								type="button"
								role="tab"
								aria-selected={mode === "add-child"}
								onClick={() => setMode("add-child")}
								className={`pb-3 text-sm sm:text-base transition-colors border-b-2 -mb-px ${
									mode === "add-child"
										? "border-brand_secondary text-stone-900 font-semibold"
										: "border-transparent text-stone-600 hover:text-stone-900 font-medium"
								}`}
							>
								{tr("mode_existing_parent_add_child")}
							</button>
						</div>

						{mode === "add-child" ? (
							<form className="relative z-10 space-y-6" onSubmit={handleParentAddChildSubmit} noValidate>
								{!parentAddChild.parentVerificationToken || !parentAddChild.parentSummary ? (
									<section className="rounded-lg bg-stone-50/90 border border-stone-200 p-5 sm:p-6 shadow-sm space-y-5">
										<div>
											<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{tr("parent_verify_title")}</h3>
											<p className="text-sm text-stone-600 mt-1">{tr("parent_verify_desc")}</p>
										</div>

										<div className="grid md:grid-cols-2 gap-5">
											<FormField label={tr("parent_personal_number")} required error={parentAddChild.errors.personalNumber}>
												<StyledInput
													type="text"
													inputMode="numeric"
													value={parentAddChild.parentPersonalNumber}
													onChange={(e) => parentAddChild.handleParentPersonalNumberChange(e.target.value)}
													pattern="\d{11}"
													hasError={!!parentAddChild.errors.personalNumber}
													className="bg-white h-11 text-base tabular-nums"
													placeholder={t.personal_number_placeholder}
												/>
											</FormField>

											<FormField label={tr("parent_phone_number")} required error={parentAddChild.errors.phone}>
												<StyledInput
													type="tel"
													inputMode="numeric"
													value={parentAddChild.parentPhone}
													onChange={(e) => parentAddChild.handleParentPhoneChange(e.target.value)}
													hasError={!!parentAddChild.errors.phone}
													className="bg-white h-11 text-base tabular-nums"
													placeholder={t.phone_number_placeholder}
												/>
											</FormField>
										</div>

										<div className="flex flex-wrap items-center gap-3 pt-1">
											<button
												type="button"
												onClick={parentAddChild.startParentVerification}
												disabled={parentAddChild.otpSending}
												className={`bg-brand_secondary text-white px-6 h-12 rounded-lg font-semibold transition-colors shadow-sm ${
													parentAddChild.otpSending ? "opacity-50 cursor-not-allowed" : "hover:bg-brand_secondary_light"
												}`}
											>
												{parentAddChild.otpSending ? "Sending code..." : tr("verify_parent_sms")}
											</button>
										</div>
									</section>
								) : (
									<>
										{/* Verified Parent Banner */}
										<div className="rounded-lg bg-emerald-50/90 border border-emerald-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
											<div className="space-y-1">
												<p className="text-sm font-semibold text-emerald-900">
													{tr("verified_parent_label")}: {[parentAddChild.parentSummary.firstName, parentAddChild.parentSummary.middleName, parentAddChild.parentSummary.lastName].filter(Boolean).join(" ")}
												</p>
												<p className="text-sm text-emerald-800 tabular-nums">
													{parentAddChild.parentSummary.address}, {parentAddChild.parentSummary.postalCode} {parentAddChild.parentSummary.city}
												</p>
												<p className="text-sm text-emerald-700">{tr("shared_address_note")}</p>
											</div>
											<button
												type="button"
												onClick={parentAddChild.clearParentVerification}
												className="self-start sm:self-center text-sm font-medium text-stone-700 hover:text-stone-900 underline underline-offset-4 whitespace-nowrap"
											>
												{tr("change_parent")}
											</button>
										</div>

										{/* Existing Registered Children (if any) */}
										{parentAddChild.existingChildren.length > 0 && (
											<section className="rounded-lg bg-stone-50/90 border border-stone-200 p-4 sm:p-5 space-y-3 shadow-sm">
												<div>
													<h3 className="text-base sm:text-lg font-semibold text-stone-900">
														{tr("existing_children_title")} ({parentAddChild.existingChildren.length})
													</h3>
													<p className="text-sm text-stone-600 mt-0.5">{tr("existing_children_desc")}</p>
												</div>
												<ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
													{parentAddChild.existingChildren.map((child) => {
														const fullName = [child.firstName, child.middleName, child.lastName].filter(Boolean).join(" ");
														return (
															<li key={child.membershipId} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
																<span className="text-base font-medium text-stone-900">{fullName}</span>
																<span className="text-sm text-stone-600 tabular-nums">
																	{child.membershipId} · {child.membershipType} · {child.membershipStatus}
																</span>
															</li>
														);
													})}
												</ul>
											</section>
										)}

										{/* Children Under 15 Section */}
										<section>
											<div className="flex flex-wrap justify-between items-center gap-3 mb-4">
												<h3 className="text-lg sm:text-xl font-semibold text-stone-900">{tr("family_members")}</h3>
												<button
													type="button"
													onClick={parentAddChild.addChild}
													className="bg-brand_secondary text-white px-4 py-2 rounded-lg transition-colors text-sm font-medium hover:bg-brand_secondary_light"
												>
													{tr("add_another_child")}
												</button>
											</div>

											{parentAddChild.children.length === 0 ? (
												<p className="text-stone-700 text-sm italic">{tr("no_family_members")}</p>
											) : (
												<div className="space-y-4">
													{parentAddChild.children.map((member, index) => (
														<FamilyMemberCard
															key={member.id}
															member={member}
															index={index}
															errors={parentAddChild.childErrors}
															personalNumberStatus={parentAddChild.childPNStatus[member.id] || ""}
															onUpdate={parentAddChild.updateChild}
															onPersonalNumberBlur={parentAddChild.handleChildPersonalNumberBlur}
															onRemove={parentAddChild.removeChild}
															labels={familyMemberLabels}
														/>
													))}
												</div>
											)}
										</section>

										{/* Terms */}
										<div className="rounded-lg p-2 md:p-4 bg-stone-50/70 border border-stone-200">
											<label className="flex items-start cursor-pointer">
												<input
													type="checkbox"
													checked={parentAddChild.agreeTerms}
													onChange={(e) => parentAddChild.setAgreeTerms(e.target.checked)}
													className="w-5 h-5 text-brand_primary rounded mt-1"
												/>
												<span className="ml-2 md:ml-3 text-stone-900 text-sm sm:text-base">
													{t.agree_terms_prefix}{" "}
													<Link href="/terms-and-conditions" className="text-stone-900 underline">
														{t.terms_and_conditions}
													</Link>{" "}
													{t.and}{" "}
													<Link href="/privacy-policy" className="text-stone-900 underline">
														{t.privacy_policy}
													</Link>
													{locale === "ne" && "संग सहमत छु।"}
													<span className="text-red-500"> *</span>
												</span>
											</label>
											{parentAddChild.errors.terms && <p className="text-red-600 text-sm mt-2">{parentAddChild.errors.terms}</p>}
										</div>

										{parentAddChild.submitError && (
											<div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
												{parentAddChild.submitError}
											</div>
										)}

										<div className="flex gap-4">
											<button
												type="submit"
												disabled={parentAddChild.isSubmitting}
												className={`flex-1 bg-brand_secondary text-white h-12 px-6 md:px-8 rounded-lg font-semibold transition-colors shadow-sm ${
													parentAddChild.isSubmitting ? "opacity-50 cursor-not-allowed" : "hover:bg-brand_secondary_light"
												}`}
											>
												{parentAddChild.isSubmitting ? tr("submitting") : tr("submit_child_membership")}
											</button>
											<button
												type="button"
												onClick={parentAddChild.resetAll}
												className="px-6 md:px-8 h-12 border-2 border-light text-stone-900 rounded-lg font-semibold hover:bg-light transition-colors"
											>
												{t.reset}
											</button>
										</div>
									</>
								)}
							</form>
						) : (
						<form className="relative z-10 space-y-6" onSubmit={handleSubmit} noValidate>
							{/* ── Personal Information ── */}
							<section>
								<h3 className="text-xl font-semibold text-gray-900 mb-4">{t.personal_info}</h3>
								<div className="grid md:grid-cols-2 gap-6">
									{/* Personal Number */}
									<FormField label={t.personal_number} required error={form.errors.personalNumber}>
										<div className="relative">
											<StyledInput type="text" inputMode="numeric" name="personalNumber" value={form.formData.personalNumber} onChange={form.handleChange} onBlur={form.handlePersonalNumberBlur} pattern="\d{11}" hasError={!!form.errors.personalNumber} isSuccess={form.personalNumberStatus === "available"} placeholder={t.personal_number_placeholder} />
										</div>
										{form.personalNumberStatus === "checking" && <p className="text-brand_primary text-sm mt-1">Checking availability...</p>}
										{form.personalNumberStatus === "exists" && (
											<button type="button" onClick={switchToAddChildMode} className="mt-1.5 text-sm font-medium text-brand_secondary hover:underline text-left">
												{tr("switch_to_add_child_hint")}
											</button>
										)}
									</FormField>

									{/* First Name */}
									<FormField label={t.first_name} required error={form.errors.firstName}>
										<StyledInput type="text" name="firstName" value={form.formData.firstName} onChange={form.handleChange} hasError={!!form.errors.firstName} placeholder={t.first_name_placeholder} />
									</FormField>

									{/* Middle Name */}
									<FormField label={t.middle_name}>
										<StyledInput type="text" name="middleName" value={form.formData.middleName} onChange={form.handleChange} placeholder={t.middle_name_placeholder} />
									</FormField>

									{/* Last Name */}
									<FormField label={t.last_name} required error={form.errors.lastName}>
										<StyledInput type="text" name="lastName" value={form.formData.lastName} onChange={form.handleChange} hasError={!!form.errors.lastName} placeholder={t.last_name_placeholder} />
									</FormField>

									{/* Email */}
									<FormField label={t.email_address} required error={form.errors.email}>
										<StyledInput type="email" name="email" value={form.formData.email} onChange={form.handleChange} onBlur={form.handleEmailBlur} hasError={!!form.errors.email} placeholder={t.email_address_placeholder} />
									</FormField>

									{/* Phone */}
									<FormField label={t.phone_number} required error={form.errors.phone}>
										<div className="relative">
											<StyledInput type="tel" inputMode="numeric" name="phone" value={form.formData.phone} onChange={form.handleChange} onBlur={form.handlePhoneBlur} readOnly={otp.phoneVerified} hasError={!!form.errors.phone} isSuccess={otp.phoneVerified} className={otp.phoneVerified ? "bg-gray-50 cursor-not-allowed" : ""} placeholder={t.phone_number_placeholder} />
											{otp.phoneVerified && (
												<div className="absolute right-3 top-2.5 text-green-600">
													<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
														<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
													</svg>
												</div>
											)}
											{otp.otpSending && (
												<div className="absolute right-3 top-2.5">
													<UniversalLoader size="sm" variant="spinner" showLogo={false} />
												</div>
											)}
										</div>
										{otp.phoneVerified && <p className="text-green-600 text-sm mt-1">Phone number verified</p>}
									</FormField>
								</div>
							</section>

							{/* ── Family Members ── */}
							<section>
								<div className="hidden md:flex justify-between items-center mb-4">
									<h3 className="text-xl font-semibold text-gray-900">{tr("family_members")}</h3>
									<button type="button" onClick={form.addFamilyMember} disabled={!form.isMainApplicantAdult() || !!form.errors.personalNumber} className={`bg-brand_secondary text-white px-4 py-2 rounded-lg transition-colors text-sm font-medium ${!form.isMainApplicantAdult() || !!form.errors.personalNumber ? "opacity-50 cursor-not-allowed" : "hover:bg-rd-700"}`}>
										{tr("add_children_u15")}
									</button>
								</div>
								<div className="flex flex-col md:hidden mb-4">
									<h3 className="text-xl font-semibold text-gray-900">{tr("family_members")}</h3>
									<button type="button" onClick={form.addFamilyMember} disabled={!form.isMainApplicantAdult() || !!form.errors.personalNumber} className={`bg-brand_secondary text-white px-4 py-2 rounded-lg transition-colors text-sm font-medium ${!form.isMainApplicantAdult() || !!form.errors.personalNumber ? "opacity-50 cursor-not-allowed" : "hover:bg-rd-700"}`}>
										{tr("add_children_u15")}
									</button>
								</div>

								{form.formData.familyMembers.length === 0 ? (
									<p className="text-gray-600 text-sm italic">{tr("no_family_members")}</p>
								) : (
									<div className="space-y-4">
										{form.formData.familyMembers.map((member, index) => (
											<FamilyMemberCard
												key={member.id}
												member={member}
												index={index}
												errors={form.familyMemberErrors}
												personalNumberStatus={form.familyMemberPersonalNumberStatus[member.id] || ""}
												onUpdate={form.updateFamilyMember}
												onPersonalNumberBlur={form.handleFamilyMemberPersonalNumberBlur}
												onRemove={form.removeFamilyMember}
												labels={familyMemberLabels}
											/>
										))}
									</div>
								)}
							</section>

							{/* ── Address ── */}
							<section>
								<h3 className="text-xl font-semibold text-gray-900 mb-4">{t.address_norway}</h3>
								<AddressField
									address={form.formData.address}
									addressError={form.errors.address}
									onAddressChange={(e) => {
										form.setAddress(e.target.value);
										address.clearError();
									}}
									onAddressKeyDown={address.handleKeyDown}
									suggestions={address.suggestions}
									activeSuggestionIndex={address.activeSuggestionIndex}
									onSelectSuggestion={address.applySuggestion}
									city={form.formData.city}
									cityError={form.errors.city}
									cityLabel={t.city}
									cityPlaceholder={t.city_ph}
									postalCode={form.formData.postalCode}
									postalCodeError={form.errors.postalCode}
									bydel={form.formData.bydel}
									kommune={form.formData.kommune}
									fylke={form.formData.fylke}
									onFieldChange={form.handleChange}
									streetAddressLabel={t.street_address}
									streetAddressPlaceholder={t.street_address_ph}
									postalCodeLabel={t.postal_code}
									postalCodePlaceholder={t.postal_code_ph}
								/>
							</section>

							{/* ── Terms ── */}
							<div className="rounded-lg p-2 md:p-6">
								<label className="flex items-start cursor-pointer">
									<input type="checkbox" name="agreeTerms" checked={form.formData.agreeTerms} onChange={form.handleChange} className="w-5 h-5 text-brand_primary rounded mt-1" />
									<span className="ml-2 md:ml-3 text-gray-900">
										{t.agree_terms_prefix}{" "}
										<Link href="/terms-and-conditions" className="text-black underline">
											{t.terms_and_conditions}
										</Link>{" "}
										{t.and}{" "}
										<Link href="/privacy-policy" className="text-black underline">
											{t.privacy_policy}
										</Link>
										{locale === "ne" && "संग सहमत छु।"}
										<span className="text-red-500"> *</span>
									</span>
								</label>
								{form.errors.terms && <p className="text-red-600 text-sm mt-2">{form.errors.terms}</p>}
							</div>

							{/* ── Buttons ── */}
							<div className="flex gap-4">
								<button type="submit" disabled={form.isSubmitting || otp.otpSending} className={`flex-1 bg-brand_secondary text-white py-2 md:py-4 px-6 md:px-8 rounded-lg font-semibold transition-colors shadow-lg hover:shadow-xl${form.isSubmitting || otp.otpSending ? " opacity-50 cursor-not-allowed" : ""}`}>
									{form.isSubmitting ? "Submitting..." : t.submit}
								</button>
								<button
									type="button"
									onClick={() => {
										form.resetForm();
										otp.reset();
									}}
									className="px-6 md:px-8 py-2 md:py-4 border-2 border-light text-gray-900 rounded-lg font-semibold hover:bg-light transition-colors"
								>
									{t.reset}
								</button>
							</div>
						</form>
						)}
					</div>

					{/* ── Sidebar Info Card ── */}
					<div className="px-4 md:px-0 relative z-10 mb-8 md:my-8 md:sticky md:top-8 md:self-start">
						<Card className="bg-brand_primary/10 md:backdrop-blur-sm">
							<CardHeader className="bg-brand_secondary">
								<CardTitle className="text-xl font-bold text-gray-200 flex items-center gap-2">
									<svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
										<path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
									</svg>
									{tr("membership_info_title")}
								</CardTitle>
							</CardHeader>
							<CardContent className="p-6 space-y-4">
								{/* <div className="space-y-3">
									{[
										tr("membership_info_1"),
										tr("membership_info_2"),
										tr("membership_info_3"),
									].map((info, i) => (
										<div key={i} className="flex items-start gap-3">
											<div className="w-2 h-2 rounded-full bg-brand_primary mt-2 flex-shrink-0" />
											<p className="text-gray-700 leading-relaxed text-sm">{info}</p>
										</div>
									))}
								</div> */}
								<div className="space-y-3">
									<div className="flex items-start gap-3">
										<div className="w-2 h-2 rounded-full bg-brand_primary mt-2 flex-shrink-0" />
										<p className="text-gray-700 leading-relaxed text-sm">{tr("membership_info_1")}</p>
									</div>
									<div className="flex items-start gap-3">
										<div className="w-2 h-2 rounded-full bg-brand_primary mt-2 flex-shrink-0" />
										<p className="min-w-0 break-words text-gray-700 leading-relaxed text-sm">
											<a href="https://person.brreg.no/en/minside/tros-og-livssyn" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 underline break-all" aria-label="View existing memberships with other organizations on Brreg website (opens in new tab)">
												Click to View
											</a>{" "}
											<span className="break-all">(https://person.brreg.no/en/minside)</span> your existing memberships with other organizations. To cancel,{" "}
											<a href="/utmeldingsblankett-juli2006.pdf" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 underline" aria-label="Download membership cancellation form (PDF, opens in new tab)">
												fill out this form
											</a>{" "}
											and send it to the respective temple/organization.{" "}
										</p>
									</div>
									<div className="flex items-start gap-3">
										<div className="w-2 h-2 rounded-full bg-brand_primary mt-2 flex-shrink-0" />
										<p className="text-gray-700 leading-relaxed text-sm">Your personal details will only be used by this organization. You can update them anytime through your member portal.</p>
									</div>
								</div>

								<div className="bg-brand_primary/20 p-6 flex flex-col space-y-4">
									<h3 className="text-sm font-bold">{t.need_help}</h3>
									<p className="font-medium text-sm">{t.contact_us_any_questions}</p>
									<a href="mailto:nepalihindusamfunn@gmail.com" className="inline-flex items-center w-fit px-4 py-1.5 bg-brand_primary rounded-lg font-medium text-sm hover:translate-y-[-2px] transition-colors">
										<svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
										</svg>
										{t.email_us}
									</a>
								</div>
							</CardContent>
						</Card>
					</div>
				</div>
			</div>
		</>
	);
}
