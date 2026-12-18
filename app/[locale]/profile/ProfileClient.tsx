"use client";

import { useSession } from "next-auth/react";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { AlertCircle, Camera, Loader2, Pencil, Upload, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Membership } from "@/types";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { getRoleLabel, isDashboardStaff } from "@/lib/roles";

interface Translations {
	title: string;
	personalInfo: string;
	fullName: string;
	email: string;
	phone: string;
	username: string;
	memberSince: string;
	accountType: string;
	admin: string;
	member: string;
	logout: string;
	editProfile: string;
	membershipDetails: string;
	membershipStatus: string;
	membershipType: string;
	approved: string;
	pending: string;
	blocked: string;
	general: string;
	active: string;
	loading: string;
}

interface Props {
	translations: Translations;
}

export default function ProfileClient({ translations: t }: Props) {
	const { data: session, status } = useSession();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const [membershipData, setMembershipData] = useState<Membership | null>(null);
	const [loading, setLoading] = useState(true);

	const [uploading, setUploading] = useState(false);
	const [profilePhoto, setProfilePhoto] = useState<string>("");
	const [showSizeAlert, setShowSizeAlert] = useState(false);
	const [alertFileInfo, setAlertFileInfo] = useState<{ name: string; size: number } | null>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const { toast } = useToast();

	useEffect(() => {
		if (status === "unauthenticated") {
			return;
		}

		if (session?.user?.email) {
			fetch(`/api/membership?email=${encodeURIComponent(session.user.email)}&portal=1`)
				.then((res) => res.json())
				.then((data) => {
					if (Array.isArray(data) && data.length > 0) {
						setMembershipData(data[0]);
						if (data[0].profilePhoto) {
							setProfilePhoto(data[0].profilePhoto);
						}
					}
					setLoading(false);
				})
				.catch(() => setLoading(false));
		} else {
			setLoading(false);
		}

		const loadingTimeout = setTimeout(() => {
			setLoading(false);
		}, 5000);

		return () => clearTimeout(loadingTimeout);
	}, [status, session?.user?.email]);

	const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		if (!file.type.startsWith("image/")) {
			toast({
				title: "Invalid file",
				description: "Please select an image file (JPG or PNG).",
				variant: "destructive",
			});
			return;
		}

		const maxSize = 300 * 1024;
		if (file.size > maxSize) {
			setAlertFileInfo({ name: file.name, size: Math.round(file.size / 1024) });
			setShowSizeAlert(true);
			if (fileInputRef.current) {
				fileInputRef.current.value = "";
			}
			return;
		}

		setUploading(true);
		try {
			const formData = new FormData();
			formData.append("photo", file);

			const response = await fetch("/api/users/profile-photo", {
				method: "POST",
				body: formData,
			});

			const data = await response.json();
			if (!response.ok) {
				throw new Error(data.error || "Failed to upload photo");
			}

			setProfilePhoto(data.profilePhoto);

			if (session?.user?.email) {
				const membershipResponse = await fetch(
					`/api/membership?email=${encodeURIComponent(session.user.email)}&portal=1`,
				);
				const refreshed = await membershipResponse.json();
				if (Array.isArray(refreshed) && refreshed.length > 0) {
					setMembershipData(refreshed[0]);
				}
			}

			toast({
				title: "Photo updated",
				description: "Your profile photo has been updated.",
			});
		} catch (error: unknown) {
			toast({
				title: "Upload failed",
				description: error instanceof Error ? error.message : "Failed to upload photo",
				variant: "destructive",
			});
		} finally {
			setUploading(false);
			if (fileInputRef.current) {
				fileInputRef.current.value = "";
			}
		}
	};

	if (status === "loading" || loading) {
		return (
			<div className="min-h-[50vh] flex items-center justify-center">
				<UniversalLoader />
			</div>
		);
	}

	if (!session) {
		return null;
	}

	const displayName =
		(membershipData &&
			[membershipData.firstName, membershipData.middleName, membershipData.lastName]
				.filter(Boolean)
				.join(" ")) ||
		session.user.fullName ||
		session.user.name ||
		session.user.email ||
		"Member";

	const roleText =
		session.user.role === "admin"
			? t.admin
			: isDashboardStaff(session.user.role)
				? getRoleLabel(session.user.role)
				: t.member;

	const phoneValue = membershipData?.phone || session.user.phone || "";

	const formattedAddress = membershipData?.address
		? [
				membershipData.address,
				[membershipData.postalCode, membershipData.city].filter(Boolean).join(" "),
				membershipData.bydel,
				membershipData.kommune,
			]
				.filter(Boolean)
				.join(", ")
		: "";

	const formatDate = (date: string) => {
		return new Date(date).toLocaleDateString("en-GB", {
			year: "numeric",
			month: "long",
			day: "numeric",
		});
	};

	const renderStatusBadge = (memberStatus: string) => {
		switch (memberStatus) {
			case "approved":
				return (
					<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-sm font-medium text-emerald-800">
						<span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
						{t.approved}
					</span>
				);
			case "blocked":
				return (
					<span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-sm font-medium text-red-800">
						<span className="w-1.5 h-1.5 rounded-full bg-red-600" />
						{t.blocked}
					</span>
				);
			case "pending":
				return (
					<span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-sm font-medium text-amber-900">
						<span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
						{t.pending}
					</span>
				);
			default:
				return (
					<span className="inline-flex items-center rounded-full bg-stone-100 border border-stone-200 px-2.5 py-0.5 text-sm font-medium text-stone-700 capitalize">
						{memberStatus}
					</span>
				);
		}
	};

	return (
		<div className="max-w-4xl space-y-6">
			{/* Page Header */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
						{t.title}
					</h1>
					<p className="mt-1 text-sm text-stone-500">
						{roleText}
						{membershipData?.membershipType ? ` · ${membershipData.membershipType}` : ""}
						{membershipData?.membershipId ? (
							<>
								{" · "}
								<span className="tabular-nums">ID {membershipData.membershipId}</span>
							</>
						) : null}
					</p>
				</div>

				<Button
					asChild
					variant="outline"
					className="w-fit h-10 border-stone-200 bg-white text-stone-700 hover:bg-stone-50 hover:text-stone-900"
				>
					<Link href={`/${locale}/profile/update`}>
						<Pencil className="w-4 h-4 mr-2 text-stone-500" />
						{t.editProfile}
					</Link>
				</Button>
			</div>

			{/* Identity & Photo Row */}
			<section className="bg-white border border-stone-200 rounded-lg shadow-sm p-5 sm:p-6">
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
					<div className="flex items-center gap-4 min-w-0">
						<div className="relative w-20 h-20 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center shrink-0 overflow-hidden group">
							{profilePhoto ? (
								<Image
									src={profilePhoto}
									alt={displayName}
									width={80}
									height={80}
									className="w-full h-full object-cover"
								/>
							) : (
								<User className="w-9 h-9 text-stone-400" />
							)}
							<button
								type="button"
								onClick={() => fileInputRef.current?.click()}
								disabled={uploading}
								aria-label="Change profile photo"
								className="absolute inset-0 bg-stone-900/50 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity disabled:cursor-not-allowed"
							>
								{uploading ? (
									<Loader2 className="w-5 h-5 text-white animate-spin" />
								) : (
									<Camera className="w-5 h-5 text-white" />
								)}
							</button>
							<input
								ref={fileInputRef}
								type="file"
								accept="image/*"
								onChange={handlePhotoUpload}
								className="hidden"
							/>
						</div>

						<div className="min-w-0">
							<h2 className="text-lg sm:text-xl font-semibold text-stone-900 truncate">
								{displayName}
							</h2>
							<p className="text-sm text-stone-500 truncate mt-0.5">
								{session.user.email}
							</p>
							{membershipData?.membershipStatus && (
								<div className="mt-2">
									{renderStatusBadge(membershipData.membershipStatus)}
								</div>
							)}
						</div>
					</div>

					<div className="flex flex-col sm:items-end gap-1.5 shrink-0">
						<Button
							type="button"
							variant="outline"
							onClick={() => fileInputRef.current?.click()}
							disabled={uploading}
							className="w-fit h-10 border-stone-200 text-stone-700 hover:bg-stone-50 hover:text-stone-900"
						>
							{uploading ? (
								<Loader2 className="w-4 h-4 mr-2 animate-spin" />
							) : (
								<Upload className="w-4 h-4 mr-2 text-stone-500" />
							)}
							{uploading ? "Uploading..." : "Change photo"}
						</Button>
						<p className="text-sm text-stone-500">JPG or PNG, max 300 KB</p>
					</div>
				</div>
			</section>

			{/* Personal Information */}
			<section className="bg-white border border-stone-200 rounded-lg shadow-sm overflow-hidden">
				<div className="px-5 sm:px-6 py-4 border-b border-stone-200">
					<h2 className="text-base font-semibold text-stone-900">{t.personalInfo}</h2>
				</div>
				<dl className="divide-y divide-stone-100">
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
						<dt className="text-sm font-medium text-stone-500">{t.fullName}</dt>
						<dd className="sm:col-span-2 text-base text-stone-900">{displayName}</dd>
					</div>
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
						<dt className="text-sm font-medium text-stone-500">{t.email}</dt>
						<dd className="sm:col-span-2 text-base text-stone-900 break-words">
							{session.user.email}
						</dd>
					</div>
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
						<dt className="text-sm font-medium text-stone-500">{t.phone}</dt>
						<dd className="sm:col-span-2 text-base text-stone-900 tabular-nums">
							{phoneValue || <span className="text-stone-400">Not provided</span>}
						</dd>
					</div>
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
						<dt className="text-sm font-medium text-stone-500">Address</dt>
						<dd className="sm:col-span-2 text-base text-stone-900">
							{formattedAddress || <span className="text-stone-400">Not provided</span>}
						</dd>
					</div>
				</dl>
			</section>

			{/* Membership Details */}
			{membershipData && (
				<section className="bg-white border border-stone-200 rounded-lg shadow-sm overflow-hidden">
					<div className="px-5 sm:px-6 py-4 border-b border-stone-200">
						<h2 className="text-base font-semibold text-stone-900">{t.membershipDetails}</h2>
					</div>
					<dl className="divide-y divide-stone-100">
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4 sm:items-center">
							<dt className="text-sm font-medium text-stone-500">{t.membershipStatus}</dt>
							<dd className="sm:col-span-2">
								{renderStatusBadge(membershipData.membershipStatus)}
							</dd>
						</div>
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
							<dt className="text-sm font-medium text-stone-500">{t.membershipType}</dt>
							<dd className="sm:col-span-2 text-base text-stone-900 capitalize">
								{membershipData.membershipType}
							</dd>
						</div>
						{membershipData.membershipId && (
							<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
								<dt className="text-sm font-medium text-stone-500">Member ID</dt>
								<dd className="sm:col-span-2 text-base text-stone-900 tabular-nums">
									{membershipData.membershipId}
								</dd>
							</div>
						)}
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-4">
							<dt className="text-sm font-medium text-stone-500">{t.memberSince}</dt>
							<dd className="sm:col-span-2 text-base text-stone-900 tabular-nums">
								{formatDate(membershipData.createdAt)}
							</dd>
						</div>
					</dl>
				</section>
			)}

			{/* File Size Alert Dialog */}
			<AlertDialog open={showSizeAlert} onOpenChange={setShowSizeAlert}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="flex items-center gap-2 text-stone-900">
							<AlertCircle className="w-5 h-5 text-red-600" />
							Image is too large
						</AlertDialogTitle>
						<AlertDialogDescription asChild>
							<div className="space-y-3 pt-2 text-sm text-stone-600">
								{alertFileInfo && (
									<>
										<p>
											<span className="font-medium text-stone-900">{alertFileInfo.name}</span>{" "}
											is{" "}
											<span className="font-semibold text-red-600 tabular-nums">
												{alertFileInfo.size} KB
											</span>
											. The maximum allowed size is{" "}
											<span className="font-semibold text-stone-900 tabular-nums">
												300 KB
											</span>
											.
										</p>
										<div className="rounded-md bg-stone-50 border border-stone-200 p-3 space-y-1">
											<p className="font-medium text-stone-900">How to reduce file size</p>
											<ul className="list-disc ml-4 space-y-1">
												<li>
													Compress it with{" "}
													<a
														href="https://tinypng.com"
														target="_blank"
														rel="noopener noreferrer"
														className="underline text-stone-900 hover:text-brand_secondary"
													>
														TinyPNG
													</a>
												</li>
												<li>Convert the image to JPG format before uploading</li>
											</ul>
										</div>
									</>
								)}
							</div>
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogAction
							onClick={() => setShowSizeAlert(false)}
							className="bg-brand_secondary hover:bg-brand_secondary/90 text-white"
						>
							Got it
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
