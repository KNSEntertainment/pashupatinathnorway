"use client";
import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useActiveMenu } from "@/context/ActiveMenuContext";
import { Send, Users, Mail, MessageSquare, Search, CheckCircle, Clock, AlertCircle, XCircle, Upload, FileText, X, Eye, ShieldCheck, Sparkles } from "lucide-react";
import {
	CHILD_AGE_CATEGORIES,
	CHILD_AGE_CATEGORY_CONFIG,
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
	OSLO_VERIFICATION_CONFIG,
} from "@/lib/membership";
import { formatBroadcastGroupLabels } from "@/lib/broadcastFilters";

export default function BroadcastPage() {
	const { setActiveMenu } = useActiveMenu();
	const params = useParams();
	const locale = params?.locale || "en";
	// const { data: session } = useSession();
	const [activeTab, setActiveTab] = useState("create");
	const [broadcasts, setBroadcasts] = useState([]);
	const [dailyQuota, setDailyQuota] = useState(null);
	const [loading, setLoading] = useState(false);
	const [matchingCount, setMatchingCount] = useState(null);
	const [loadingCount, setLoadingCount] = useState(false);
	const [searchResults, setSearchResults] = useState([]);
	const [selectedRecipients, setSelectedRecipients] = useState([]);
	const [searchQuery, setSearchQuery] = useState("");

	// Form state
	const [formData, setFormData] = useState({
		subject: "",
		content: "",
		sendingMethod: "email",
		recipientType: "all",
		recipientGroups: [],
		recipientChildCategories: [],
		recipientBrregStatuses: [],
		scheduledFor: undefined,
		attachment: null,
		attachmentName: null,
	});

	const [uploadingFile, setUploadingFile] = useState(false);

	useEffect(() => {
		setActiveMenu("broadcast");
		fetchBroadcasts();
	}, [setActiveMenu]);

	useEffect(() => {
		if (formData.recipientType !== "group") {
			setMatchingCount(null);
			return;
		}
		if (
			formData.recipientGroups.length === 0 &&
			formData.recipientChildCategories.length === 0 &&
			formData.recipientBrregStatuses.length === 0
		) {
			setMatchingCount(0);
			return;
		}

		const controller = new AbortController();
		const fetchPreviewCount = async () => {
			try {
				setLoadingCount(true);
				const qs = new URLSearchParams({
					preview: "1",
					recipientGroups: formData.recipientGroups.join(","),
					recipientChildCategories: formData.recipientChildCategories.join(","),
					recipientBrregStatuses: formData.recipientBrregStatuses.join(","),
				});
				const res = await fetch(`/api/broadcast?${qs.toString()}`, { signal: controller.signal });
				if (res.ok) {
					const data = await res.json();
					setMatchingCount(typeof data.count === "number" ? data.count : 0);
				}
			} catch (err) {
				if (err.name !== "AbortError") {
					console.error("Error fetching matching recipient count:", err);
				}
			} finally {
				if (!controller.signal.aborted) {
					setLoadingCount(false);
				}
			}
		};

		fetchPreviewCount();
		return () => controller.abort();
	}, [
		formData.recipientType,
		formData.recipientGroups,
		formData.recipientChildCategories,
		formData.recipientBrregStatuses,
	]);

	const fetchBroadcasts = async () => {
		try {
			const response = await fetch("/api/broadcast");
			if (response.ok) {
				const data = await response.json();
				setBroadcasts(data.broadcasts || []);
				if (data.dailyQuota) {
					setDailyQuota(data.dailyQuota);
				}
			}
		} catch (error) {
			console.error("Error fetching broadcasts:", error);
		}
	};

	const searchMembers = async (query) => {
		if (!query.trim()) {
			setSearchResults([]);
			return;
		}

		try {
			setLoading(true);
			const response = await fetch(`/api/broadcast/members/search?query=${encodeURIComponent(query)}`);
			if (response.ok) {
				const data = await response.json();
				setSearchResults(data.members);
			}
		} catch (error) {
			console.error("Error searching members:", error);
		} finally {
			setLoading(false);
		}
	};

	const handleRecipientToggle = (member) => {
		setSelectedRecipients((prev) => {
			const exists = prev.find((r) => r._id === member._id);
			if (exists) {
				return prev.filter((r) => r._id !== member._id);
			} else {
				return [...prev, member];
			}
		});
	};

	const handleGroupToggle = (group) => {
		setFormData((prev) => ({
			...prev,
			recipientGroups: prev.recipientGroups.includes(group) ? prev.recipientGroups.filter((g) => g !== group) : [...prev.recipientGroups, group],
		}));
	};

	const handleChildCategoryToggle = (category) => {
		setFormData((prev) => ({
			...prev,
			recipientChildCategories: prev.recipientChildCategories.includes(category)
				? prev.recipientChildCategories.filter((c) => c !== category)
				: [...prev.recipientChildCategories, category],
		}));
	};

	const handleBrregStatusToggle = (status) => {
		setFormData((prev) => ({
			...prev,
			recipientBrregStatuses: prev.recipientBrregStatuses.includes(status)
				? prev.recipientBrregStatuses.filter((s) => s !== status)
				: [...prev.recipientBrregStatuses, status],
		}));
	};

	const handleFileUpload = async (e) => {
		const file = e.target.files[0];
		if (!file) return;

		// Validate file size (1MB max)
		const maxSize = 1 * 1024 * 1024; // 1MB
		if (file.size > maxSize) {
			alert("File size must be 1MB or less");
			return;
		}

		// Validate file type
		const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"];
		if (!allowedTypes.includes(file.type)) {
			alert("Unsupported file type. Please upload images, PDFs, Word documents, or text files.");
			return;
		}

		setUploadingFile(true);
		try {
			const formData = new FormData();
			formData.append("file", file);
			formData.append("folder", "broadcast-attachments");

			const response = await fetch("/api/upload", {
				method: "POST",
				body: formData,
			});

			if (response.ok) {
				const data = await response.json();
				setFormData((prev) => ({
					...prev,
					attachment: data.url,
					attachmentName: file.name,
				}));
			} else {
				const error = await response.json();
				alert(`Error uploading file: ${error.error}`);
			}
		} catch (error) {
			console.error("Error uploading file:", error);
			alert("Failed to upload file");
		} finally {
			setUploadingFile(false);
		}
	};

	const handleRemoveAttachment = () => {
		setFormData((prev) => ({
			...prev,
			attachment: null,
			attachmentName: null,
		}));
	};

	const handleSubmit = async (e) => {
		e.preventDefault();

		if (
			formData.recipientType === "group" &&
			formData.recipientGroups.length === 0 &&
			formData.recipientChildCategories.length === 0 &&
			formData.recipientBrregStatuses.length === 0
		) {
			alert("Please select at least one membership type, child age category, or BRREG verification status.");
			return;
		}

		setLoading(true);

		try {
			const payload = {
				...formData,
				individualRecipients: formData.recipientType === "individual" ? selectedRecipients.map((r) => r._id) : [],
			};

			const response = await fetch("/api/broadcast", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});

			if (response.ok) {
				// Reset form
				setFormData({
					subject: "",
					content: "",
					sendingMethod: "email",
					recipientType: "all",
					recipientGroups: [],
					recipientChildCategories: [],
					recipientBrregStatuses: [],
					scheduledFor: undefined,
					attachment: null,
					attachmentName: null,
				});
				setSelectedRecipients([]);
				setSearchResults([]);
				setSearchQuery("");
				setActiveTab("history");
				fetchBroadcasts();
				alert("Broadcast created successfully!");
			} else {
				const error = await response.json();
				alert(`Error: ${error.error}`);
			}
		} catch (error) {
			console.error("Error creating broadcast:", error);
			alert("Failed to create broadcast");
		} finally {
			setLoading(false);
		}
	};

	const getStatusIcon = (status) => {
		switch (status) {
			case "sent":
				return <CheckCircle className="w-4 h-4 text-green-500" />;
			case "pending":
				return <Clock className="w-4 h-4 text-brand_primary" />;
			case "failed":
				return <XCircle className="w-4 h-4 text-red-500" />;
			default:
				return <AlertCircle className="w-4 h-4 text-gray-500" />;
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between">
				<h1 className="text-3xl font-bold text-gray-900">Broadcast Messages</h1>
				<div className="flex space-x-2">
					<button onClick={() => setActiveTab("create")} className={`px-4 py-2 rounded-lg font-medium transition-colors ${activeTab === "create" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}`}>
						Create Broadcast
					</button>
					<button onClick={() => setActiveTab("history")} className={`px-4 py-2 rounded-lg font-medium transition-colors ${activeTab === "history" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}`}>
						Broadcast History
					</button>
				</div>
			</div>

			{/* Daily Batch Quota Status Card */}
			<div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
				<div className="flex items-center gap-3">
					<div className="p-2.5 bg-blue-600 text-white rounded-lg shadow-sm">
						<ShieldCheck className="w-5 h-5" />
					</div>
					<div>
						<h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
							Resend Free Tier Safe Drip Queue
							<span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 font-medium rounded-full">80 Emails / Day Cap</span>
						</h2>
						<p className="text-xs text-gray-600 mt-0.5">Broadcasts are automatically delivered in batches of up to 80/day, safely reserving 20 daily emails for website OTPs, registrations, and password resets.</p>
					</div>
				</div>
				<div className="flex items-center gap-6 bg-white px-4 py-2 rounded-lg border border-blue-100 shadow-xs text-sm">
					<div>
						<span className="text-xs text-gray-500 block">Sent Today</span>
						<span className="font-bold text-gray-900">{dailyQuota ? `${dailyQuota.sentToday} / ${dailyQuota.dailyLimit}` : "Loading..."}</span>
					</div>
					<div className="h-7 w-px bg-gray-200" />
					<div>
						<span className="text-xs text-gray-500 block">Remaining Today</span>
						<span className={`font-bold ${dailyQuota?.remainingToday === 0 ? "text-amber-600" : "text-green-600"}`}>{dailyQuota ? `${dailyQuota.remainingToday} emails` : "--"}</span>
					</div>
				</div>
			</div>

			{activeTab === "create" && (
				<div className="bg-white rounded-lg shadow-md p-6">
					<form onSubmit={handleSubmit} className="space-y-6">
						{/* Subject */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-2">Subject</label>
							<input type="text" value={formData.subject} onChange={(e) => setFormData((prev) => ({ ...prev, subject: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Enter broadcast subject" required />
						</div>

						{/* Content */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-2">Message Content</label>
							<textarea value={formData.content} onChange={(e) => setFormData((prev) => ({ ...prev, content: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 h-32" placeholder="Enter your message content" required />
						</div>

						{/* File Upload - Only show for message method */}
						{formData.sendingMethod === "message" && (
							<div>
								<label className="block text-sm font-medium text-gray-700 mb-2">Attachment (Optional)</label>
								{!formData.attachment ? (
									<div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-500 transition-colors">
										<input type="file" onChange={handleFileUpload} disabled={uploadingFile} accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.txt" className="hidden" id="file-upload" />
										<label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
											<Upload className="w-8 h-8 text-gray-400 mb-2" />
											<span className="text-sm text-gray-600">{uploadingFile ? "Uploading..." : "Click to upload file"}</span>
											<span className="text-xs text-gray-400 mt-1">Max size: 1MB (Images, PDFs, Word docs, Text files)</span>
										</label>
									</div>
								) : (
									<div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
										<div className="flex items-center space-x-3">
											<FileText className="w-5 h-5 text-blue-500" />
											<div>
												<div className="text-sm font-medium text-gray-900">{formData.attachmentName}</div>
												<div className="text-xs text-gray-500">File uploaded successfully</div>
											</div>
										</div>
										<button type="button" onClick={handleRemoveAttachment} className="text-red-500 hover:text-brand_secondary">
											<X className="w-5 h-5" />
										</button>
									</div>
								)}
							</div>
						)}

						{/* Sending Method */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-2">Sending Method</label>
							<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
								{["email", "sms", "message", "all"].map((method) => (
									<label key={method} className="flex items-center space-x-2 cursor-pointer">
										<input type="radio" name="sendingMethod" value={method} checked={formData.sendingMethod === method} onChange={(e) => setFormData((prev) => ({ ...prev, sendingMethod: e.target.value }))} className="text-blue-600" />
										<span className="capitalize flex items-center">
											{method === "email" && <Mail className="w-4 h-4 mr-1" />}
											{method === "sms" && <MessageSquare className="w-4 h-4 mr-1" />}
											{method === "message" && <Send className="w-4 h-4 mr-1" />}
											{method === "all" && <Users className="w-4 h-4 mr-1" />}
											{method === "all" ? "All Methods" : method}
										</span>
									</label>
								))}
							</div>
						</div>

						{/* Recipient Type */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-2">Recipients</label>
							<div className="space-y-3">
								{["all", "group", "individual", ...(formData.sendingMethod === "email" ? ["subscribers"] : [])].map((type) => (
									<label key={type} className="flex items-center space-x-2 cursor-pointer">
										<input type="radio" name="recipientType" value={type} checked={formData.recipientType === type} onChange={(e) => setFormData((prev) => ({ ...prev, recipientType: e.target.value }))} className="text-blue-600" />
										<span className="capitalize">
											{type === "all" && "All Members"}
											{type === "group" && "Specific Groups"}
											{type === "individual" && "Individual Members"}
											{type === "subscribers" && "Newsletter Subscribers"}
										</span>
									</label>
								))}
							</div>
						</div>

						{/* Group Selection */}
						{formData.recipientType === "group" && (
							<div className="rounded-lg border border-gray-200 bg-gray-50/60 p-4 space-y-4">
								<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
									<div>
										<label className="block text-sm font-medium text-gray-800">Select Target Groups</label>
										<p className="text-xs text-gray-500">Filter by Membership Type, Children Age Category, BRREG Verification Status, or combine them to narrow recipients.</p>
									</div>
									<div className="text-xs font-medium px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-700 self-start sm:self-auto tabular-nums">
										{loadingCount ? "Counting recipients..." : `Matching recipients: ${matchingCount ?? 0}`}
									</div>
								</div>

								<div>
									<span className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Membership Types</span>
									<div className="grid grid-cols-2 md:grid-cols-5 gap-3">
										{MEMBERSHIP_TYPES.map((group) => (
											<label key={group} className="flex items-center space-x-2 cursor-pointer bg-white px-3 py-2 rounded-md border border-gray-200 hover:border-blue-400 transition-colors">
												<input type="checkbox" checked={formData.recipientGroups.includes(group)} onChange={() => handleGroupToggle(group)} className="text-blue-600 rounded" />
												<span className="text-sm text-gray-800">{group}</span>
											</label>
										))}
									</div>
								</div>

								<div>
									<div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-2">
										<span className="block text-xs font-semibold uppercase tracking-wider text-stone-600">Children Age Categories</span>
										<span className="text-xs text-stone-500">1 email per child · Category U (13–15 yrs) includes promoted 15-year-olds when Membership Types are unchecked.</span>
									</div>
									<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
										{CHILD_AGE_CATEGORIES.map((category) => {
											const cfg = CHILD_AGE_CATEGORY_CONFIG[category];
											const isSelected = formData.recipientChildCategories.includes(category);
											return (
												<label
													key={category}
													className={`flex items-center space-x-2.5 cursor-pointer px-3 py-2 rounded-md border transition-colors ${
														isSelected ? "bg-amber-50/60 border-amber-400" : "bg-white border-stone-200 hover:border-stone-400"
													}`}
												>
													<input
														type="checkbox"
														checked={isSelected}
														onChange={() => handleChildCategoryToggle(category)}
														className="rounded border-stone-300 text-brand_secondary focus:ring-amber-500"
													/>
													<span className="text-sm text-stone-900 font-medium tabular-nums">
														{cfg.code} <span className="font-normal text-stone-600">· {cfg.ageRangeLabel}</span>
													</span>
												</label>
											);
										})}
									</div>
								</div>

								<div>
									<span className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">BRREG Verification Status</span>
									<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
										{OSLO_VERIFICATION_STATUSES.map((status) => {
											const cfg = OSLO_VERIFICATION_CONFIG[status];
											return (
												<label key={status} className="flex items-center space-x-2 cursor-pointer bg-white px-3 py-2 rounded-md border border-gray-200 hover:border-blue-400 transition-colors">
													<input type="checkbox" checked={formData.recipientBrregStatuses.includes(status)} onChange={() => handleBrregStatusToggle(status)} className="text-blue-600 rounded" />
													<span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${cfg.badgeClass}`}>{cfg.label}</span>
												</label>
											);
										})}
									</div>
								</div>
							</div>
						)}

						{/* Individual Member Search */}
						{formData.recipientType === "individual" && (
							<div>
								<label className="block text-sm font-medium text-gray-700 mb-2">Search and Select Members</label>
								<div className="relative mb-3">
									<Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
									<input
										type="text"
										value={searchQuery || ""}
										onChange={(e) => {
											setSearchQuery(e.target.value);
											searchMembers(e.target.value);
										}}
										className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
										placeholder="Search members by name, email, or membership ID..."
									/>
								</div>

								{/* Search Results */}
								{searchQuery && (
									<div className="border border-gray-200 rounded-lg max-h-40 overflow-y-auto mb-3">
										{loading ? (
											<div className="p-3 text-center text-gray-500">Searching...</div>
										) : searchResults.length > 0 ? (
											searchResults.map((member) => (
												<div key={member._id} onClick={() => handleRecipientToggle(member)} className="p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0">
													<div className="flex items-center justify-between">
														<div>
															<div className="font-medium">
																{member.firstName} {member.middleName && member.middleName + " "}
																{member.lastName}
															</div>
															<div className="text-sm text-gray-500">
																{member.email} • {member.phone ? member.phone : "No phone"} • {member.membershipType}
																{member.childCategory && CHILD_AGE_CATEGORY_CONFIG[member.childCategory] && (
																	<span className="ml-2 inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium tabular-nums bg-amber-50 border-amber-200/80 text-amber-900">
																		{CHILD_AGE_CATEGORY_CONFIG[member.childCategory].shortLabel}
																	</span>
																)}
															</div>
														</div>
														<input type="checkbox" checked={!!selectedRecipients.find((r) => r._id === member._id)} onChange={() => {}} className="text-blue-600" />
													</div>
												</div>
											))
										) : (
											<div className="p-3 text-center text-gray-500">No members found</div>
										)}
									</div>
								)}

								{/* Selected Recipients */}
								{selectedRecipients.length > 0 && (
									<div>
										<div className="text-sm font-medium text-gray-700 mb-2">Selected Recipients ({selectedRecipients.length})</div>
										<div className="space-y-2 max-h-32 overflow-y-auto">
											{selectedRecipients.map((member) => (
												<div key={member._id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
													<div className="text-sm">
														{member.firstName} {member.middleName && member.middleName + " "}
														{member.lastName} • {member.email} {member.phone && "• " + member.phone}
														{member.childCategory && CHILD_AGE_CATEGORY_CONFIG[member.childCategory] && (
															<span className="ml-2 inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium tabular-nums bg-amber-50 border-amber-200/80 text-amber-900">
																{CHILD_AGE_CATEGORY_CONFIG[member.childCategory].shortLabel}
															</span>
														)}
													</div>
													<button type="button" onClick={() => handleRecipientToggle(member)} className="text-red-500 hover:text-brand_secondary">
														<XCircle className="w-4 h-4" />
													</button>
												</div>
											))}
										</div>
									</div>
								)}
							</div>
						)}

						{/* Schedule */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-2">Schedule (Optional)</label>
							<input type="datetime-local" value={formData.scheduledFor} onChange={(e) => setFormData((prev) => ({ ...prev, scheduledFor: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" min={new Date().toISOString().slice(0, 16)} />
						</div>

						{/* Submit Button */}
						<div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-100">
							<p className="text-xs text-gray-500 flex items-center gap-1.5">
								<Sparkles className="w-4 h-4 text-blue-500 shrink-0" />
								<span>
									<strong>Resend Free Tier Safe:</strong> Dispatched in daily batches of up to 80/day (20 reserved for website OTP & transactional emails).
								</span>
							</p>
							<button type="submit" disabled={loading} className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium shadow-sm">
								{loading ? "Creating..." : "Create Broadcast"}
							</button>
						</div>
					</form>
				</div>
			)}

			{activeTab === "history" && (
				<div className="bg-white rounded-lg shadow-md overflow-hidden">
					<div className="overflow-x-auto">
						<table className="w-full">
							<thead className="bg-gray-50">
								<tr>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Subject</th>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Method</th>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Recipients</th>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status & Progress</th>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Attachment</th>
									<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
									<th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
								</tr>
							</thead>
							<tbody className="bg-white divide-y divide-gray-200">
								{broadcasts.map((broadcast) => {
									const sentCount = broadcast.batchProgress?.sentCount ?? 0;
									const totalRecipients = broadcast.batchProgress?.totalRecipients || (broadcast.recipientType === "individual" ? broadcast.individualRecipients?.length : 0);
									const percent = totalRecipients > 0 ? Math.min(100, Math.round((sentCount / totalRecipients) * 100)) : 0;

									return (
										<tr key={broadcast._id} className="hover:bg-gray-50 transition-colors">
											<td className="px-6 py-4 whitespace-nowrap">
												<Link href={`/${locale}/dashboard/broadcast/${broadcast._id}`} className="text-sm font-medium text-gray-900 hover:text-blue-600 block">
													{broadcast.subject}
												</Link>
											</td>
											<td className="px-6 py-4 whitespace-nowrap">
												<div className="text-sm text-gray-500 capitalize">{broadcast.sendingMethod}</div>
											</td>
											<td className="px-6 py-4 whitespace-nowrap">
												<div className="text-sm text-gray-500">
													{broadcast.recipientType === "all" && "All Members"}
													{broadcast.recipientType === "group" && (formatBroadcastGroupLabels(broadcast).summary || "Specific Groups")}
													{broadcast.recipientType === "individual" && `${broadcast.individualRecipients?.length || 0} selected`}
													{broadcast.recipientType === "subscribers" && "Newsletter Subscribers"}
												</div>
											</td>
											<td className="px-6 py-4 whitespace-nowrap">
												<div className="flex flex-col gap-1.5">
													<div className="flex items-center space-x-2">
														{getStatusIcon(broadcast.status)}
														<span className="text-sm font-medium capitalize text-gray-700">{broadcast.status === "sending" ? "Sending (Drip Active)" : broadcast.status}</span>
													</div>
													{broadcast.status === "sending" && totalRecipients > 0 && (
														<div className="w-36">
															<div className="flex justify-between text-xs text-gray-500 mb-0.5">
																<span>
																	{sentCount}/{totalRecipients}
																</span>
																<span>{percent}%</span>
															</div>
															<div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
																<div className="bg-blue-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${percent}%` }} />
															</div>
														</div>
													)}
												</div>
											</td>
											<td className="px-6 py-4 whitespace-nowrap">
												{broadcast.attachment ? (
													<a href={broadcast.attachment} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 text-sm flex items-center">
														<FileText className="w-4 h-4 mr-1" />
														{broadcast.attachmentName || "View Attachment"}
													</a>
												) : (
													<span className="text-sm text-gray-400">-</span>
												)}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{new Date(broadcast.createdAt).toLocaleDateString()}</td>
											<td className="px-6 py-4 whitespace-nowrap text-right">
												<Link href={`/${locale}/dashboard/broadcast/${broadcast._id}`} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
													<Eye className="w-3.5 h-3.5" />
													Details
												</Link>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
						{broadcasts.length === 0 && <div className="text-center py-12 text-gray-500">No broadcasts found</div>}
					</div>
				</div>
			)}
		</div>
	);
}
