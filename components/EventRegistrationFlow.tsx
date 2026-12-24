"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
	User,
	Users,
	Calendar,
	CreditCard,
	Check,
	CheckCircle,
	AlertCircle,
	Clock,
	UserPlus,
	UserCheck,
	ArrowLeft,
	ArrowRight,
	Heart,
	Target,
	LogIn,
	Video,
	Globe,
	MapPin,
	Lock,
} from "lucide-react";
import { toast } from "react-hot-toast";
import CustomCaptcha from "@/components/ui/custom-captcha";
import UniversalLoader from "@/components/ui/UniversalLoader";
import {
	EventMode,
	getEventFormatLabel,
	getEventLocationSummary,
	hasOnlineAccess,
	isOnlineOnlyEvent,
	normalizeEventMode,
} from "@/lib/eventFormat";

interface Event {
	_id: string;
	eventname: string;
	eventdescription: string;
	eventvenue: string;
	eventMode?: EventMode;
	onlineMeetingLink?: string;
	onlinePlatform?: string;
	meetingLinkRestricted?: boolean;
	eventdate: string;
	eventtime: string;
	memberPrice: number;
	guestPrice: number;
	allowGuestRegistration: boolean;
	registrationDeadline: string;
	maxAttendees: number;
}

interface Membership {
	_id?: string;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	phone: string;
	address: string;
	city?: string;
	postalCode?: string;
	membershipId?: string;
	personalNumber?: string;
	membershipStatus: string;
	membershipType?: string;
	familyMembers?: Array<{
		firstName: string;
		middleName?: string;
		lastName: string;
		relationship?: string;
	}>;
}

interface RegistrationData {
	eventId: string;
	registrationType: "member" | "guest";
	userId?: string;
	membershipId?: string;
	attendeeCount: number;
	selectedFamilyMembers: Array<{
		name: string;
		relationship: string;
	}>;
	name: string;
	email: string;
	phone: string;
	address: string;
	donationAmount: number;
}

interface EventRegistrationFlowProps {
	eventId: string;
	onRegistrationComplete?: (registration: RegistrationData) => void;
	onCancel?: () => void;
}

function formatMembershipAddress(membership: Membership): string {
	const street = (membership.address || "").trim();
	const postalCity = [membership.postalCode, membership.city].filter(Boolean).join(" ").trim();
	if (!street) return postalCity;
	if (!postalCity) return street;
	if (membership.postalCode && street.includes(membership.postalCode)) {
		return street;
	}
	return `${street}, ${postalCity}`;
}

export default function EventRegistrationFlow({ eventId, onRegistrationComplete, onCancel }: EventRegistrationFlowProps) {
	const { data: session, status: sessionStatus } = useSession();
	const router = useRouter();
	const locale = useLocale();
	const hasAutoAdvancedRef = useRef(false);

	const [currentStep, setCurrentStep] = useState(1);
	const [loading, setLoading] = useState(false);
	const [event, setEvent] = useState<Event | null>(null);
	const [userMembership, setUserMembership] = useState<Membership | null>(null);
	const [isLoggedIn, setIsLoggedIn] = useState(false);
	const [initialLoading, setInitialLoading] = useState(true);
	const [captchaVerified, setCaptchaVerified] = useState(false);
	const [registrationData, setRegistrationData] = useState<RegistrationData>({
		eventId,
		registrationType: "guest",
		attendeeCount: 1,
		selectedFamilyMembers: [],
		name: "",
		email: "",
		phone: "",
		address: "",
		donationAmount: 0,
	});

	const loginRedirectUrl = `/${locale}/login?redirect=${encodeURIComponent(`/${locale}/register?eventId=${eventId}`)}`;

	// Fetch event details
	const fetchEvent = useCallback(async () => {
		try {
			const response = await fetch(`/api/events/${eventId}`);
			if (!response.ok) throw new Error("Failed to fetch event");
			const data = await response.json();
			setEvent(data.event || data);
		} catch (error) {
			toast.error("Failed to load event details");
			console.error(error);
		}
	}, [eventId]);

	// Fetch user membership status and pre-fill registration details
	const fetchUserMembership = useCallback(async () => {
		if (sessionStatus === "loading") {
			return;
		}

		if (session?.user) {
			setIsLoggedIn(true);
			const sessionUser = session.user as {
				id?: string;
				fullName?: string;
				email?: string;
				phone?: string;
			};

			try {
				const membershipResponse = await fetch("/api/membership/current-user");
				if (membershipResponse.ok) {
					const result = await membershipResponse.json();
					const membershipData: Membership | null = result.membership || null;
					setUserMembership(membershipData);

					if (membershipData) {
						const fullName = [membershipData.firstName, membershipData.middleName, membershipData.lastName]
							.filter(Boolean)
							.join(" ")
							.trim();
						const fullAddress = formatMembershipAddress(membershipData);
						const isApproved = membershipData.membershipStatus === "approved";

						setRegistrationData((prev) => ({
							...prev,
							registrationType: isApproved ? "member" : prev.registrationType,
							userId: sessionUser.id || prev.userId,
							membershipId: isApproved ? membershipData.membershipId || membershipData.personalNumber : prev.membershipId,
							name: fullName || prev.name || sessionUser.fullName || "",
							email: membershipData.email || prev.email || sessionUser.email || "",
							phone: membershipData.phone || prev.phone || sessionUser.phone || "",
							address: fullAddress || prev.address,
						}));

						if (isApproved && !hasAutoAdvancedRef.current) {
							hasAutoAdvancedRef.current = true;
							setCurrentStep(2);
						}
					} else {
						setRegistrationData((prev) => ({
							...prev,
							userId: sessionUser.id || prev.userId,
							name: prev.name || sessionUser.fullName || "",
							email: prev.email || sessionUser.email || "",
							phone: prev.phone || sessionUser.phone || "",
						}));
					}
				}
			} catch (error) {
				console.error("Failed to fetch membership data:", error);
			}
		} else {
			setIsLoggedIn(false);
			setUserMembership(null);
		}

		setInitialLoading(false);
	}, [session, sessionStatus]);

	useEffect(() => {
		fetchEvent();
	}, [fetchEvent]);

	useEffect(() => {
		fetchUserMembership();
	}, [fetchUserMembership]);

	const calculatePricing = () => {
		if (!event) return { basePrice: 0, paymentAmount: 0, totalPayment: 0 };

		const basePrice = registrationData.registrationType === "member" ? event.memberPrice ?? 0 : event.guestPrice ?? 0;

		const paymentAmount = basePrice * registrationData.attendeeCount;
		const totalPayment = paymentAmount + registrationData.donationAmount;

		return { basePrice, paymentAmount, totalPayment };
	};

	const validateStep = (step: number): boolean => {
		if (step === 1) {
			if (registrationData.registrationType === "guest" && event && !event.allowGuestRegistration) {
				toast.error("Please sign in as a member to register for this event");
				return false;
			}
			return true;
		}

		if (step === 2) {
			if (!registrationData.name.trim() || !registrationData.email.trim() || !registrationData.phone.trim() || !registrationData.address.trim()) {
				toast.error("Please fill in all required personal information fields");
				return false;
			}
			return true;
		}

		if (step === 3) {
			const maxAttendees = event?.maxAttendees || 10;
			if (registrationData.attendeeCount < 1 || registrationData.attendeeCount > maxAttendees) {
				toast.error(`Please enter between 1 and ${maxAttendees} attendees`);
				return false;
			}
			return true;
		}

		return true;
	};

	const handleNextStep = () => {
		if (!validateStep(currentStep)) return;
		setCurrentStep((prev) => Math.min(5, prev + 1));
	};

	const handleStepSelect = (targetStep: number) => {
		if (targetStep === currentStep) return;
		if (targetStep < currentStep) {
			setCurrentStep(targetStep);
			return;
		}
		for (let step = currentStep; step < targetStep; step += 1) {
			if (!validateStep(step)) return;
		}
		setCurrentStep(targetStep);
	};

	const validateRegistration = () => {
		if (!event) return false;

		if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
			toast.error("Registration deadline has passed");
			return false;
		}

		if (registrationData.registrationType === "guest" && !event.allowGuestRegistration) {
			toast.error("Guest registration is not allowed for this event");
			return false;
		}

		if (registrationData.registrationType === "member") {
			if (!userMembership || userMembership.membershipStatus !== "approved") {
				toast.error("Your membership is not active. Please continue as guest or contact support.");
				return false;
			}
		}

		if (!validateStep(2) || !validateStep(3)) {
			return false;
		}

		return true;
	};

	const handleSubmitRegistration = async () => {
		if (!validateRegistration()) return;

		setLoading(true);
		try {
			const response = await fetch("/api/event-registration", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(registrationData),
			});

			const registration = await response.json().catch(() => ({}));
			if (!response.ok) {
				throw new Error(registration.error || "Failed to register");
			}

			if (registration.requiresPayment && registration.redirectUrl) {
				toast.success("Redirecting to Vipps to complete payment...");
				window.location.href = registration.redirectUrl;
				return;
			}

			toast.success("Registration successful!");
			onRegistrationComplete?.(registration);
		} catch (error: unknown) {
			const errorMessage = error instanceof Error ? error.message : "Failed to complete registration";
			toast.error(errorMessage);
			console.error(error);
		} finally {
			setLoading(false);
		}
	};

	const renderStepIndicator = () => {
		const steps = [
			{ number: 1, title: "Type", icon: Users },
			{ number: 2, title: "Info", icon: User },
			{ number: 3, title: "Attendees", icon: UserPlus },
			{ number: 4, title: "Donation", icon: Heart },
			{ number: 5, title: "Review", icon: CreditCard },
		];

		return (
			<nav aria-label="Registration steps" className="mb-6 sm:mb-8 pb-4 border-b border-stone-200">
				<div className="grid grid-cols-5 items-start">
					{steps.map((step, index) => {
						const isCompleted = currentStep > step.number;
						const isCurrent = currentStep === step.number;
						const Icon = step.icon;

						return (
							<div key={step.number} className="relative flex flex-col items-center">
								{/* Connector line to previous step */}
								{index > 0 && (
									<div
										aria-hidden="true"
										className={`absolute top-[18px] sm:top-[20px] right-1/2 w-full h-0.5 -translate-y-1/2 ${
											currentStep >= step.number ? "bg-brand_secondary/70" : "bg-stone-200"
										}`}
									/>
								)}

								<button
									type="button"
									onClick={() => handleStepSelect(step.number)}
									aria-current={isCurrent ? "step" : undefined}
									className="relative z-10 flex flex-col items-center group focus:outline-none"
								>
									<span
										className={`flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 transition-colors ${
											isCurrent
												? "bg-brand_secondary border-brand_secondary text-white shadow-sm"
												: isCompleted
													? "bg-amber-50 border-amber-400 text-amber-800 group-hover:bg-amber-100"
													: "bg-white border-stone-300 text-stone-500 group-hover:border-stone-400"
										}`}
									>
										{isCompleted ? <Check size={16} className="sm:w-[18px] sm:h-[18px]" /> : <Icon size={16} className="sm:w-[18px] sm:h-[18px]" />}
									</span>
									<span
										className={`mt-2 text-xs sm:text-sm font-medium text-center leading-tight px-0.5 transition-colors ${
											isCurrent
												? "text-brand_secondary font-semibold"
												: isCompleted
													? "text-stone-900"
													: "text-stone-500 group-hover:text-stone-700"
										}`}
									>
										{step.title}
									</span>
								</button>
							</div>
						);
					})}
				</div>
			</nav>
		);
	};

	const renderStep1 = () => (
		<div className="space-y-4 sm:space-y-6">
			<div>
				<h2 className="text-lg sm:text-xl font-semibold text-stone-900">Choose Registration Type</h2>
				<p className="text-sm text-stone-600 mt-1">Sign in for automatic pre-fill and member pricing, apply for membership, or register as a guest.</p>
			</div>

			{isLoggedIn ? (
				<div className="space-y-4">
					{userMembership?.membershipStatus === "approved" ? (
						<div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-4 sm:p-5">
							<div className="flex items-start gap-3 mb-4">
								<UserCheck className="text-emerald-700 flex-shrink-0 mt-0.5" size={20} />
								<div className="min-w-0 flex-1">
									<h3 className="font-semibold text-stone-900 text-base">Fast Member Registration</h3>
									<p className="text-stone-600 text-sm mt-1">
										Your membership is active ({registrationData.name || session?.user?.email}). Your required information is pre-filled.
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={() => {
									setRegistrationData((prev) => ({ ...prev, registrationType: "member" }));
									setCurrentStep(2);
								}}
								className="w-full h-11 bg-brand_secondary text-white px-4 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
							>
								Continue as Member
							</button>
						</div>
					) : userMembership ? (
						<div className="bg-amber-50/50 border border-amber-200 rounded-lg p-4 sm:p-5">
							<div className="flex items-start gap-3 mb-4">
								<AlertCircle className="text-amber-700 flex-shrink-0 mt-0.5" size={20} />
								<div className="min-w-0 flex-1">
									<h3 className="font-semibold text-stone-900 text-base">Membership Under Review</h3>
									<p className="text-stone-600 text-sm mt-1">
										Your membership is currently under review. Your available contact details are pre-filled if you continue as a guest.
									</p>
								</div>
							</div>
							<div className="flex flex-col sm:flex-row gap-3">
								{event?.allowGuestRegistration && (
									<button
										type="button"
										onClick={() => {
											setRegistrationData((prev) => ({ ...prev, registrationType: "guest" }));
											setCurrentStep(2);
										}}
										className="flex-1 h-11 bg-brand_secondary text-white px-4 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
									>
										Continue as Guest
									</button>
								)}
								<button
									type="button"
									onClick={() => router.push(`/${locale}/membership-status`)}
									className="flex-1 h-11 border border-stone-300 bg-white text-stone-800 px-4 rounded-lg hover:bg-stone-100 transition-colors text-base font-medium"
								>
									View Membership Status
								</button>
							</div>
						</div>
					) : (
						<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-5">
							<div className="flex items-start gap-3 mb-4">
								<UserCheck className="text-stone-700 flex-shrink-0 mt-0.5" size={20} />
								<div className="min-w-0 flex-1">
									<h3 className="font-semibold text-stone-900 text-base">Signed In</h3>
									<p className="text-stone-600 text-sm mt-1">
										Signed in as {session?.user?.email}. No active temple membership was found for this account, so your account details will be pre-filled for guest registration.
									</p>
								</div>
							</div>
							<div className="flex flex-col sm:flex-row gap-3">
								{event?.allowGuestRegistration && (
									<button
										type="button"
										onClick={() => {
											setRegistrationData((prev) => ({ ...prev, registrationType: "guest" }));
											setCurrentStep(2);
										}}
										className="flex-1 h-11 bg-brand_secondary text-white px-4 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
									>
										Continue as Guest
									</button>
								)}
								<button
									type="button"
									onClick={() => router.push(`/${locale}/membership`)}
									className="flex-1 h-11 border border-stone-300 bg-white text-stone-800 px-4 rounded-lg hover:bg-stone-100 transition-colors text-base font-medium"
								>
									Become a Member
								</button>
							</div>
						</div>
					)}
				</div>
			) : (
				<div className="space-y-4">
					{/* Login Section */}
					<div className="bg-amber-50/35 border border-brand_secondary/30 rounded-lg p-4 sm:p-5 shadow-sm">
						<div className="flex items-start gap-3 mb-4">
							<LogIn className="text-brand_secondary flex-shrink-0 mt-0.5" size={20} />
							<div className="min-w-0 flex-1">
								<h3 className="font-semibold text-stone-900 text-base">Already a Member? Login</h3>
								<p className="text-stone-600 text-sm mt-1">
									Sign in and return here automatically with your name, email, phone, and address pre-filled.
								</p>
							</div>
						</div>
						<button
							type="button"
							onClick={() => router.push(loginRedirectUrl)}
							className="w-full h-11 bg-brand_secondary text-white px-4 rounded-lg hover:bg-red-800 transition-colors text-base font-medium inline-flex items-center justify-center gap-2"
						>
							<LogIn size={18} />
							Login to Auto-fill Details
						</button>
					</div>

					{/* Become a Member Section */}
					<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-5">
						<div className="flex items-start gap-3 mb-4">
							<UserPlus className="text-stone-700 flex-shrink-0 mt-0.5" size={20} />
							<div className="min-w-0 flex-1">
								<h3 className="font-semibold text-stone-900 text-base">Become a Member</h3>
								<p className="text-stone-600 text-sm mt-1">Get faster registration and member pricing for temple events.</p>
							</div>
						</div>
						<button
							type="button"
							onClick={() => router.push(`/${locale}/membership`)}
							className="w-full h-11 border border-stone-300 bg-white text-stone-900 px-4 rounded-lg hover:bg-stone-100 transition-colors text-base font-medium"
						>
							Become Member
						</button>
					</div>

					{/* Continue as Guest Section */}
					{event?.allowGuestRegistration ? (
						<div className="bg-white border border-stone-200 rounded-lg p-4 sm:p-5">
							<h3 className="font-semibold text-stone-900 text-base mb-1">Continue as Guest</h3>
							<p className="text-stone-600 mb-4 text-sm">Register for this event by entering your details manually.</p>
							<button
								type="button"
								onClick={() => {
									setRegistrationData((prev) => ({ ...prev, registrationType: "guest" }));
									setCurrentStep(2);
								}}
								className="w-full h-11 bg-stone-800 text-white px-4 rounded-lg hover:bg-stone-900 transition-colors text-base font-medium"
							>
								Continue as Guest
							</button>
						</div>
					) : (
						<div className="bg-stone-50 border border-stone-200 rounded-lg p-4 text-sm text-stone-600">
							Guest registration is closed for this event. Please log in with your member account to continue.
						</div>
					)}
				</div>
			)}
		</div>
	);

	const renderStep2 = () => {
		const isMemberMode = registrationData.registrationType === "member";

		return (
			<div className="space-y-4 sm:space-y-6">
				<h2 className="text-lg sm:text-xl font-semibold text-stone-900">Personal Information</h2>

				<div className="grid grid-cols-1 gap-4">
					<div>
						<label className="block text-sm font-medium text-stone-700 mb-1.5">
							Full Name <span className="text-brand_secondary">*</span>
						</label>
						<input
							type="text"
							required
							value={registrationData.name}
							onChange={(e) => setRegistrationData((prev) => ({ ...prev, name: e.target.value }))}
							className={`w-full h-11 px-3 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base ${
								isMemberMode && registrationData.name ? "bg-stone-100 text-stone-700" : "bg-white text-stone-900"
							}`}
							disabled={isMemberMode && Boolean(registrationData.name)}
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-stone-700 mb-1.5">
							Email <span className="text-brand_secondary">*</span>
						</label>
						<input
							type="email"
							required
							value={registrationData.email}
							onChange={(e) => setRegistrationData((prev) => ({ ...prev, email: e.target.value }))}
							className={`w-full h-11 px-3 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base ${
								isMemberMode && registrationData.email ? "bg-stone-100 text-stone-700" : "bg-white text-stone-900"
							}`}
							disabled={isMemberMode && Boolean(registrationData.email)}
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-stone-700 mb-1.5">
							Phone <span className="text-brand_secondary">*</span>
						</label>
						<input
							type="tel"
							required
							value={registrationData.phone}
							onChange={(e) => setRegistrationData((prev) => ({ ...prev, phone: e.target.value }))}
							className={`w-full h-11 px-3 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base ${
								isMemberMode && registrationData.phone ? "bg-stone-100 text-stone-700" : "bg-white text-stone-900"
							}`}
							disabled={isMemberMode && Boolean(registrationData.phone)}
						/>
					</div>

					<div>
						<label className="block text-sm font-medium text-stone-700 mb-1.5">
							Address <span className="text-brand_secondary">*</span>
						</label>
						<input
							type="text"
							required
							value={registrationData.address}
							onChange={(e) => setRegistrationData((prev) => ({ ...prev, address: e.target.value }))}
							className={`w-full h-11 px-3 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base ${
								isMemberMode && registrationData.address ? "bg-stone-100 text-stone-700" : "bg-white text-stone-900"
							}`}
							disabled={isMemberMode && Boolean(registrationData.address)}
						/>
					</div>
				</div>

				{isMemberMode && (
					<div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 sm:p-4">
						<p className="text-emerald-900 text-sm">
							Your information has been pre-filled from your membership profile. Contact support if you need to update your details.
						</p>
					</div>
				)}
			</div>
		);
	};

	const renderStep3 = () => (
		<div className="space-y-4 sm:space-y-6">
			<h2 className="text-lg sm:text-xl font-semibold text-stone-900">Attendee Information</h2>

			<div>
				<label className="block text-sm font-medium text-stone-700 mb-1.5">
					Number of Attendees <span className="text-brand_secondary">*</span>
				</label>
				<input
					type="number"
					required
					min="1"
					max={event?.maxAttendees || 10}
					value={registrationData.attendeeCount}
					onChange={(e) => {
						const value = parseInt(e.target.value, 10) || 1;
						const maxAttendees = event?.maxAttendees || 10;

						if (value > maxAttendees) {
							toast.error(`Maximum ${maxAttendees} attendees allowed for this event`);
							return;
						}

						setRegistrationData((prev) => ({ ...prev, attendeeCount: value }));
					}}
					className={`w-full h-11 px-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base tabular-nums ${
						registrationData.attendeeCount > (event?.maxAttendees || 10) ? "border-red-300 bg-red-50" : "border-stone-300"
					}`}
				/>
				<div className="mt-1.5">
					{event?.maxAttendees && (
						<p className={`text-sm ${registrationData.attendeeCount > event.maxAttendees ? "text-red-600 font-medium" : "text-stone-500"}`}>
							{registrationData.attendeeCount > event.maxAttendees
								? `Exceeds maximum limit. Maximum ${event.maxAttendees} attendees allowed.`
								: `Maximum ${event.maxAttendees} attendees allowed`}
						</p>
					)}
					{event?.maxAttendees && registrationData.attendeeCount <= event.maxAttendees && (
						<p className="text-sm text-emerald-700 mt-1 tabular-nums">{event.maxAttendees - registrationData.attendeeCount} spots remaining</p>
					)}
				</div>
			</div>

			{registrationData.registrationType === "member" && userMembership?.familyMembers && userMembership.familyMembers.length > 0 && (
				<div>
					<label className="block text-sm font-medium text-stone-700 mb-2">Select Family Members (Optional)</label>
					<div className="space-y-2">
						{userMembership.familyMembers.map((member, index) => {
							const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ").trim();
							const isSelected = registrationData.selectedFamilyMembers.some((fm) => fm.name === fullName);
							const relationship = member.relationship || "Family Member";

							return (
								<label key={`${fullName}-${index}`} className="flex items-center gap-3 p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer">
									<input
										type="checkbox"
										checked={isSelected}
										onChange={(e) => {
											if (e.target.checked) {
												setRegistrationData((prev) => ({
													...prev,
													selectedFamilyMembers: [
														...prev.selectedFamilyMembers,
														{
															name: fullName,
															relationship,
														},
													],
												}));
											} else {
												setRegistrationData((prev) => ({
													...prev,
													selectedFamilyMembers: prev.selectedFamilyMembers.filter((fm) => fm.name !== fullName),
												}));
											}
										}}
										className="w-4 h-4 rounded border-stone-300 accent-brand_secondary"
									/>
									<div className="min-w-0 flex-1">
										<p className="font-medium text-stone-900 text-base truncate">{fullName}</p>
										<p className="text-sm text-stone-500">{relationship}</p>
									</div>
								</label>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);

	const renderStep4 = () => {
		return (
			<div className="space-y-4 sm:space-y-6">
				<h2 className="text-lg sm:text-xl font-semibold text-stone-900">Support This Event</h2>

				<div className="bg-amber-50/40 border border-amber-200/80 rounded-lg p-4 sm:p-6">
					<div className="flex items-start gap-3 mb-4">
						<Heart className="text-brand_secondary flex-shrink-0 mt-0.5" size={20} />
						<div className="min-w-0 flex-1">
							<h3 className="font-semibold text-stone-900 text-base">Would you like to contribute?</h3>
							<p className="text-stone-600 text-sm mt-1">Your donation helps us organize better events for the community.</p>
						</div>
					</div>

					<div className="space-y-4">
						<div>
							<label className="block text-sm font-medium text-stone-700 mb-1.5">Donation Amount (Optional)</label>
							<input
								type="number"
								min="0"
								step="1"
								value={registrationData.donationAmount}
								onChange={(e) => setRegistrationData((prev) => ({ ...prev, donationAmount: parseFloat(e.target.value) || 0 }))}
								className="w-full h-11 px-3 border border-stone-300 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_secondary/30 focus:border-brand_secondary text-base tabular-nums"
								placeholder="Enter amount"
							/>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
							{[50, 100, 250, 500].map((amount) => (
								<button
									key={amount}
									type="button"
									onClick={() => setRegistrationData((prev) => ({ ...prev, donationAmount: amount }))}
									className={`h-11 px-3 border rounded-lg transition-colors text-base font-medium tabular-nums ${
										registrationData.donationAmount === amount
											? "border-brand_secondary bg-brand_secondary text-white"
											: "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
									}`}
								>
									kr{amount}
								</button>
							))}
						</div>
					</div>
				</div>

				{registrationData.donationAmount > 0 && (
					<div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 sm:p-4">
						<p className="text-emerald-900 text-sm tabular-nums">
							Thank you for your generous donation of kr{registrationData.donationAmount}. You will complete payment securely via Vipps on the next step.
						</p>
					</div>
				)}
			</div>
		);
	};

	const renderStep5 = () => {
		const { basePrice, paymentAmount, totalPayment } = calculatePricing();

		return (
			<div className="space-y-4 sm:space-y-6">
				<h2 className="text-lg sm:text-xl font-semibold text-stone-900">Review &amp; Complete Registration</h2>

				<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-6">
					<h3 className="font-semibold text-stone-900 mb-3 sm:mb-4 text-base">Registration Summary</h3>

					<div className="space-y-3">
						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Event:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right">{event?.eventname}</span>
						</div>

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Date:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right tabular-nums">
								{event?.eventdate} at {event?.eventtime}
							</span>
						</div>

						{event && (
							<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
								<span className="text-stone-600 text-sm">Format:</span>
								<span className="font-medium text-base text-stone-900 sm:text-right inline-flex items-center sm:justify-end gap-1.5">
									{isOnlineOnlyEvent(event) ? (
										<Video size={15} className="text-amber-700" />
									) : normalizeEventMode(event.eventMode) === "hybrid" ? (
										<Globe size={15} className="text-stone-600" />
									) : (
										<MapPin size={15} className="text-stone-400" />
									)}
									{getEventFormatLabel(event)}
								</span>
							</div>
						)}

						{event && !isOnlineOnlyEvent(event) && event.eventvenue && (
							<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
								<span className="text-stone-600 text-sm">Venue:</span>
								<span className="font-medium text-base text-stone-900 sm:text-right">{event.eventvenue}</span>
							</div>
						)}

						{event && hasOnlineAccess(event) && (
							<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
								<span className="text-stone-600 text-sm">Online Meeting Link:</span>
								<span className="text-sm text-stone-700 sm:text-right inline-flex items-center sm:justify-end gap-1.5">
									<Lock size={14} className="text-amber-700 shrink-0" />
									<span>{event.meetingLinkRestricted ? "Sent to your email after registration" : "Shown after registration & emailed"}</span>
								</span>
							</div>
						)}

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Registration Type:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right capitalize">{registrationData.registrationType}</span>
						</div>

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Attendee Name:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right">{registrationData.name}</span>
						</div>

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Attendees:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right tabular-nums">{registrationData.attendeeCount}</span>
						</div>

						{registrationData.registrationType === "member" && registrationData.membershipId && (
							<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
								<span className="text-stone-600 text-sm">Membership ID:</span>
								<span className="font-medium text-base text-stone-900 sm:text-right tabular-nums">{registrationData.membershipId}</span>
							</div>
						)}

						<hr className="border-stone-200" />

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Base Price ({registrationData.registrationType}):</span>
							<span className="font-medium text-base text-stone-900 sm:text-right tabular-nums">kr{basePrice}</span>
						</div>

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
							<span className="text-stone-600 text-sm">Registration Fees:</span>
							<span className="font-medium text-base text-stone-900 sm:text-right tabular-nums">kr{paymentAmount}</span>
						</div>

						{registrationData.donationAmount > 0 && (
							<div className="flex flex-col sm:flex-row sm:justify-between gap-1">
								<span className="text-stone-600 text-sm">Donation:</span>
								<span className="font-medium text-base text-emerald-700 sm:text-right tabular-nums">kr{registrationData.donationAmount}</span>
							</div>
						)}

						<hr className="border-stone-200" />

						<div className="flex flex-col sm:flex-row sm:justify-between gap-1 font-bold">
							<span className="text-base text-stone-900">Total Payment:</span>
							<span className={`text-base sm:text-lg sm:text-right tabular-nums ${totalPayment > 0 ? "text-brand_secondary" : "text-emerald-700"}`}>
								{totalPayment > 0 ? `kr${totalPayment}` : "FREE"}
							</span>
						</div>
					</div>
				</div>

				<div className="bg-stone-50 border border-stone-200 rounded-lg p-3 sm:p-4">
					<div className="flex items-start gap-3">
						<CheckCircle className="text-stone-600 flex-shrink-0 mt-0.5" size={16} />
						<p className="text-stone-700 text-sm">By completing this registration, you agree to the event terms and conditions.</p>
					</div>
				</div>

				<div className="bg-stone-50 border border-stone-200 rounded-lg p-3 sm:p-4">
					<label className="block text-sm font-medium text-stone-700 mb-2 sm:mb-3">Security Verification</label>
					<CustomCaptcha onVerify={(isValid) => setCaptchaVerified(isValid)} />
				</div>

				<button
					type="button"
					onClick={handleSubmitRegistration}
					disabled={loading || !captchaVerified}
					className="w-full h-12 bg-brand_secondary text-white rounded-lg hover:bg-red-800 transition-colors disabled:bg-stone-300 disabled:cursor-not-allowed text-base font-semibold tabular-nums"
				>
					{loading
						? totalPayment > 0
							? "Redirecting to Vipps..."
							: "Processing..."
						: totalPayment > 0
							? `Pay with Vipps - kr${totalPayment}`
							: "Complete Registration - FREE"}
				</button>

				{totalPayment > 0 && (
					<p className="text-sm text-stone-600 text-center">
						You will be redirected to Vipps to complete payment. Your confirmation email will be sent once payment is confirmed.
					</p>
				)}

				{!captchaVerified && <p className="text-sm text-stone-500 text-center mt-2">Please complete the security verification to proceed</p>}
			</div>
		);
	};

	const renderCurrentStep = () => {
		if (initialLoading || sessionStatus === "loading") {
			return (
				<div className="bg-white rounded-lg p-6 border border-stone-200">
					<div className="space-y-6 animate-pulse">
						<div className="h-8 bg-stone-200 rounded w-1/3"></div>
						<div className="space-y-4">
							<div className="h-4 bg-stone-200 rounded"></div>
							<div className="h-10 bg-stone-200 rounded"></div>
							<div className="h-4 bg-stone-200 rounded w-2/3"></div>
							<div className="h-10 bg-stone-200 rounded"></div>
							<div className="h-4 bg-stone-200 rounded"></div>
							<div className="h-10 bg-stone-200 rounded"></div>
						</div>
						<div className="h-12 bg-stone-200 rounded"></div>
					</div>
				</div>
			);
		}

		switch (currentStep) {
			case 1:
				return renderStep1();
			case 2:
				return renderStep2();
			case 3:
				return renderStep3();
			case 4:
				return renderStep4();
			case 5:
				return renderStep5();
			default:
				return renderStep1();
		}
	};

	if (!event) {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<UniversalLoader />
			</div>
		);
	}

	const hideNextOnStep1 = currentStep === 1 && !isLoggedIn && !event.allowGuestRegistration;

	return (
		<div className="max-w-4xl mx-auto p-2 sm:p-6">
			{/* Back Button */}
			{onCancel && (
				<button type="button" onClick={onCancel} className="flex items-center gap-1.5 sm:gap-2 text-stone-600 hover:text-stone-900 mb-4 sm:mb-6 text-sm sm:text-base">
					<ArrowLeft size={16} className="sm:w-5 sm:h-5" />
					<span>Back</span>
				</button>
			)}

			{/* Event Header */}
			<div className="bg-white rounded-xl shadow-sm mb-4 sm:mb-6 p-4 sm:p-6 border border-stone-200">
				<div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-2 sm:gap-4">
					<div className="min-w-0 flex-1">
						<h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-stone-900 mb-2 sm:mb-3">{event.eventname}</h1>
						<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-stone-600">
							<div className="flex items-center gap-1.5 tabular-nums">
								<Calendar size={15} className="text-stone-400" />
								<span>
									{event.eventdate} at {event.eventtime}
								</span>
							</div>
							<span className="text-stone-300" aria-hidden="true">·</span>
							<div className="flex items-center gap-1.5">
								{isOnlineOnlyEvent(event) ? (
									<Video size={15} className="text-amber-700" />
								) : normalizeEventMode(event.eventMode) === "hybrid" ? (
									<Globe size={15} className="text-stone-600" />
								) : (
									<Target size={15} className="text-stone-400" />
								)}
								<span>{getEventLocationSummary(event) || event.eventvenue || "Online event"}</span>
							</div>
							{event.maxAttendees && (
								<>
									<span className="text-stone-300" aria-hidden="true">·</span>
									<div className="flex items-center gap-1.5 tabular-nums">
										<Users size={15} className="text-stone-400" />
										<span>Max {event.maxAttendees} attendees</span>
									</div>
								</>
							)}
						</div>
					</div>
				</div>

				{/* Pricing Information */}
				<div className="mt-4 pt-4 border-t border-stone-200">
					<div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-6 text-sm">
						<div className="tabular-nums">
							<span className="text-stone-500">Member Price:</span>
							<span className="ml-2 font-semibold text-emerald-700 text-base">{event.memberPrice > 0 ? `kr${event.memberPrice}` : "FREE"}</span>
						</div>
						{event.allowGuestRegistration && (
							<div className="tabular-nums">
								<span className="text-stone-500">Guest Price:</span>
								<span className="ml-2 font-semibold text-stone-900 text-base">{event.guestPrice > 0 ? `kr${event.guestPrice}` : "FREE"}</span>
							</div>
						)}
						{event.registrationDeadline && (
							<div className="flex items-center gap-1.5">
								<Clock size={15} className="text-amber-700" />
								<span className="text-sm text-amber-800 tabular-nums">Register by {new Date(event.registrationDeadline).toLocaleDateString()}</span>
							</div>
						)}
					</div>
				</div>
			</div>

			{/* Registration Form */}
			<div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 border border-stone-200">
				{renderStepIndicator()}
				{renderCurrentStep()}

				{/* Navigation Buttons */}
				<div className="flex flex-col sm:flex-row justify-between gap-2 sm:gap-4 mt-6 sm:mt-8 pt-4 border-t border-stone-200">
					<button
						type="button"
						onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
						disabled={currentStep === 1}
						className="flex items-center justify-center gap-1.5 sm:gap-2 px-4 h-11 border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-50 disabled:opacity-50 disabled:cursor-not-allowed text-base font-medium"
					>
						<ArrowLeft size={16} className="sm:w-5 sm:h-5" />
						Previous
					</button>

					{currentStep < 5 && !hideNextOnStep1 && (
						<button
							type="button"
							onClick={handleNextStep}
							className="flex items-center justify-center gap-1.5 sm:gap-2 px-5 h-11 bg-brand_secondary text-white rounded-lg hover:bg-red-800 text-base font-medium"
						>
							Next
							<ArrowRight size={16} className="sm:w-5 sm:h-5" />
						</button>
					)}
				</div>
			</div>
		</div>
	);
}
