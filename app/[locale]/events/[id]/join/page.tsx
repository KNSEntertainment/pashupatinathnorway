"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import Link from "next/link";
import {
	AlertCircle,
	Calendar,
	CheckCircle2,
	Clock,
	ExternalLink,
	Globe,
	Loader2,
	Lock,
	Minus,
	Plus,
	Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface EventSummary {
	_id: string;
	eventname: string;
	eventdate?: string;
	eventtime?: string;
	eventMode?: "physical" | "online" | "hybrid";
	onlinePlatform?: string;
	isPaid?: boolean;
}

interface JoinState {
	event: EventSummary;
	autoCheckedIn?: boolean;
	alreadyCheckedIn?: boolean;
	isStaffPreview?: boolean;
	requiresRegistration?: boolean;
	requiresDetails?: boolean;
	attendeeName?: string;
	redirectUrl?: string;
	prefill?: { name?: string; email?: string };
}

export default function OnlineEventJoinPage() {
	const params = useParams();
	const searchParams = useSearchParams();
	const locale = useLocale();
	const eventId = params.id as string;
	const reg = searchParams.get("reg") || "";
	const token = searchParams.get("t") || "";

	const [loading, setLoading] = useState(true);
	const [state, setState] = useState<JoinState | null>(null);
	const [error, setError] = useState("");

	const [name, setName] = useState("");
	const [contact, setContact] = useState("");
	const [attendeeCount, setAttendeeCount] = useState(1);
	const [submitting, setSubmitting] = useState(false);
	const [submitError, setSubmitError] = useState("");
	const [redirectUrl, setRedirectUrl] = useState("");

	const redirectToMeeting = useCallback((url: string) => {
		setRedirectUrl(url);
		// Give attendee a brief moment to see confirmation before redirecting
		window.setTimeout(() => {
			window.location.assign(url);
		}, 1200);
	}, []);

	useEffect(() => {
		const init = async () => {
			if (!eventId) return;
			setLoading(true);
			setError("");
			try {
				const query = new URLSearchParams();
				if (reg) query.set("reg", reg);
				if (token) query.set("t", token);
				const qs = query.toString();

				const res = await fetch(
					`/api/events/${encodeURIComponent(eventId)}/join${qs ? `?${qs}` : ""}`,
					{ cache: "no-store" }
				);
				const data = await res.json();
				if (!res.ok) {
					setError(data.error || "Unable to open online meeting.");
					if (data.event) setState({ event: data.event });
					return;
				}

				setState(data);
				if (data.prefill?.name) setName(data.prefill.name);
				if (data.prefill?.email) setContact(data.prefill.email);
				if (data.redirectUrl) {
					redirectToMeeting(data.redirectUrl);
				}
			} catch {
				setError("Network error while preparing online meeting link.");
			} finally {
				setLoading(false);
			}
		};

		init();
	}, [eventId, reg, token, redirectToMeeting]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmitError("");

		const cleanName = name.trim();
		const cleanContact = contact.trim();

		if (cleanName.length < 2) {
			setSubmitError("Please enter your full name.");
			return;
		}
		if (cleanContact.length < 5) {
			setSubmitError("Please enter your phone number or email address.");
			return;
		}

		const isEmail = cleanContact.includes("@");
		setSubmitting(true);
		try {
			const res = await fetch(`/api/events/${encodeURIComponent(eventId)}/join`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: cleanName,
					email: isEmail ? cleanContact : undefined,
					phone: isEmail ? undefined : cleanContact,
					attendeeCount,
					reg: reg || undefined,
					token: token || undefined,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				setSubmitError(data.error || "Could not record attendance. Please try again.");
				return;
			}

			setState((prev) =>
				prev
					? {
							...prev,
							requiresDetails: false,
							autoCheckedIn: true,
							alreadyCheckedIn: data.alreadyCheckedIn,
							attendeeName: data.attendeeName || cleanName,
							redirectUrl: data.redirectUrl,
						}
					: prev
			);
			if (data.redirectUrl) {
				redirectToMeeting(data.redirectUrl);
			}
		} catch {
			setSubmitError("Network error. Please try again.");
		} finally {
			setSubmitting(false);
		}
	};

	const formattedDate = state?.event?.eventdate
		? new Date(state.event.eventdate).toLocaleDateString("en-GB", {
				weekday: "short",
				day: "numeric",
				month: "short",
				year: "numeric",
			})
		: "";

	const platformLabel = state?.event?.onlinePlatform || "Online Meeting";

	return (
		<div className="min-h-screen bg-stone-50/70 py-8 px-4 sm:py-14">
			<div className="max-w-lg mx-auto">
				<div className="text-center mb-6">
					<p className="text-sm font-medium text-stone-600 tracking-wide uppercase">
						Pashupatinath Norway Temple
					</p>
					<div className="w-12 h-0.5 bg-amber-500/80 mx-auto mt-2.5 mb-3" />
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						Join Online
					</h1>
				</div>

				<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-6 sm:p-8">
					{loading ? (
						<div className="py-12 flex flex-col items-center gap-3 text-stone-600">
							<Loader2 className="w-7 h-7 animate-spin text-brand_secondary" />
							<p className="text-sm">Preparing your meeting link…</p>
						</div>
					) : error ? (
						<div className="py-6 text-center space-y-4">
							<AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
							<p className="text-base font-medium text-stone-800">{error}</p>
							<Link
								href={`/${locale}/events/${encodeURIComponent(eventId)}`}
								className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-stone-800 text-white text-base font-medium hover:bg-stone-900 transition-colors"
							>
								Back to Event
							</Link>
						</div>
					) : state ? (
						<>
							{/* Event Summary */}
							<div className="pb-5 mb-6 border-b border-stone-200">
								<div className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-900 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-md mb-2.5">
									{state.event.eventMode === "hybrid" ? (
										<Globe className="w-4 h-4" />
									) : (
										<Video className="w-4 h-4" />
									)}
									<span>{platformLabel}</span>
								</div>
								<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
									{state.event.eventname}
								</h2>
								<div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-stone-600">
									{formattedDate && (
										<span className="inline-flex items-center gap-1.5 tabular-nums">
											<Calendar className="w-4 h-4 text-stone-400" />
											{formattedDate}
										</span>
									)}
									{state.event.eventtime && (
										<span className="inline-flex items-center gap-1.5 tabular-nums">
											<Clock className="w-4 h-4 text-stone-400" />
											{state.event.eventtime}
										</span>
									)}
								</div>
							</div>

							{redirectUrl ? (
								<div className="text-center space-y-5 py-2">
									<div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
										<CheckCircle2 className="w-9 h-9 text-emerald-700" />
									</div>
									<div>
										<h3 className="text-xl font-bold text-stone-900">
											{state.isStaffPreview
												? "Opening Meeting"
												: state.alreadyCheckedIn
													? "Welcome Back!"
													: "Online Attendance Recorded"}
										</h3>
										<p className="text-sm text-stone-600 mt-1">
											{state.attendeeName
												? `Redirecting ${state.attendeeName} to ${platformLabel}…`
												: `Redirecting you to ${platformLabel}…`}
										</p>
									</div>

									<a
										href={redirectUrl}
										className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-lg bg-brand_secondary hover:bg-red-800 text-white text-base font-semibold transition-colors"
									>
										<ExternalLink className="w-4 h-4" />
										Open {platformLabel} Now
									</a>
									<p className="text-sm text-stone-500">
										If it does not open automatically, click the button above.
									</p>
								</div>
							) : state.requiresRegistration ? (
								<div className="space-y-4">
									<div className="p-4 rounded-lg bg-amber-50 border border-amber-200/80 text-sm text-amber-900 flex items-start gap-2.5">
										<Lock className="w-4 h-4 shrink-0 mt-0.5" />
										<div>
											<p className="font-semibold">Registration Required</p>
											<p className="mt-1">
												This is a paid online event. Please open the personal join link sent to your email after registration, or register below.
											</p>
										</div>
									</div>
									<Link
										href={`/${locale}/register?eventId=${encodeURIComponent(state.event._id)}`}
										className="w-full h-12 inline-flex items-center justify-center rounded-lg bg-brand_secondary hover:bg-red-800 text-white text-base font-semibold transition-colors"
									>
										Register for Event
									</Link>
									<Link
										href={`/${locale}/login?redirect=${encodeURIComponent(`/${locale}/events/${state.event._id}/join`)}`}
										className="w-full h-11 inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-900 text-sm font-medium hover:bg-stone-100 transition-colors"
									>
										Already Registered? Sign In
									</Link>
								</div>
							) : (
								<form onSubmit={handleSubmit} className="space-y-4">
									<p className="text-sm text-stone-600">
										Enter your name and phone or email to mark online attendance and open {platformLabel}.
									</p>

									{submitError && (
										<Alert className="border-red-200 bg-red-50">
											<AlertCircle className="h-4 w-4 text-red-600" />
											<AlertDescription className="text-red-800 text-sm">
												{submitError}
											</AlertDescription>
										</Alert>
									)}

									<div>
										<label
											htmlFor="join-name"
											className="block text-sm font-medium text-stone-700 mb-1.5"
										>
											Full Name <span className="text-brand_secondary">*</span>
										</label>
										<Input
											id="join-name"
											type="text"
											autoComplete="name"
											required
											value={name}
											onChange={(e) => setName(e.target.value)}
											placeholder="e.g. Ram Adhikari"
											className="h-11 text-base border-stone-300"
										/>
									</div>

									<div>
										<label
											htmlFor="join-contact"
											className="block text-sm font-medium text-stone-700 mb-1.5"
										>
											Phone or Email <span className="text-brand_secondary">*</span>
										</label>
										<Input
											id="join-contact"
											type="text"
											required
											value={contact}
											onChange={(e) => setContact(e.target.value)}
											placeholder="e.g. 98765432 or name@email.com"
											className="h-11 text-base border-stone-300"
										/>
									</div>

									<div>
										<span className="block text-sm font-medium text-stone-700 mb-1.5">
											How many people watching?
										</span>
										<div className="inline-flex items-center border border-stone-300 rounded-lg overflow-hidden bg-white">
											<button
												type="button"
												onClick={() => setAttendeeCount((c) => Math.max(1, c - 1))}
												className="h-11 w-11 flex items-center justify-center text-stone-700 hover:bg-stone-100 transition-colors"
												aria-label="Decrease viewers"
											>
												<Minus className="w-4 h-4" />
											</button>
											<span className="w-12 text-center text-base font-semibold text-stone-900 tabular-nums">
												{attendeeCount}
											</span>
											<button
												type="button"
												onClick={() => setAttendeeCount((c) => Math.min(20, c + 1))}
												className="h-11 w-11 flex items-center justify-center text-stone-700 hover:bg-stone-100 transition-colors"
												aria-label="Increase viewers"
											>
												<Plus className="w-4 h-4" />
											</button>
										</div>
									</div>

									<Button
										type="submit"
										disabled={submitting}
										className="w-full h-12 bg-brand_secondary hover:bg-red-800 text-white text-base font-semibold mt-2 gap-2"
									>
										{submitting ? (
											<>
												<Loader2 className="w-4 h-4 animate-spin" />
												Joining…
											</>
										) : (
											<>
												<ExternalLink className="w-4 h-4" />
												Check In &amp; Join {platformLabel}
											</>
										)}
									</Button>
								</form>
							)}
						</>
					) : null}
				</div>
			</div>
		</div>
	);
}
