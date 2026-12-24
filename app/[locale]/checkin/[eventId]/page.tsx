"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import Link from "next/link";
import {
	Calendar,
	CheckCircle2,
	Clock,
	Loader2,
	MapPin,
	Minus,
	Plus,
	AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface EventSummary {
	_id: string;
	eventname: string;
	eventdate?: string;
	eventtime?: string;
	eventvenue?: string;
	eventMode?: string;
}

interface LookupResponse {
	event: EventSummary;
	isActive: boolean;
	isPaid: boolean;
	validCode: boolean;
	selfCheckInAllowed: boolean;
}

interface CheckInSuccess {
	name: string;
	attendeeCount: number;
	checkInTime?: string;
	alreadyCheckedIn?: boolean;
	isMember?: boolean;
}

export default function VenueSelfCheckInPage() {
	const params = useParams();
	const searchParams = useSearchParams();
	const locale = useLocale();
	const eventId = params.eventId as string;
	const code = searchParams.get("code") || "";

	const [loading, setLoading] = useState(true);
	const [lookup, setLookup] = useState<LookupResponse | null>(null);
	const [loadError, setLoadError] = useState<string>("");

	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [email, setEmail] = useState("");
	const [attendeeCount, setAttendeeCount] = useState(1);

	const [submitting, setSubmitting] = useState(false);
	const [submitError, setSubmitError] = useState("");
	const [result, setResult] = useState<CheckInSuccess | null>(null);

	const loadEvent = useCallback(async () => {
		if (!eventId) return;
		setLoading(true);
		setLoadError("");
		try {
			const res = await fetch(
				`/api/attendance/self-checkin?eventId=${encodeURIComponent(eventId)}&code=${encodeURIComponent(code)}`,
				{ cache: "no-store" }
			);
			const data = await res.json();
			if (!res.ok) {
				setLoadError(data.error || "Unable to load event check-in.");
				return;
			}
			setLookup(data);
		} catch {
			setLoadError("Network error while loading event details.");
		} finally {
			setLoading(false);
		}
	}, [eventId, code]);

	useEffect(() => {
		loadEvent();
	}, [loadEvent]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmitError("");

		if (name.trim().length < 2) {
			setSubmitError("Please enter your full name.");
			return;
		}
		if (phone.trim().length < 6) {
			setSubmitError("Please enter a valid phone number.");
			return;
		}

		setSubmitting(true);
		try {
			const res = await fetch("/api/attendance/self-checkin", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					eventId,
					code,
					name: name.trim(),
					phone: phone.trim(),
					email: email.trim() || undefined,
					attendeeCount,
				}),
			});
			const data = await res.json();

			if (res.ok) {
				setResult({
					name: data.attendance?.memberName || name.trim(),
					attendeeCount: data.attendance?.attendeeCount || attendeeCount,
					checkInTime: data.attendance?.checkInTime,
					isMember: data.attendance?.attendeeType === "member",
				});
			} else if (res.status === 409) {
				setResult({
					name: data.member?.fullName || name.trim(),
					attendeeCount: data.member?.attendeeCount || attendeeCount,
					checkInTime: data.checkInTime,
					alreadyCheckedIn: true,
				});
			} else {
				setSubmitError(data.error || "Could not complete check-in. Please ask a volunteer.");
			}
		} catch {
			setSubmitError("Network error while checking in. Please try again.");
		} finally {
			setSubmitting(false);
		}
	};

	const formattedDate = lookup?.event?.eventdate
		? new Date(lookup.event.eventdate).toLocaleDateString("en-GB", {
				weekday: "short",
				day: "numeric",
				month: "short",
				year: "numeric",
			})
		: "";

	return (
		<div className="min-h-screen bg-stone-50/70 py-8 px-4 sm:py-12">
			<div className="max-w-lg mx-auto">
				{/* Brand Header */}
				<div className="text-center mb-6">
					<p className="text-sm font-medium text-stone-600 tracking-wide uppercase">
						Pashupatinath Norway Temple
					</p>
					<div className="w-12 h-0.5 bg-amber-500/80 mx-auto mt-2.5 mb-3" />
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						Event Check-In
					</h1>
				</div>

				<div className="bg-white border border-stone-200 rounded-xl shadow-sm p-6 sm:p-8">
					{loading ? (
						<div className="py-12 flex flex-col items-center gap-3 text-stone-600">
							<Loader2 className="w-7 h-7 animate-spin text-brand_secondary" />
							<p className="text-sm">Loading event check-in…</p>
						</div>
					) : loadError || !lookup ? (
						<div className="py-6 text-center space-y-4">
							<AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
							<p className="text-base text-stone-800 font-medium">
								{loadError || "Event not found."}
							</p>
							<Link
								href={`/${locale}/events`}
								className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-stone-800 text-white text-base font-medium hover:bg-stone-900 transition-colors"
							>
								View Events
							</Link>
						</div>
					) : (
						<>
							{/* Event Summary */}
							<div className="pb-5 mb-6 border-b border-stone-200">
								<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
									{lookup.event.eventname}
								</h2>
								<div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-sm text-stone-600">
									{formattedDate && (
										<span className="inline-flex items-center gap-1.5 tabular-nums">
											<Calendar className="w-4 h-4 text-stone-400" />
											{formattedDate}
										</span>
									)}
									{lookup.event.eventtime && (
										<span className="inline-flex items-center gap-1.5 tabular-nums">
											<Clock className="w-4 h-4 text-stone-400" />
											{lookup.event.eventtime}
										</span>
									)}
									{lookup.event.eventvenue && (
										<span className="inline-flex items-center gap-1.5">
											<MapPin className="w-4 h-4 text-stone-400" />
											{lookup.event.eventvenue}
										</span>
									)}
								</div>
							</div>

							{result ? (
								<div className="text-center space-y-5 py-2">
									<div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
										<CheckCircle2 className="w-9 h-9 text-emerald-700" />
									</div>

									<div>
										<h3 className="text-xl sm:text-2xl font-bold text-stone-900">
											{result.alreadyCheckedIn ? "Already Checked In" : "You're Checked In!"}
										</h3>
										<p className="text-base text-stone-700 mt-1">
											Welcome, <span className="font-semibold">{result.name}</span>
										</p>
										<p className="text-sm text-stone-600 mt-1 tabular-nums">
											{result.attendeeCount}{" "}
											{result.attendeeCount === 1 ? "attendee" : "attendees"}
											{result.checkInTime
												? ` · ${new Date(result.checkInTime).toLocaleTimeString([], {
														hour: "2-digit",
														minute: "2-digit",
													})}`
												: ""}
											{result.isMember ? " · Member" : ""}
										</p>
									</div>

									<p className="text-sm text-stone-500">
										You can show this screen to a volunteer at the entrance if asked.
									</p>

									{!result.isMember && (
										<div className="pt-4 border-t border-stone-200 space-y-2.5">
											<p className="text-sm text-stone-600">
												Would you like faster check-in and member updates for future temple events?
											</p>
											<Link
												href={`/${locale}/membership`}
												className="inline-flex items-center justify-center h-11 px-5 rounded-lg border border-stone-300 bg-white text-stone-900 text-sm font-medium hover:bg-stone-100 transition-colors"
											>
												Learn About Membership
											</Link>
										</div>
									)}
								</div>
							) : !lookup.validCode ? (
								<div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 space-y-2">
									<p className="font-semibold">Invalid or expired check-in QR code.</p>
									<p>Please scan the latest check-in QR poster displayed at the temple entrance or ask a volunteer to check you in.</p>
								</div>
							) : lookup.isPaid ? (
								<div className="p-4 rounded-lg bg-amber-50 border border-amber-200/80 text-sm text-amber-900 space-y-3">
									<p className="font-semibold">Ticketed Event Check-In</p>
									<p>
										This is a paid event. Please show the QR pass from your confirmation email to a volunteer at the entrance, or register first below.
									</p>
									<Link
										href={`/${locale}/register?eventId=${encodeURIComponent(lookup.event._id)}`}
										className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-brand_secondary text-white text-base font-medium hover:bg-red-800 transition-colors"
									>
										Register for Event
									</Link>
								</div>
							) : !lookup.isActive ? (
								<div className="p-4 rounded-lg bg-amber-50 border border-amber-200/80 text-sm text-amber-900 space-y-2">
									<p className="font-semibold">Check-In Is Currently Paused</p>
									<p>Self check-in has not opened yet or has closed for this event. Please speak with a volunteer at the venue.</p>
								</div>
							) : (
								<form onSubmit={handleSubmit} className="space-y-4">
									<p className="text-sm text-stone-600">
										Enter your name and phone number to mark your attendance immediately. No login required.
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
											htmlFor="checkin-name"
											className="block text-sm font-medium text-stone-700 mb-1.5"
										>
											Full Name <span className="text-brand_secondary">*</span>
										</label>
										<Input
											id="checkin-name"
											type="text"
											autoComplete="name"
											required
											value={name}
											onChange={(e) => setName(e.target.value)}
											placeholder="e.g. Sita Sharma"
											className="h-11 text-base border-stone-300"
										/>
									</div>

									<div>
										<label
											htmlFor="checkin-phone"
											className="block text-sm font-medium text-stone-700 mb-1.5"
										>
											Phone Number <span className="text-brand_secondary">*</span>
										</label>
										<Input
											id="checkin-phone"
											type="tel"
											autoComplete="tel"
											required
											value={phone}
											onChange={(e) => setPhone(e.target.value)}
											placeholder="e.g. 98765432 or +47 98765432"
											className="h-11 text-base border-stone-300 tabular-nums"
										/>
									</div>

									<div>
										<label
											htmlFor="checkin-email"
											className="block text-sm font-medium text-stone-700 mb-1.5"
										>
											Email <span className="text-stone-400 font-normal">(optional)</span>
										</label>
										<Input
											id="checkin-email"
											type="email"
											autoComplete="email"
											value={email}
											onChange={(e) => setEmail(e.target.value)}
											placeholder="Helps link your member account if you have one"
											className="h-11 text-base border-stone-300"
										/>
									</div>

									<div>
										<span className="block text-sm font-medium text-stone-700 mb-1.5">
											Number of People (including you)
										</span>
										<div className="inline-flex items-center border border-stone-300 rounded-lg overflow-hidden bg-white">
											<button
												type="button"
												onClick={() => setAttendeeCount((c) => Math.max(1, c - 1))}
												className="h-11 w-11 flex items-center justify-center text-stone-700 hover:bg-stone-100 transition-colors"
												aria-label="Decrease attendees"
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
												aria-label="Increase attendees"
											>
												<Plus className="w-4 h-4" />
											</button>
										</div>
									</div>

									<Button
										type="submit"
										disabled={submitting}
										className="w-full h-12 bg-brand_secondary hover:bg-red-800 text-white text-base font-semibold mt-2"
									>
										{submitting ? (
											<span className="inline-flex items-center gap-2">
												<Loader2 className="w-4 h-4 animate-spin" />
												Checking In…
											</span>
										) : (
											"Check In Now"
										)}
									</Button>

									<p className="text-center text-sm text-stone-500 pt-2">
										Already received a QR pass by email? Show it to a volunteer at the desk to scan.
									</p>
								</form>
							)}
						</>
					)}
				</div>
			</div>
		</div>
	);
}
