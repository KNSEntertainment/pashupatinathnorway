// hooks/useMembershipForm.ts
"use client";
import { useRef, useState } from "react";
import { FormData, FormErrors, FamilyMember } from "@/components/membership/types/membership";
import { INITIAL_FORM_DATA } from "@/components/membership/types/membership";
import { ADULT_MINIMUM_AGE, isAdultAge, isChildAge } from "@/lib/membership";
import { validateNorwegianPersonalNumber, validatePartialPersonalNumber, validateFamilyMemberPersonalNumber, calculateAgeFromPersonalNumber, validatePhoneNumber, validateEmail } from "@/components/membership/lib/validation";
import { getPostalCodeInfo } from "@/lib/postalCodeLookup";

export type PersonalNumberStatus = "" | "checking" | "available" | "exists";

function normalizeNorwegianPhoneInput(raw: string): string {
	let digits = raw.replace(/\D/g, "");
	if (digits.startsWith("0047") && digits.length >= 12) {
		digits = digits.slice(4);
	} else if (digits.startsWith("47") && digits.length >= 10) {
		digits = digits.slice(2);
	}
	return digits.slice(0, 8);
}

export function useMembershipForm() {
	const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);
	const [errors, setErrors] = useState<FormErrors>({});
	const [familyMemberErrors, setFamilyMemberErrors] = useState<Record<string, string>>({});
	const [personalNumberStatus, setPersonalNumberStatus] = useState<PersonalNumberStatus>("");
	const [familyMemberPersonalNumberStatus, setFamilyMemberPersonalNumberStatus] = useState<Record<string, PersonalNumberStatus>>({});
	const latestMainPNRef = useRef<string>("");
	const latestChildPNRef = useRef<Record<string, string>>({});
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [showSuccessModal, setShowSuccessModal] = useState(false);
	const [successMessage, setSuccessMessage] = useState("");

	// --- Field error helpers ---
	const clearError = (field: keyof FormErrors) =>
		setErrors((prev) => {
			const e = { ...prev };
			delete e[field];
			return e;
		});

	const setError = (field: keyof FormErrors, message: string) => setErrors((prev) => ({ ...prev, [field]: message }));

	// --- handleChange ---
	const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
		const target = e.target as HTMLInputElement;
		const { name } = target;
		let value = target.type === "checkbox" ? String(target.checked) : target.value;

		// Clear associated error
		const fieldMap: Record<string, keyof FormErrors> = {
			email: "email",
			firstName: "firstName",
			lastName: "lastName",
			address: "address",
			city: "city",
			postalCode: "postalCode",
			phone: "phone",
			agreeTerms: "terms",
		};
		if (fieldMap[name]) clearError(fieldMap[name]);
		if (name === "personalNumber") {
			clearError("personalNumber");
			setPersonalNumberStatus("");
		}

		// Personal number: digits only, max 11
		if (name === "personalNumber") {
			value = value.replace(/\D/g, "").slice(0, 11);
			latestMainPNRef.current = value;
			const partialError = validatePartialPersonalNumber(value);
			if (partialError) {
				setError("personalNumber", partialError);
				if (!partialError.includes("only digits") && value.length > formData.personalNumber.length) {
					return; // Block the invalid addition
				}
			} else {
				clearError("personalNumber");
			}
		}

		// Phone: Norwegian 8 digits (handles pasted +47 / 0047 prefixes)
		if (name === "phone") value = normalizeNorwegianPhoneInput(value);

		// Email: strip surrounding whitespace (e.g. mobile keyboard trailing space)
		if (name === "email") value = value.trim();

		// Postal code: digits only, max 4
		if (name === "postalCode") {
			const currentValue = formData.postalCode;
			value = value.replace(/\D/g, "").slice(0, 4);

			// Check if user deleted digits (going from 4 digits to fewer)
			if (currentValue.length === 4 && value.length < 4) {
				// Clear auto-populated fields when user deletes from a 4-digit postal code
				setFormData((prev) => ({
					...prev,
					[name]: value,
					city: "",
					bydel: "",
					kommune: "",
					fylke: "",
				}));
				return; // Exit early since we already updated the form data
			}

			// Auto-populate city, bydel, kommune, and fylke when postal code is 4 digits
			if (value.length === 4) {
				const postalInfo = getPostalCodeInfo(value);
				if (postalInfo.poststed) {
					clearError("city");
					setFormData((prev) => ({
						...prev,
						[name]: value,
						city: postalInfo.poststed,
						bydel: postalInfo.bydel,
						kommune: postalInfo.kommune,
						fylke: postalInfo.fylke,
					}));
					return; // Exit early since we already updated the form data
				} else {
					// Clear location subfields if postal code is not found, but preserve any manually entered city
					setFormData((prev) => ({
						...prev,
						[name]: value,
						bydel: "",
						kommune: "",
						fylke: "",
					}));
					return; // Exit early since we already updated the form data
				}
			}
		}

		if (target.type === "checkbox") {
			setFormData((prev) => ({ ...prev, [name]: target.checked }));
		} else {
			setFormData((prev) => ({ ...prev, [name]: value }));
		}
	};

	// --- Email blur check ---
	const handleEmailBlur = async () => {
		const trimmedEmail = formData.email.trim();
		if (!trimmedEmail) return;
		if (!validateEmail(trimmedEmail)) {
			setError("email", "Please enter a valid email address.");
			return;
		}
		try {
			const res = await fetch(`/api/membership?email=${encodeURIComponent(trimmedEmail)}`);
			if (res.ok) {
				const data = await res.json();
				if (Array.isArray(data) && data.length > 0) {
					setError("email", "This email is already registered.");
				}
			}
		} catch {
			// silent
		}
	};

	// --- Personal number blur check ---
	const checkMainPersonalNumberAvailability = async (pn: string): Promise<boolean> => {
		try {
			setPersonalNumberStatus("checking");
			const res = await fetch(`/api/membership?personalNumber=${encodeURIComponent(pn)}`);
			if (latestMainPNRef.current !== pn) return false;
			if (res.ok) {
				const data = await res.json();
				if (latestMainPNRef.current !== pn) return false;
				if (data.membership) {
					setPersonalNumberStatus("exists");
					setError("personalNumber", "Membership with this personal number already exists.");
					return false;
				}
				setPersonalNumberStatus("available");
				return true;
			}
			setPersonalNumberStatus("");
			return true;
		} catch {
			if (latestMainPNRef.current === pn) {
				setPersonalNumberStatus("");
			}
			return true;
		}
	};

	const handlePersonalNumberBlur = async () => {
		if (!formData.personalNumber) {
			setError("personalNumber", "Personal number is required.");
			return;
		}
		if (!validateNorwegianPersonalNumber(formData.personalNumber)) {
			setError("personalNumber", "Invalid Norwegian personal number. Please check date, month, and year.");
			return;
		}
		const age = calculateAgeFromPersonalNumber(formData.personalNumber);
		if (age === null) {
			setError("personalNumber", "Unable to determine age from personal number. Please check the digits.");
			return;
		}
		if (isChildAge(age)) {
			setError("personalNumber", `You must be at least ${ADULT_MINIMUM_AGE} years old to fill this form. Children under ${ADULT_MINIMUM_AGE} can be added as family members below.`);
			return;
		}

		latestMainPNRef.current = formData.personalNumber;
		await checkMainPersonalNumberAvailability(formData.personalNumber);
	};

	// --- Phone blur ---
	const handlePhoneBlur = () => {
		if (!formData.phone) {
			setError("phone", "Phone number is required.");
		} else if (!validatePhoneNumber(formData.phone)) {
			setError("phone", "Phone number must be exactly 8 digits.");
		}
	};

	// --- Address helpers ---
	const setAddress = (address: string) => {
		clearError("address");
		setFormData((prev) => ({ ...prev, address }));
	};

	const applyAddressSuggestion = (item: { id: string; label: string; addressLine: string; city: string; postalCode: string; kommune: string; fylke: string }) => {
		setFormData((prev) => ({
			...prev,
			address: item.addressLine,
			city: item.city || prev.city,
			postalCode: item.postalCode || prev.postalCode,
			kommune: item.kommune || "",
			fylke: item.fylke || "",
		}));
		clearError("address");
	};

	const applyLocationResult = (data: { address: string; city: string; postalCode: string }) => {
		setFormData((prev) => ({
			...prev,
			address: data.address || prev.address,
			city: data.city || prev.city,
			postalCode: data.postalCode || prev.postalCode,
		}));
	};

	// --- Family members ---
	const addFamilyMember = () => {
		const newMember: FamilyMember = {
			id: Date.now().toString(),
			firstName: "",
			middleName: "",
			lastName: "",
			personalNumber: "",
			email: formData.email || "",
			phone: formData.phone || "",
		};
		setFormData((prev) => ({ ...prev, familyMembers: [...prev.familyMembers, newMember] }));
	};

	const removeFamilyMember = (id: string) => {
		delete latestChildPNRef.current[id];
		setFormData((prev) => ({
			...prev,
			familyMembers: prev.familyMembers.filter((m) => m.id !== id),
		}));
		setFamilyMemberErrors((prev) => {
			const e = { ...prev };
			delete e[`${id}-firstName`];
			delete e[`${id}-lastName`];
			delete e[`${id}-personalNumber`];
			delete e[`${id}-required`];
			delete e[`${id}-email`];
			delete e[`${id}-phone`];
			return e;
		});
		setFamilyMemberPersonalNumberStatus((prev) => {
			const next = { ...prev };
			delete next[id];
			return next;
		});
	};

	const getLocalFamilyMemberDuplicateError = (
		id: string,
		pn: string,
		mainPN: string = formData.personalNumber,
		members: FamilyMember[] = formData.familyMembers,
	): string => {
		if (!pn) return "";
		if (mainPN && pn === mainPN) {
			return "Child personal number cannot be the same as the main applicant's personal number.";
		}
		const duplicateSibling = members.find((m) => m.id !== id && m.personalNumber === pn);
		if (duplicateSibling) {
			return "This personal number is already entered for another family member.";
		}
		return "";
	};

	const checkFamilyMemberPersonalNumberAvailability = async (id: string, pn: string): Promise<boolean> => {
		try {
			setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "checking" }));
			const res = await fetch(`/api/membership?personalNumber=${encodeURIComponent(pn)}`);
			if (latestChildPNRef.current[id] !== pn) return false;
			if (res.ok) {
				const data = await res.json();
				if (latestChildPNRef.current[id] !== pn) return false;
				if (data.membership) {
					setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "exists" }));
					setFamilyMemberErrors((prev) => ({
						...prev,
						[`${id}-personalNumber`]: "Membership with this personal number already exists.",
					}));
					return false;
				}
				setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "available" }));
				return true;
			}
			setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "" }));
			return true;
		} catch {
			if (latestChildPNRef.current[id] === pn) {
				setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "" }));
			}
			return true;
		}
	};

	const handleFamilyMemberPersonalNumberBlur = async (id: string) => {
		const member = formData.familyMembers.find((m) => m.id === id);
		if (!member) return;

		const pn = member.personalNumber;
		if (!pn) {
			setFamilyMemberErrors((prev) => ({
				...prev,
				[`${id}-personalNumber`]: "Personal number is required.",
			}));
			return;
		}

		const formatOrAgeError = validateFamilyMemberPersonalNumber(pn);
		if (formatOrAgeError) {
			setFamilyMemberErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: formatOrAgeError }));
			return;
		}

		const localDupError = getLocalFamilyMemberDuplicateError(id, pn);
		if (localDupError) {
			setFamilyMemberErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: localDupError }));
			return;
		}

		latestChildPNRef.current[id] = pn;
		await checkFamilyMemberPersonalNumberAvailability(id, pn);
	};

	const updateFamilyMember = (id: string, field: keyof FamilyMember, value: string) => {
		setFamilyMemberErrors((prev) => {
			const e = { ...prev };
			delete e[`${id}-required`];
			if (field === "firstName") delete e[`${id}-firstName`];
			if (field === "lastName") delete e[`${id}-lastName`];
			if (field === "email") delete e[`${id}-email`];
			if (field === "phone") delete e[`${id}-phone`];
			return e;
		});

		if (field === "personalNumber") {
			const currentMember = formData.familyMembers.find((m) => m.id === id);
			const currentValue = currentMember?.personalNumber || "";
			value = value.replace(/\D/g, "").slice(0, 11);
			latestChildPNRef.current[id] = value;

			setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [id]: "" }));

			const partialError = validatePartialPersonalNumber(value);
			if (partialError) {
				setFamilyMemberErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: partialError }));
				if (!partialError.includes("only digits") && value.length > currentValue.length) return;
			} else {
				setFamilyMemberErrors((prev) => {
					const e = { ...prev };
					delete e[`${id}-personalNumber`];
					return e;
				});
				if (value.length === 11 && validateNorwegianPersonalNumber(value)) {
					const err = validateFamilyMemberPersonalNumber(value);
					const localDupError = err ? "" : getLocalFamilyMemberDuplicateError(id, value);
					const combinedError = err || localDupError;
					if (combinedError) {
						setFamilyMemberErrors((prev) => ({ ...prev, [`${id}-personalNumber`]: combinedError }));
					} else {
						void checkFamilyMemberPersonalNumberAvailability(id, value);
					}
				}
			}
		}

		if (field === "phone") value = normalizeNorwegianPhoneInput(value);
		if (field === "email") value = value.trim();

		setFormData((prev) => ({
			...prev,
			familyMembers: prev.familyMembers.map((m) => (m.id === id ? { ...m, [field]: value } : m)),
		}));
	};

	// --- Derived state ---
	const isMainApplicantAdult = (): boolean => {
		if (!formData.personalNumber || !validateNorwegianPersonalNumber(formData.personalNumber)) return false;
		const age = calculateAgeFromPersonalNumber(formData.personalNumber);
		return isAdultAge(age);
	};

	// --- Form validity ---
	const isFormValid = (): boolean => {
		const firstName = formData.firstName.trim();
		const lastName = formData.lastName.trim();
		const email = formData.email.trim();
		const address = formData.address.trim();
		const city = formData.city.trim();
		const { phone, personalNumber, postalCode, agreeTerms } = formData;

		if (!firstName || !lastName || !email || !phone || !personalNumber || !address || !city || !postalCode || !agreeTerms) return false;
		if (Object.values(errors).some(Boolean)) return false;
		if (personalNumberStatus === "exists") return false;
		if (!isMainApplicantAdult()) return false;
		if (!validatePhoneNumber(phone)) return false;
		if (!validateNorwegianPersonalNumber(personalNumber)) return false;
		if (!validateEmail(email)) return false;

		for (const member of formData.familyMembers) {
			if (!member.firstName.trim() || !member.lastName.trim() || !member.personalNumber || !member.email.trim()) return false;
			if (
				familyMemberErrors[`${member.id}-firstName`] ||
				familyMemberErrors[`${member.id}-lastName`] ||
				familyMemberErrors[`${member.id}-personalNumber`] ||
				familyMemberErrors[`${member.id}-required`] ||
				familyMemberErrors[`${member.id}-email`] ||
				familyMemberErrors[`${member.id}-phone`]
			) {
				return false;
			}
			if (!validateNorwegianPersonalNumber(member.personalNumber)) return false;
			if (familyMemberPersonalNumberStatus[member.id] === "exists") return false;
			if (getLocalFamilyMemberDuplicateError(member.id, member.personalNumber)) return false;
			const age = calculateAgeFromPersonalNumber(member.personalNumber);
			if (!isChildAge(age)) return false;
			if (!validateEmail(member.email.trim())) return false;
			if (member.phone && !validatePhoneNumber(member.phone)) return false;
		}

		return true;
	};

	const validateFamilyMembers = (): boolean => {
		const newFamilyErrors: Record<string, string> = {};
		let hasFamilyError = false;

		for (const member of formData.familyMembers) {
			if (!member.firstName.trim()) {
				newFamilyErrors[`${member.id}-firstName`] = "First name is required.";
				hasFamilyError = true;
			}
			if (!member.lastName.trim()) {
				newFamilyErrors[`${member.id}-lastName`] = "Last name is required.";
				hasFamilyError = true;
			}
			if (!member.personalNumber) {
				newFamilyErrors[`${member.id}-personalNumber`] = "Personal number is required.";
				hasFamilyError = true;
			} else {
				const err = validateFamilyMemberPersonalNumber(member.personalNumber);
				const localDupError = err ? "" : getLocalFamilyMemberDuplicateError(member.id, member.personalNumber);
				const existingError =
					familyMemberPersonalNumberStatus[member.id] === "exists"
						? "Membership with this personal number already exists."
						: "";
				const finalPnError = err || localDupError || existingError;
				if (finalPnError) {
					newFamilyErrors[`${member.id}-personalNumber`] = finalPnError;
					hasFamilyError = true;
				}
			}
			const trimmedMemberEmail = member.email.trim();
			if (!trimmedMemberEmail) {
				newFamilyErrors[`${member.id}-email`] = "Email address is required.";
				hasFamilyError = true;
			} else if (!validateEmail(trimmedMemberEmail)) {
				newFamilyErrors[`${member.id}-email`] = "Email address is not valid.";
				hasFamilyError = true;
			}
			if (member.phone && !validatePhoneNumber(member.phone)) {
				newFamilyErrors[`${member.id}-phone`] = "Phone number must be exactly 8 digits.";
				hasFamilyError = true;
			}
		}

		setFamilyMemberErrors(newFamilyErrors);
		return !hasFamilyError;
	};

	// --- Validate all on submit ---
	const validateAll = (): boolean => {
		const newErrors: FormErrors = {};
		let hasError = false;

		if (!formData.firstName.trim()) {
			newErrors.firstName = "First name is required.";
			hasError = true;
		}
		if (!formData.lastName.trim()) {
			newErrors.lastName = "Last name is required.";
			hasError = true;
		}
		const trimmedEmail = formData.email.trim();
		if (!trimmedEmail) {
			newErrors.email = "Email address is required.";
			hasError = true;
		} else if (!validateEmail(trimmedEmail)) {
			newErrors.email = "Please enter a valid email address.";
			hasError = true;
		} else if (errors.email === "This email is already registered.") {
			newErrors.email = errors.email;
			hasError = true;
		}
		if (!formData.address.trim()) {
			newErrors.address = "Address is required.";
			hasError = true;
		}
		if (!formData.city.trim()) {
			newErrors.city = "City is required.";
			hasError = true;
		}
		if (!formData.postalCode) {
			newErrors.postalCode = "Postal code is required.";
			hasError = true;
		} else if (!/^\d{4}$/.test(formData.postalCode)) {
			newErrors.postalCode = "Postal code must be 4 digits.";
			hasError = true;
		}
		if (!formData.phone) {
			newErrors.phone = "Phone number is required.";
			hasError = true;
		} else if (!validatePhoneNumber(formData.phone)) {
			newErrors.phone = "Phone number must be exactly 8 digits.";
			hasError = true;
		}
		if (!formData.personalNumber) {
			newErrors.personalNumber = "Personal number is required.";
			hasError = true;
		} else if (!validateNorwegianPersonalNumber(formData.personalNumber)) {
			newErrors.personalNumber = "Invalid Norwegian personal number.";
			hasError = true;
		} else {
			const age = calculateAgeFromPersonalNumber(formData.personalNumber);
			if (age === null) {
				newErrors.personalNumber = "Unable to determine age from personal number. Please check the digits.";
				hasError = true;
			} else if (isChildAge(age)) {
				newErrors.personalNumber = `You must be at least ${ADULT_MINIMUM_AGE} years old to fill this form.`;
				hasError = true;
			} else if (personalNumberStatus === "exists") {
				newErrors.personalNumber = "Membership with this personal number already exists.";
				hasError = true;
			}
		}
		if (!formData.agreeTerms) {
			newErrors.terms = "You must agree to the terms and conditions.";
			hasError = true;
		}

		setErrors(newErrors);
		const familyValid = validateFamilyMembers();
		return !hasError && familyValid;
	};

	const verifyAllPersonalNumbersAvailable = async (): Promise<boolean> => {
		let allAvailable = true;

		if (formData.personalNumber && validateNorwegianPersonalNumber(formData.personalNumber)) {
			latestMainPNRef.current = formData.personalNumber;
			if (personalNumberStatus === "exists") {
				setError("personalNumber", "Membership with this personal number already exists.");
				allAvailable = false;
			} else if (personalNumberStatus !== "available") {
				const ok = await checkMainPersonalNumberAvailability(formData.personalNumber);
				if (!ok) allAvailable = false;
			}
		}

		for (const member of formData.familyMembers) {
			if (!member.personalNumber || !validateNorwegianPersonalNumber(member.personalNumber)) {
				allAvailable = false;
				continue;
			}
			const localDupError = getLocalFamilyMemberDuplicateError(member.id, member.personalNumber);
			if (localDupError) {
				setFamilyMemberErrors((prev) => ({ ...prev, [`${member.id}-personalNumber`]: localDupError }));
				allAvailable = false;
				continue;
			}
			const status = familyMemberPersonalNumberStatus[member.id];
			if (status === "exists") {
				setFamilyMemberErrors((prev) => ({
					...prev,
					[`${member.id}-personalNumber`]: "Membership with this personal number already exists.",
				}));
				allAvailable = false;
			} else if (status !== "available") {
				latestChildPNRef.current[member.id] = member.personalNumber;
				const ok = await checkFamilyMemberPersonalNumberAvailability(member.id, member.personalNumber);
				if (!ok) allAvailable = false;
			}
		}

		return allAvailable;
	};

	// --- Submit ---
	const submitForm = async (): Promise<boolean> => {
		if (!validateFamilyMembers()) {
			return false;
		}

		setIsSubmitting(true);
		try {
			const submissionData = {
				...formData,
				firstName: formData.firstName.trim(),
				middleName: formData.middleName.trim(),
				lastName: formData.lastName.trim(),
				email: formData.email.trim(),
				address: formData.address.trim(),
				city: formData.city.trim(),
				bydel: formData.bydel.trim(),
				kommune: formData.kommune.trim(),
				fylke: formData.fylke.trim(),
				familyMembers: formData.familyMembers.map((member) => ({
					...member,
					firstName: member.firstName.trim(),
					middleName: member.middleName.trim(),
					lastName: member.lastName.trim(),
					email: member.email.trim(),
				})),
			};
			const res = await fetch("/api/membership", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(submissionData),
			});
			if (!res.ok) {
				const errorData = await res.json();
				if (res.status === 409) {
					if (errorData.conflictScope === "family" && typeof errorData.familyIndex === "number") {
						const conflictedMember = formData.familyMembers[errorData.familyIndex];
						if (conflictedMember) {
							setFamilyMemberPersonalNumberStatus((prev) => ({ ...prev, [conflictedMember.id]: "exists" }));
							setFamilyMemberErrors((prev) => ({
								...prev,
								[`${conflictedMember.id}-personalNumber`]: errorData.error || "Membership with this personal number already exists.",
							}));
						}
					} else if (errorData.conflictScope === "main") {
						setPersonalNumberStatus("exists");
						setError("personalNumber", errorData.error || "Membership with this personal number already exists.");
					}
				}
				throw new Error(errorData.error || "Failed to submit application");
			}
			const responseData = await res.json();
			const totalMembers = responseData.totalMembers || 1;
			setSuccessMessage(totalMembers > 1 ? `Successfully registered ${totalMembers} family members!` : "Successfully registered!");
			setShowSuccessModal(true);
			return true;
		} catch (error) {
			alert("There was an error submitting your application. Please try again. " + error);
			return false;
		} finally {
			setIsSubmitting(false);
		}
	};

	// --- Reset ---
	const resetForm = () => {
		latestMainPNRef.current = "";
		latestChildPNRef.current = {};
		setFormData(INITIAL_FORM_DATA);
		setErrors({});
		setFamilyMemberErrors({});
		setPersonalNumberStatus("");
		setFamilyMemberPersonalNumberStatus({});
		setShowSuccessModal(false);
		setSuccessMessage("");
	};

	return {
		formData,
		errors,
		familyMemberErrors,
		personalNumberStatus,
		familyMemberPersonalNumberStatus,
		isSubmitting,
		showSuccessModal,
		successMessage,
		setShowSuccessModal,
		handleChange,
		handleEmailBlur,
		handlePersonalNumberBlur,
		handleFamilyMemberPersonalNumberBlur,
		handlePhoneBlur,
		setAddress,
		applyAddressSuggestion,
		applyLocationResult,
		addFamilyMember,
		removeFamilyMember,
		updateFamilyMember,
		isMainApplicantAdult,
		isFormValid,
		validateAll,
		verifyAllPersonalNumbersAvailable,
		submitForm,
		resetForm,
	};
}
