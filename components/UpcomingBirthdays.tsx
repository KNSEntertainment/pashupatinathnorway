"use client";

import React, { useState } from "react";
import useFetchData from "@/hooks/useFetchData";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, CheckCircle2, Clock, Gift, Loader2, Mail, Phone, User, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Image from "next/image";
import { getMembershipTypeBadgeClass } from "@/lib/membership";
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

export default function UpcomingBirthdays() {
	const { data: birthdays, error, loading, mutate } = useFetchData("/api/membership/upcoming-birthdays", "data");
	const { toast } = useToast();
	const [sendingMemberId, setSendingMemberId] = useState<string | null>(null);

	const getDaysText = (days: number) => {
		if (days === 0) return "Today";
		if (days === 1) return "Tomorrow";
		return `In ${days} days`;
	};

	const getDaysColor = (days: number) => {
		if (days === 0) return "bg-red-500 text-white";
		if (days === 1) return "bg-orange-500 text-white";
		if (days <= 3) return "bg-brand_primary text-white";
		return "bg-blue-500 text-white";
	};

	const formatSentDate = (sentAt?: string | null) => {
		if (!sentAt) return null;
		const parsed = new Date(sentAt);
		if (isNaN(parsed.getTime())) return null;
		return parsed.toLocaleString("en-NO", {
			timeZone: "Europe/Oslo",
			dateStyle: "short",
			timeStyle: "short",
		});
	};

	const sendBirthdayEmail = async (member: BirthdayMember) => {
		setSendingMemberId(member._id);
		try {
			const response = await fetch("/api/email/birthday-wish", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					memberId: member._id,
					name: member.fullName,
					email: member.email,
					age: member.age,
				}),
			});

			if (response.ok) {
				toast({
					title: "Birthday Email Sent",
					description: `Birthday wish sent to ${member.fullName}`,
				});
				mutate();
			} else {
				const errorData = await response.json();
				throw new Error(errorData.error || "Failed to send birthday email");
			}
		} catch (error) {
			console.error("Birthday email error:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to send birthday email. Please try again.",
				variant: "destructive",
			});
		} finally {
			setSendingMemberId(null);
		}
	};

	if (loading) {
		return (
			<div className="flex items-center justify-center py-8">
				<UniversalLoader text="Loading upcoming birthdays..." />
			</div>
		);
	}

	if (error) {
		return (
			<Card className="border-red-200">
				<CardContent className="pt-6">
					<div className="text-center text-red-600">
						<Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
						<p>Error loading birthdays: {error}</p>
						<Button variant="outline" size="sm" onClick={() => mutate()} className="mt-2">
							<RefreshCw className="w-4 h-4 mr-2" />
							Retry
						</Button>
					</div>
				</CardContent>
			</Card>
		);
	}

	if (!birthdays || birthdays.length === 0) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<Gift className="w-5 h-5" />
						Upcoming Birthdays (Next 30 Days)
					</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="text-center py-8 text-gray-500">
						<Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
						<p>No upcoming birthdays in the next 30 days</p>
					</div>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center justify-between">
					<div className="flex items-center gap-2">
						<Gift className="w-5 h-5" />
						Upcoming Birthdays (Next 30 Days)
					</div>
					<Badge variant="secondary">{birthdays.length} members</Badge>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="space-y-4">
					{birthdays.map((member: BirthdayMember) => {
						const sentDateLabel = formatSentDate(member.lastBirthdayEmailSentAt);
						const isSending = sendingMemberId === member._id;
						return (
							<div key={member._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg hover:bg-gray-50 transition-colors">
								<div className="flex items-center gap-4">
									{member.profilePhoto ? (
										<Image src={member.profilePhoto} alt={member.fullName} width={48} height={48} className="w-12 h-12 rounded-full object-cover border-2 border-gray-200" />
									) : (
										<div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
											<User className="w-6 h-6 text-gray-500" />
										</div>
									)}

									<div>
										<h4 className="font-semibold text-gray-900">{member.fullName}</h4>
										<div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 mt-0.5">
											<Badge variant="outline" className={`capitalize ${getMembershipTypeBadgeClass(member.membershipType)}`}>
												{member.membershipType}
											</Badge>
											{/* <span className="text-xs text-gray-500">Turns {member.age}</span> */}
										</div>
										<div className="flex flex-wrap items-center gap-4 mt-1 text-xs text-gray-500">
											<div className="flex items-center gap-1">
												<Mail className="w-3 h-3" />
												{member.email}
											</div>
											<div className="flex items-center gap-1">
												<Phone className="w-3 h-3" />
												{member.phone}
											</div>
										</div>
									</div>
								</div>

								{/* <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
									<Badge className={getDaysColor(member.daysUntilBirthday)}>{getDaysText(member.daysUntilBirthday)}</Badge>
									{member.birthdayWishSent ? (
										<Badge variant="outline" title={sentDateLabel ? `Sent on ${sentDateLabel}` : "Birthday wish email sent"} className="border-emerald-300 bg-emerald-50 text-emerald-800 flex items-center gap-1">
											<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
											{sentDateLabel ? `Wish Sent (${sentDateLabel})` : "Wish Sent"}
										</Badge>
									) : (
										<Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 flex items-center gap-1">
											<Clock className="w-3.5 h-3.5 text-amber-600" />
											Wish Not Sent
										</Badge>
									)}
									{member.daysUntilBirthday === 0 && (
										<Button size="sm" variant="outline" disabled={isSending} onClick={() => sendBirthdayEmail(member)} className="flex items-center gap-2">
											{isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
											{member.birthdayWishSent ? "Resend Wish" : "Send Wish"}
										</Button>
									)}
								</div> */}
							</div>
						);
					})}
				</div>

				<div className="mt-6 pt-4 border-t">
					<Button variant="ghost" size="sm" onClick={() => mutate()} className="flex items-center gap-2">
						<RefreshCw className="w-4 h-4" />
						Refresh
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
