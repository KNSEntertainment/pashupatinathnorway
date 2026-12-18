"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Calendar, Gift, Mail, Phone, RefreshCw, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface BirthdayMember {
	_id: string;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	phone: string;
	profilePhoto?: string;
	membershipType: string;
	birthDate: string;
	daysUntilBirthday: number;
	age: number;
	fullName: string;
	birthdayWishSent: boolean;
	lastBirthdayEmailYear?: number | null;
	lastBirthdayEmailSentAt?: string | null;
}

function getDaysLabel(days: number): string {
	if (days === 0) return "Today";
	if (days === 1) return "Tomorrow";
	return `In ${days} days`;
}

function getDaysBadgeClass(days: number): string {
	if (days === 0) return "bg-brand_secondary text-white border border-brand_secondary";
	if (days === 1) return "bg-amber-50 text-amber-900 border border-amber-200";
	if (days <= 7) return "bg-amber-50/60 text-amber-900 border border-amber-200/80";
	return "bg-stone-100 text-stone-700 border border-stone-200";
}

function formatUpcomingBirthdayDate(
	birthDateIso: string,
	daysUntilBirthday: number,
	referenceDateIso?: string | null,
): string {
	// Prefer adding daysUntilBirthday to the server's Europe/Oslo reference date
	// so weekday and month/day match Oslo time regardless of browser timezone.
	if (referenceDateIso && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateIso)) {
		const [refYear, refMonth, refDay] = referenceDateIso.split("-").map(Number);
		const upcoming = new Date(Date.UTC(refYear, refMonth - 1, refDay + daysUntilBirthday));
		return upcoming.toLocaleDateString("en-GB", {
			weekday: "short",
			day: "numeric",
			month: "short",
			timeZone: "UTC",
		});
	}

	// Fallback: format month and day directly from YYYY-MM-DD without timezone shifts.
	if (/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) {
		const [year, month, day] = birthDateIso.split("-").map(Number);
		const safeDate = new Date(Date.UTC(year, month - 1, day));
		return safeDate.toLocaleDateString("en-GB", {
			day: "numeric",
			month: "short",
			timeZone: "UTC",
		});
	}

	return birthDateIso;
}

export default function UpcomingBirthdays() {
	const [birthdays, setBirthdays] = useState<BirthdayMember[]>([]);
	const [referenceDate, setReferenceDate] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const fetchBirthdays = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch("/api/membership/upcoming-birthdays");
			if (!res.ok) {
				throw new Error(`Error ${res.status}: ${res.statusText}`);
			}
			const result = await res.json();
			setBirthdays(Array.isArray(result?.data) ? result.data : []);
			setReferenceDate(typeof result?.date === "string" ? result.date : null);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load upcoming birthdays");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchBirthdays();
	}, [fetchBirthdays]);

	if (loading) {
		return (
			<div className="flex items-center justify-center py-12">
				<UniversalLoader text="Loading upcoming birthdays..." />
			</div>
		);
	}

	if (error) {
		return (
			<div className="bg-white border border-red-200 rounded-lg shadow-sm p-6 sm:p-8 text-center">
				<Calendar className="w-10 h-10 mx-auto mb-3 text-red-400" />
				<p className="text-base font-medium text-stone-900">Unable to load birthdays</p>
				<p className="mt-1 text-sm text-red-600">{error}</p>
				<Button
					variant="outline"
					size="sm"
					onClick={fetchBirthdays}
					className="mt-4 h-9 border-stone-200 text-stone-700 hover:bg-stone-50"
				>
					<RefreshCw className="w-4 h-4 mr-2" />
					Retry
				</Button>
			</div>
		);
	}

	const todayCount = birthdays.filter((m) => m.daysUntilBirthday === 0).length;
	const weekCount = birthdays.filter((m) => m.daysUntilBirthday >= 0 && m.daysUntilBirthday <= 7).length;

	return (
		<section className="bg-white border border-stone-200 rounded-lg shadow-sm overflow-hidden">
			{/* Header */}
			<div className="px-5 py-4 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
				<div className="min-w-0">
					<h2 className="text-base font-semibold text-stone-900 flex items-center gap-2">
						<Gift className="w-4 h-4 text-brand_secondary shrink-0" />
						Next 30 Days
					</h2>
					<p className="mt-0.5 text-sm text-stone-500 tabular-nums">
						{birthdays.length} {birthdays.length === 1 ? "member" : "members"}
						{todayCount > 0 ? ` · ${todayCount} today` : ""}
						{weekCount > 0 ? ` · ${weekCount} within 7 days` : ""}
					</p>
				</div>

				<Button
					variant="outline"
					size="sm"
					onClick={fetchBirthdays}
					className="w-fit h-9 border-stone-200 text-stone-700 hover:bg-stone-50"
				>
					<RefreshCw className="w-4 h-4 mr-2 text-stone-500" />
					Refresh
				</Button>
			</div>

			{birthdays.length === 0 ? (
				<div className="text-center py-12 px-6">
					<Calendar className="w-10 h-10 mx-auto mb-3 text-stone-300" />
					<p className="text-base font-medium text-stone-900">No upcoming birthdays</p>
					<p className="mt-1 text-sm text-stone-500">
						No approved members have birthdays in the next 30 days.
					</p>
				</div>
			) : (
				<ul className="divide-y divide-stone-100">
					{birthdays.map((member) => {
						const birthdayLabel = formatUpcomingBirthdayDate(
							member.birthDate,
							member.daysUntilBirthday,
							referenceDate,
						);

						return (
							<li
								key={member._id}
								className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
							>
								{/* Member Info */}
								<div className="flex items-center gap-3.5 min-w-0">
									{member.profilePhoto ? (
										<Image
											src={member.profilePhoto}
											alt={member.fullName}
											width={44}
											height={44}
											className="w-11 h-11 rounded-full object-cover border border-stone-200 shrink-0"
										/>
									) : (
										<div className="w-11 h-11 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center shrink-0">
											<User className="w-5 h-5 text-stone-400" />
										</div>
									)}

									<div className="min-w-0">
										<p className="text-base font-semibold text-stone-900 truncate">
											{member.fullName}
										</p>
										<div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-500">
											<span className="capitalize text-stone-600">
												{member.membershipType}
											</span>
											{member.email && (
												<>
													<span aria-hidden="true" className="text-stone-300">
														·
													</span>
													<span className="inline-flex items-center gap-1 min-w-0 break-all">
														<Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" />
														{member.email}
													</span>
												</>
											)}
											{member.phone && (
												<>
													<span aria-hidden="true" className="text-stone-300">
														·
													</span>
													<span className="inline-flex items-center gap-1 tabular-nums">
														<Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
														{member.phone}
													</span>
												</>
											)}
										</div>
									</div>
								</div>

								{/* Birthday Date & Countdown */}
								<div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pl-[58px] sm:pl-0">
									<span className="inline-flex items-center gap-1.5 text-base font-semibold text-stone-900 tabular-nums">
										<Calendar className="w-4 h-4 text-stone-400" />
										{birthdayLabel}
									</span>
									<span
										className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium tabular-nums ${getDaysBadgeClass(
											member.daysUntilBirthday,
										)}`}
									>
										{getDaysLabel(member.daysUntilBirthday)}
									</span>
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
