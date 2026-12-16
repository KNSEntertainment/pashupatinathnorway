"use client";
import { useEffect, useRef, useState } from "react";
import { FamilyMember } from "@/components/membership/types/membership";
import { ADULT_MINIMUM_AGE, isChildAge } from "@/lib/membership";
import {
	calculateAgeFromPersonalNumber,
	normalizeNorwegianPhoneInput,
	validateEmail,
	validateFamilyMemberPersonalNumber,
	validateNorwegianPersonalNumber,
	validatePartialPersonalNumber,
	validatePhoneNumber,
} from "@/components/membership/lib/validation";
import type { PersonalNumberStatus } from "./useMembershipForm";

export interface VerifiedParentSummary {
	firstName: string;
	middleName: string;
	lastName: string;
	email: string;
	phone: string;
	address: string;
	city: string;
	postalCode: string;
}

export interface ExistingChildSummary {
	membershipId: string;
	firstName: string;
	middleName: string;
	lastName: string;
	membershipType: string;
	membershipStatus: string;
}

export interface ParentLookupErrors {
	personalNumber?: string;
	phone?: string;
	general?: string;
	terms?: string;
}

function createChildEntry(defaults?: { email?: string; phone?: string }): FamilyMember {
	return {
		id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
		firstName: "",
		middleName: "",
		lastName: "",
		personalNumber: "",
		email: defaults?.email || "",
		phone: defaults?.phone || "",
	};
}

export function useParentAddChild() {
	const [parentPersonalNumber, setParentPersonalNumber] = useState("");
	const [parentPhone, setParentPhone] = useState("");
	const [errors, setErrors] = useState<ParentLookupErrors>({});

	// OTP modal state for parent verification
	const [showOTPModal, setShowOTPModal] = useState(false);
	const [otpCode, setOtpCode] = useState("");
	const [otpSent, setOtpSent] = useState(false);
	const [otpSending, setOtpSending] = useState(false);
	const [otpError, setOtpError] = useState("");
	const [countdown, setCountdown] = useState(0);
	const [verifying, setVerifying] = useState(false);

	// Verified parent state
	const [parentVerificationToken, setParentVerificationToken] = useState("");
	const [parentSummary, setParentSummary] = useState<VerifiedParentSummary | null>(null);
	const [existingChildren, setExistingChildren] = useState<ExistingChildSummary[]>([]);

	// Children list + validation state
	const [children, setChildren] = useState<FamilyMember[]>([]);
	const [childErrors, setChildErrors] = useState<Record<string, string>>({});
	const [childPNStatus, setChildPNStatus] = useState<Record<string, PersonalNumberStatus>>({});
	const latestChildPNRef = useRef<Record<string, string>>({});
	const [agreeTerms, setAgreeTerms] = useState(false);

	// Submission & result modal state
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [submitError, setSubmitError] = useState("");
	const [showSuccessModal, setShowSuccessModal] = useState(false);
	const [successMessage, setSuccessMessage] = useState("");

	useEffect(() => {
		if (countdown <= 0) return;
		const interval = setInterval(() => setCountdown((prev) => prev - 1), 1000);
		return () => clearInterval(interval);
	}, [countdown]);

	useEffect(() => {
		if (otpSent) setCountdown(120);
	}, [otpSent]);

	const handleParentPersonalNumberChange = (raw: string) => {
		const cleaned = raw.replace(/\D/g, "").slice(0, 11);
		const partialError = validatePartialPersonalNumber(cleaned);
		if (partialError) {
			setErrors((prev) => ({ ...prev, personalNumber: partialError, general: undefined }));
			if (!partialError.includes("only digits") && cleaned.length > parentPersonalNumber.length) {
				return;
			}
		} else {
			setErrors((prev) => ({ ...prev, personalNumber: undefined, general: undefined }));
		}
		setParentPersonalNumber(cleaned);
	};

	const handleParentPhoneChange = (raw: string) => {
		const cleaned = normalizeNorwegianPhoneInput(raw);
		setParentPhone(cleaned);
		setErrors((prev) => ({ ...prev, phone: undefined, general: undefined }));
	};

	const prefillParentPersonalNumber = (pn: string) => {
		const cleaned = pn.replace(/\D/g, "").slice(0, 11);
		setParentPersonalNumber(cleaned);
		setErrors((prev) => ({ ...prev, personalNumber: undefined, general: undefined }));
	};

	const validateParentLookup = (): boolean => {
		const nextErrors: ParentLookupErrors = {};
		if (!parentPersonalNumber) {
			nextErrors.personalNumber = "Parent personal number is required.";
		} else if (!validateNorwegianPersonalNumber(parentPersonalNumber)) {
			nextErrors.personalNumber = "Invalid Norwegian personal number. Please check date, month, and year.";
		} else {
			const age = calculateAgeFromPersonalNumber(parentPersonalNumber);
			if (age === null) {
				nextErrors.personalNumber = "Unable to determine age from personal number. Please check the digits.";
			} else if (isChildAge(age)) {
				nextErrors.personalNumber = `Parent or guardian must be at least ${ADULT_MINIMUM_AGE} years old.`;
			}
		}

		if (!parentPhone) {
			nextErrors.phone = "Parent mobile number is required.";
		} else if (!validatePhoneNumber(parentPhone)) {
			nextErrors.phone = "Phone number must be exactly 8 digits.";
		}

		setErrors(nextErrors);
		return !nextErrors.personalNumber && !nextErrors.phone;
	};

	const sendParentOTP = async () => {
		setOtpSending(true);
		setOtpError("");
		try {
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), 15000);

			const res = await fetch("/api/membership/parent-child/request-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					personalNumber: parentPersonalNumber,
					phone: parentPhone,
				}),
				signal: controller.signal,
			});
			clearTimeout(timeoutId);

			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || "Failed to send verification code.");
			}

			setOtpSent(true);
			setOtpError("");
		} catch (error) {
			setOtpSent(false);
			if (error instanceof Error && error.name === "AbortError") {
				setOtpError("Request timed out. Please try again.");
			} else {
				setOtpError(error instanceof Error ? error.message : "Failed to send verification code.");
			}
		} finally {
			setOtpSending(false);
		}
	};

	const startParentVerification = async () => {
		if (!validateParentLookup()) return;
		setShowOTPModal(true);
		setOtpCode("");
		setOtpSent(false);
		setOtpError("");
		await sendParentOTP();
	};

	const verifyParentOTPCode = async (codeToVerify?: string) => {
		const code = (typeof codeToVerify === "string" ? codeToVerify : otpCode).trim();
		if (verifying) return;
		if (!/^\d{4}$/.test(code)) {
			setOtpError("Please enter the 4-digit verification code");
			return;
		}

		setVerifying(true);
		setOtpError("");
		try {
			const res = await fetch("/api/membership/parent-child/verify-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					personalNumber: parentPersonalNumber,
					phone: parentPhone,
					code,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || "Invalid verification code. Please try again.");
			}

			const summary: VerifiedParentSummary = data.parentSummary;
			const existingList: ExistingChildSummary[] = Array.isArray(data.existingChildren) ? data.existingChildren : [];
			setParentVerificationToken(data.parentVerificationToken);
			setParentSummary(summary);
			setExistingChildren(existingList);
			setShowOTPModal(false);
			setOtpCode("");
			setOtpError("");
			setSubmitError("");
			setChildren([createChildEntry({ email: summary.email, phone: summary.phone })]);
			setChildErrors({});
			setChildPNStatus({});
			latestChildPNRef.current = {};
		} catch (error) {
			setOtpError(error instanceof Error ? error.message : "Failed to verify code");
		} finally {
			setVerifying(false);
		}
	};

	const resendParentOTP = async () => {
		setOtpSent(false);
		setOtpCode("");
		setOtpError("");
		setCountdown(0);
		await sendParentOTP();
	};

	const closeOTPModal = () => {
		setShowOTPModal(false);
		setOtpCode("");
		setOtpError("");
	};

	const clearParentVerification = () => {
		setParentVerificationToken("");
		setParentSummary(null);
		setExistingChildren([]);
		setChildren([]);
		setChildErrors({});
		setChildPNStatus({});
		latestChildPNRef.current = {};
		setAgreeTerms(false);
		setSubmitError("");
		setErrors({});
	};

	const addChild = () => {
		setChildren((prev) => [
			...prev,
			createChildEntry({
				email: parentSummary?.email || "",
				phone: parentSummary?.phone || "",
			}),
		]);
		setSubmitError("");
	};

	const removeChild = (id: string) => {
		delete latestChildPNRef.current[id];
		setChildren((prev) => prev.filter((c) => c.id !== id));
		setChildErrors((prev) => {
			const next = { ...prev };
			delete next[`${id}-firstName`];
			delete next[`${id}-lastName`];
			delete next[`${id}-personalNumber`];
			delete next[`${id}-required`];
			delete next[`${id}-email`];
			delete next[`${id}-phone`];
			return next;
		});
		setChildPNStatus((prev) => {
			const next = { ...prev };
			delete next[id];
			return next;
		});
	};

	const getLocalDuplicateError = (
		id: string,
		pn: string,
		list: FamilyMember[] = children,
	): string => {
		if (!pn) return "";
		if (parentPersonalNumber && pn === parentPersonalNumber) {
			return "Child personal number cannot be the same as the parent's personal number.";
		}
		if (list.find((m) => m.id !== id && m.personalNumber === pn)) {
			return "This personal number is already entered for another child.";
		}
		return "";
	};

	const checkChildPNAvailability = async (id: string, pn: string): Promise<boolean> => {
		try {
			setChildPNStatus((prev) => ({ ...prev, [id]: "checking" }));
			const res = await fetch(`/api/membership?personalNumber=${encodeURIComponent(pn)}`);
			if (latestChildPNRef.current[id] !== pn) return false;
			if (res.ok) {
				const data = await res.json();
				if (latestChildPNRef.current[id] !== pn) return false;
				if (data.membership) {
					setChildPNStatus((prev) => ({ ...prev, [id]: "exists" }));
					setChildErrors((prev) => ({
						...prev,
						[`${id}-personalNumber`]: "Membership with this personal number already exists.",
					}));
					return false;
				}
				setChildPNStatus((prev) => ({ ...prev, [id]: "available" }));
				return true;
			}
			setChildPNStatus((prev) => ({ ...prev, [id]: "" }));
			return true;
		} catch {
			if (latestChildPNRef.current[id] === pn) {
				setChildPNStatus((prev) => ({ ...prev, [id]: "" }));
			}
			return true;
		}
	};

	const handleChildPersonalNumberBlur = async (id: string) => {
		const member = children.find((m) => m.id === id);
		if (!member) return;
		const pn = member.personalNumber;
		if (!pn) {
			setChildErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: "Personal number is required." }));
			return;
		}
		const ageOrFormatError = validateFamilyMemberPersonalNumber(pn);
		if (ageOrFormatError) {
			setChildErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: ageOrFormatError }));
			return;
		}
		const dupError = getLocalDuplicateError(id, pn);
		if (dupError) {
			setChildErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: dupError }));
			return;
		}
		latestChildPNRef.current[id] = pn;
		await checkChildPNAvailability(id, pn);
	};

	const updateChild = (id: string, field: keyof FamilyMember, value: string) => {
		setSubmitError("");
		setChildErrors((prev) => {
			const next = { ...prev };
			delete next[`${id}-required`];
			if (field === "firstName") delete next[`${id}-firstName`];
			if (field === "lastName") delete next[`${id}-lastName`];
			if (field === "email") delete next[`${id}-email`];
			if (field === "phone") delete next[`${id}-phone`];
			return next;
		});

		if (field === "personalNumber") {
			const current = children.find((c) => c.id === id)?.personalNumber || "";
			value = value.replace(/\D/g, "").slice(0, 11);
			latestChildPNRef.current[id] = value;
			setChildPNStatus((prev) => ({ ...prev, [id]: "" }));

			const partialError = validatePartialPersonalNumber(value);
			if (partialError) {
				setChildErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: partialError }));
				if (!partialError.includes("only digits") && value.length > current.length) return;
			} else {
				setChildErrors((prev) => {
					const next = { ...prev };
					delete next[`${id}-personalNumber`];
					return next;
				});
				if (value.length === 11 && validateNorwegianPersonalNumber(value)) {
					const err = validateFamilyMemberPersonalNumber(value);
					const dupError = err ? "" : getLocalDuplicateError(id, value);
					const combined = err || dupError;
					if (combined) {
						setChildErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: combined }));
					} else {
						void checkChildPNAvailability(id, value);
					}
				}
			}
		}

		if (field === "phone") value = normalizeNorwegianPhoneInput(value);
		if (field === "email") value = value.trim();

		setChildren((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
	};

	const validateChildrenForm = (): boolean => {
		const nextChildErrors: Record<string, string> = {};
		let hasError = false;

		if (children.length === 0) {
			setSubmitError("Please add at least one child under 15 years old.");
			hasError = true;
		}

		for (const member of children) {
			if (!member.firstName.trim()) {
				nextChildErrors[`${member.id}-firstName`] = "First name is required.";
				hasError = true;
			}
			if (!member.lastName.trim()) {
				nextChildErrors[`${member.id}-lastName`] = "Last name is required.";
				hasError = true;
			}
			if (!member.personalNumber) {
				nextChildErrors[`${member.id}-personalNumber`] = "Personal number is required.";
				hasError = true;
			} else {
				const err = validateFamilyMemberPersonalNumber(member.personalNumber);
				const dupError = err ? "" : getLocalDuplicateError(member.id, member.personalNumber);
				const existingError =
					childPNStatus[member.id] === "exists"
						? "Membership with this personal number already exists."
						: "";
				const finalError = err || dupError || existingError;
				if (finalError) {
					nextChildErrors[`${member.id}-personalNumber`] = finalError;
					hasError = true;
				}
			}

			const trimmedEmail = member.email.trim();
			if (!trimmedEmail) {
				nextChildErrors[`${member.id}-email`] = "Email address is required.";
				hasError = true;
			} else if (!validateEmail(trimmedEmail)) {
				nextChildErrors[`${member.id}-email`] = "Email address is not valid.";
				hasError = true;
			}

			if (member.phone && !validatePhoneNumber(member.phone)) {
				nextChildErrors[`${member.id}-phone`] = "Phone number must be exactly 8 digits.";
				hasError = true;
			}
		}

		setChildErrors(nextChildErrors);

		if (!agreeTerms) {
			setErrors((prev) => ({ ...prev, terms: "You must agree to the terms and conditions." }));
			hasError = true;
		} else {
			setErrors((prev) => ({ ...prev, terms: undefined }));
		}

		return !hasError;
	};

	const submitChildren = async (): Promise<boolean> => {
		setSubmitError("");
		if (!parentVerificationToken || !parentSummary) {
			setSubmitError("Please verify your parent membership via SMS first.");
			return false;
		}
		if (!validateChildrenForm()) {
			return false;
		}

		// Verify all child personal numbers are still available
		let allAvailable = true;
		for (const member of children) {
			if (childPNStatus[member.id] === "exists") {
				setChildErrors((prev) => ({
					...prev,
					[`${member.id}-personalNumber`]: "Membership with this personal number already exists.",
				}));
				allAvailable = false;
			} else if (childPNStatus[member.id] !== "available") {
				latestChildPNRef.current[member.id] = member.personalNumber;
				const ok = await checkChildPNAvailability(member.id, member.personalNumber);
				if (!ok) allAvailable = false;
			}
		}
		if (!allAvailable) return false;

		setIsSubmitting(true);
		try {
			const res = await fetch("/api/membership/parent-child", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					parentVerificationToken,
					agreeTerms,
					familyMembers: children.map((child) => ({
						firstName: child.firstName.trim(),
						middleName: child.middleName.trim(),
						lastName: child.lastName.trim(),
						personalNumber: child.personalNumber,
						email: child.email.trim(),
						phone: child.phone,
					})),
				}),
			});

			const data = await res.json();
			if (!res.ok) {
				if (res.status === 401) {
					setParentVerificationToken("");
					setParentSummary(null);
					setExistingChildren([]);
				}
				if (res.status === 409 && data.conflictScope === "family" && typeof data.familyIndex === "number") {
					const conflicted = children[data.familyIndex];
					if (conflicted) {
						setChildPNStatus((prev) => ({ ...prev, [conflicted.id]: "exists" }));
						setChildErrors((prev) => ({
							...prev,
							[`${conflicted.id}-personalNumber`]: data.error || "Membership with this personal number already exists.",
						}));
					}
				}
				throw new Error(data.error || "Failed to register child membership.");
			}

			const count = data.totalMembers || children.length;
			setSuccessMessage(
				count > 1
					? `Successfully registered ${count} child memberships under ${parentSummary.firstName} ${parentSummary.lastName}!`
					: `Successfully registered child membership under ${parentSummary.firstName} ${parentSummary.lastName}!`,
			);
			setShowSuccessModal(true);
			return true;
		} catch (error) {
			setSubmitError(error instanceof Error ? error.message : "Failed to register child membership.");
			return false;
		} finally {
			setIsSubmitting(false);
		}
	};

	const resetAll = () => {
		setParentPersonalNumber("");
		setParentPhone("");
		setErrors({});
		setShowOTPModal(false);
		setOtpCode("");
		setOtpSent(false);
		setOtpError("");
		setCountdown(0);
		clearParentVerification();
		setShowSuccessModal(false);
		setSuccessMessage("");
	};

	return {
		parentPersonalNumber,
		parentPhone,
		errors,
		showOTPModal,
		otpCode,
		otpSent,
		otpSending,
		otpError,
		countdown,
		verifying,
		parentVerificationToken,
		parentSummary,
		existingChildren,
		children,
		childErrors,
		childPNStatus,
		agreeTerms,
		isSubmitting,
		submitError,
		showSuccessModal,
		successMessage,
		setOtpCode,
		setAgreeTerms: (checked: boolean) => {
			setAgreeTerms(checked);
			if (checked) {
				setErrors((prev) => ({ ...prev, terms: undefined }));
			}
		},
		setShowSuccessModal,
		handleParentPersonalNumberChange,
		handleParentPhoneChange,
		prefillParentPersonalNumber,
		startParentVerification,
		verifyParentOTPCode,
		resendParentOTP,
		closeOTPModal,
		clearParentVerification,
		addChild,
		removeChild,
		updateChild,
		handleChildPersonalNumberBlur,
		submitChildren,
		resetAll,
	};
}
