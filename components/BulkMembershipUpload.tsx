"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
	Upload,
	Download,
	CheckCircle,
	XCircle,
	AlertCircle,
	Search,
	Mail,
	CheckSquare,
	FileDown,
	AlertTriangle,
	Flag,
} from "lucide-react";

interface UploadResult {
	success: number;
	failed: number;
	skipped: number;
	errors: string[];
	processedMembers: Array<{
		firstName: string;
		lastName: string;
		email: string;
	}>;
}

interface FlaggedMemberItem {
	_id: string;
	firstName: string;
	lastName: string;
	personalNumber: string;
	email: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus: string;
	reason: string;
}

interface CleanMemberItem {
	_id: string;
	firstName: string;
	lastName: string;
	personalNumber: string;
	email: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus: string;
	actionPreview: "promote_to_active" | "verify_child" | "mark_verified";
}

interface UnmatchedCsvEntry {
	personalNumber: string;
	rawValue: string;
	reason: string;
}

interface MalformedCsvEntry {
	rowNumber: number;
	rawValue: string;
	reason: string;
}

interface VerificationResult {
	totalScopedMembers: number;
	flaggedCount: number;
	cleanCount: number;
	flaggedList: FlaggedMemberItem[];
	cleanList: CleanMemberItem[];
	unmatchedCsvEntries: UnmatchedCsvEntry[];
	malformedCsvEntries: MalformedCsvEntry[];
	cleanSummary: {
		toPromoteToActive: number;
		childrenToVerify: number;
		alreadyApprovedToVerify: number;
	};
	scope: "all_non_blocked" | "unverified_only";
}

function isCsvFile(file?: File | null): file is File {
	if (!file) return false;
	return (
		file.type === "text/csv" ||
		file.type === "application/vnd.ms-excel" ||
		file.name.toLowerCase().endsWith(".csv")
	);
}

export default function BulkMembershipUpload() {
	const [file, setFile] = useState<File | null>(null);
	const [uploading, setUploading] = useState(false);
	const [result, setResult] = useState<UploadResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	// BRREG exception verification states
	const [verificationFile, setVerificationFile] = useState<File | null>(null);
	const [verificationScope, setVerificationScope] = useState<"all_non_blocked" | "unverified_only">("all_non_blocked");
	const [flagTargetStatus, setFlagTargetStatus] = useState<"rejected" | "follow_up_needed">("rejected");
	const [verifying, setVerifying] = useState(false);
	const [actionLoading, setActionLoading] = useState(false);
	const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
	const [verificationError, setVerificationError] = useState<string | null>(null);
	const [verificationActionMessage, setVerificationActionMessage] = useState<string | null>(null);

	const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const selectedFile = e.target.files?.[0];
		if (isCsvFile(selectedFile)) {
			setFile(selectedFile);
			setError(null);
			setResult(null);
		} else {
			setError("Please select a CSV file");
			setFile(null);
		}
	};

	const handleVerificationFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const selectedFile = e.target.files?.[0];
		if (isCsvFile(selectedFile)) {
			setVerificationFile(selectedFile);
			setVerificationError(null);
			setVerificationResult(null);
			setVerificationActionMessage(null);
		} else {
			setVerificationError("Please select a CSV file");
			setVerificationFile(null);
		}
	};

	const handleDownloadTemplate = async () => {
		try {
			const response = await fetch("/api/membership/template");
			if (!response.ok) {
				throw new Error("Failed to download template");
			}

			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "membership-template.csv";
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(url);
			document.body.removeChild(a);
		} catch {
			setError("Failed to download template");
		}
	};

	const handleUpload = async () => {
		if (!file) {
			setError("Please select a file first");
			return;
		}

		setUploading(true);
		setError(null);
		setResult(null);

		try {
			const formData = new FormData();
			formData.append("file", file);

			const response = await fetch("/api/membership/bulk-upload", {
				method: "POST",
				body: formData,
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Upload failed");
			}

			setResult(data.results);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Upload failed");
		} finally {
			setUploading(false);
		}
	};

	const handleCrosscheckVerification = async () => {
		if (!verificationFile) {
			setVerificationError("Please select a BRREG exception CSV file first");
			return;
		}

		setVerifying(true);
		setVerificationError(null);
		setVerificationResult(null);
		setVerificationActionMessage(null);

		try {
			const formData = new FormData();
			formData.append("file", verificationFile);
			formData.append("scope", verificationScope);

			const response = await fetch("/api/membership/verification-crosscheck", {
				method: "POST",
				body: formData,
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Verification crosscheck failed");
			}

			setVerificationResult(data.results);
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Verification crosscheck failed");
		} finally {
			setVerifying(false);
		}
	};

	const handleFlagRejectedMembers = async () => {
		if (!verificationResult || verificationResult.flaggedList.length === 0) return;

		setActionLoading(true);
		setVerificationError(null);
		setVerificationActionMessage(null);

		try {
			const flaggedMembers = verificationResult.flaggedList.map((member) => ({
				personalNumber: member.personalNumber,
				reason: member.reason,
			}));

			const response = await fetch("/api/membership/flag-unverified", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					flaggedMembers,
					targetStatus: flagTargetStatus,
				}),
			});

			const data = await response.json();
			if (!response.ok) {
				throw new Error(data.error || "Failed to flag rejected members");
			}

			setVerificationActionMessage(data.results.message);
			await handleCrosscheckVerification();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Failed to flag rejected members");
		} finally {
			setActionLoading(false);
		}
	};

	const handleUpdateVerifiedStatus = async () => {
		if (!verificationResult || verificationResult.cleanList.length === 0) {
			setVerificationError("No clean members to verify");
			return;
		}

		setActionLoading(true);
		setVerificationError(null);
		setVerificationActionMessage(null);

		try {
			const cleanPersonalNumbers = verificationResult.cleanList.map((member) => member.personalNumber);

			const response = await fetch("/api/membership/update-verified-status", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ cleanPersonalNumbers }),
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Status update failed");
			}

			setVerificationActionMessage(data.results.message);
			await handleCrosscheckVerification();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Status update failed");
		} finally {
			setActionLoading(false);
		}
	};

	const handleSendBulkEmails = async () => {
		if (!verificationResult || verificationResult.flaggedList.length === 0) {
			setVerificationError("No flagged members to email");
			return;
		}

		setActionLoading(true);
		setVerificationError(null);
		setVerificationActionMessage(null);

		try {
			const flaggedMembers = verificationResult.flaggedList.map((member) => ({
				personalNumber: member.personalNumber,
				reason: member.reason,
			}));

			const response = await fetch("/api/membership/send-verification-followup", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ flaggedMembers }),
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Email sending failed");
			}

			setVerificationActionMessage(data.results.message);
			await handleCrosscheckVerification();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Email sending failed");
		} finally {
			setActionLoading(false);
		}
	};

	const handleExportFlagged = async () => {
		if (!verificationResult || verificationResult.flaggedList.length === 0) {
			setVerificationError("No flagged members to export");
			return;
		}

		try {
			const flaggedMembers = verificationResult.flaggedList.map((member) => ({
				personalNumber: member.personalNumber,
				reason: member.reason,
			}));

			const response = await fetch("/api/membership/export-unverified", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ flaggedMembers }),
			});

			if (!response.ok) {
				const data = await response.json();
				throw new Error(data.error || "Export failed");
			}

			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `brreg-rejected-members-${new Date().toISOString().split("T")[0]}.csv`;
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(url);
			document.body.removeChild(a);
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Export failed");
		}
	};

	return (
		<div className="max-w-6xl mx-auto p-6">
			<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
				{/* Bulk Upload Card */}
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Upload className="h-5 w-5" />
							Bulk Membership Upload
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						{/* Download Template Section */}
						<div className="border rounded-lg p-4 bg-gray-50">
							<h3 className="font-semibold mb-2">Step 1: Download Template</h3>
							<p className="text-sm text-gray-600 mb-3">Download the CSV template to ensure your data has the correct format and headers.</p>
							<Button onClick={handleDownloadTemplate} variant="outline" className="flex items-center gap-2">
								<Download className="h-4 w-4" />
								Download CSV Template
							</Button>
						</div>

						{/* File Upload Section */}
						<div className="border rounded-lg p-4 bg-gray-50">
							<h3 className="font-semibold mb-2">Step 2: Upload Your CSV File</h3>
							<p className="text-sm text-gray-600 mb-3">Select the CSV file containing your membership data.</p>
							<input type="file" accept=".csv" onChange={handleFileChange} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
							{file && <div className="mt-2 text-sm text-green-600">Selected: {file.name}</div>}
						</div>

						{/* Upload Button */}
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button disabled={!file || uploading} className="w-full">
									{uploading ? (
										<>
											<div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin" />
											Uploading...
										</>
									) : (
										<>
											<Upload className="w-4 h-4 mr-2" />
											Upload Memberships
										</>
									)}
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle className="flex items-center gap-2">
										<AlertTriangle className="w-5 h-5 text-orange-600" />
										Confirm Bulk Membership Upload
									</AlertDialogTitle>
									<AlertDialogDescription asChild>
										<div className="space-y-3">
											<p>
												You are about to upload memberships from <strong>{file?.name}</strong> ({file ? (file.size / 1024).toFixed(1) : 0} KB).
											</p>
											<div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
												<p className="text-sm text-orange-800">
													<strong>Important:</strong> This action will be recorded with your user information and timestamp.
												</p>
											</div>
											<p className="text-sm text-gray-600">Do you want to proceed with the upload?</p>
										</div>
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Cancel</AlertDialogCancel>
									<AlertDialogAction onClick={handleUpload}>Yes, Upload Memberships</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>

						{/* Error Display */}
						{error && (
							<Alert variant="destructive">
								<AlertCircle className="h-4 w-4" />
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}

						{/* Results Display */}
						{result && (
							<div className="space-y-4">
								<Alert>
									<CheckCircle className="h-4 w-4" />
									<AlertDescription>
										Upload completed! Success: {result.success}, Failed: {result.failed}
										{result.skipped > 0 && `, Skipped (duplicates): ${result.skipped}`}
									</AlertDescription>
								</Alert>

								{result.processedMembers.length > 0 && (
									<div className="border rounded-lg p-4 bg-green-50">
										<h4 className="font-semibold text-green-800 mb-2">Successfully Added Members ({result.processedMembers.length})</h4>
										<div className="space-y-1 max-h-40 overflow-y-auto">
											{result.processedMembers.map((member, index) => (
												<div key={index} className="text-sm text-green-700">
													{member.firstName} {member.lastName} - {member.email}
												</div>
											))}
										</div>
									</div>
								)}

								{result.errors.length > 0 && (
									<div className="border rounded-lg p-4 bg-red-50">
										<h4 className="font-semibold text-red-800 mb-2 flex items-center gap-2">
											<XCircle className="h-4 w-4" />
											Errors ({result.errors.length})
										</h4>
										<div className="space-y-1 max-h-40 overflow-y-auto">
											{result.errors.map((errMsg, index) => (
												<div key={index} className="text-sm text-brand_secondary">
													{errMsg}
												</div>
											))}
										</div>
									</div>
								)}
							</div>
						)}
					</CardContent>
				</Card>

				{/* BRREG Exception Verification Card */}
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Search className="h-5 w-5" />
							BRREG Exception Verification
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="border rounded-lg p-4 bg-blue-50 space-y-3">
							<div>
								<h3 className="font-semibold mb-1">Upload BRREG Rejected / Disapproved CSV</h3>
								<p className="text-sm text-gray-600">
									Upload the exception list from BRREG containing invalid personal/D-numbers or members registered with another religious organization. Members matching this file will be flagged for follow-up; clean members not in this file can be marked verified.
								</p>
							</div>

							<div>
								<label className="block text-xs font-semibold text-gray-700 mb-1">Tally Scope</label>
								<select
									value={verificationScope}
									onChange={(e) => setVerificationScope(e.target.value as "all_non_blocked" | "unverified_only")}
									className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white"
								>
									<option value="all_non_blocked">All Non-Blocked Members (Annual Full BRREG Check)</option>
									<option value="unverified_only">Only Pending / Unverified Members</option>
								</select>
							</div>

							<div>
								<input type="file" accept=".csv" onChange={handleVerificationFileChange} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200" />
								{verificationFile && <div className="mt-2 text-sm text-green-600">Selected: {verificationFile.name}</div>}
							</div>
						</div>

						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button disabled={!verificationFile || verifying || actionLoading} className="w-full">
									{verifying ? (
										<>
											<div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin" />
											Tallying Against Members...
										</>
									) : (
										<>
											<Search className="w-4 h-4 mr-2" />
											Tally BRREG Exception List
										</>
									)}
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle className="flex items-center gap-2">
										<AlertTriangle className="w-5 h-5 text-orange-600" />
										Confirm BRREG Exception Tally
									</AlertDialogTitle>
									<AlertDialogDescription asChild>
										<div className="space-y-3">
											<p>
												You are about to tally <strong>{verificationFile?.name}</strong> against{" "}
												<strong>{verificationScope === "all_non_blocked" ? "all non-blocked members" : "pending/unverified members"}</strong>.
											</p>
											<p className="text-sm text-gray-600">
												This preview step does not modify any member records until you choose an action below.
											</p>
										</div>
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Cancel</AlertDialogCancel>
									<AlertDialogAction onClick={handleCrosscheckVerification}>Yes, Run Tally</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>

						{/* Verification Error / Success Messages */}
						{verificationError && (
							<Alert variant="destructive">
								<AlertCircle className="h-4 w-4" />
								<AlertDescription>{verificationError}</AlertDescription>
							</Alert>
						)}

						{verificationActionMessage && (
							<Alert className="border-green-300 bg-green-50 text-green-900">
								<CheckCircle className="h-4 w-4 text-green-700" />
								<AlertDescription>{verificationActionMessage}</AlertDescription>
							</Alert>
						)}

						{/* Verification Results Display */}
						{verificationResult && (
							<div className="space-y-4">
								<Alert>
									<Search className="h-4 w-4" />
									<AlertDescription>
										Checked {verificationResult.totalScopedMembers} members —{" "}
										<strong className="text-red-700">{verificationResult.flaggedCount} rejected/flagged</strong>,{" "}
										<strong className="text-green-700">{verificationResult.cleanCount} clean</strong>
										{verificationResult.unmatchedCsvEntries.length > 0 && `, ${verificationResult.unmatchedCsvEntries.length} CSV numbers not in DB`}
										.
									</AlertDescription>
								</Alert>

								{/* Action Controls */}
								<div className="space-y-3 p-4 bg-gray-50 border rounded-lg">
									{verificationResult.flaggedList.length > 0 && (
										<div className="space-y-2 border-b pb-3">
											<div className="flex flex-wrap items-center justify-between gap-2">
												<span className="text-xs font-semibold uppercase tracking-wide text-red-700">
													1. Handle Rejected / Flagged Members ({verificationResult.flaggedList.length})
												</span>
												<select
													value={flagTargetStatus}
													onChange={(e) => setFlagTargetStatus(e.target.value as "rejected" | "follow_up_needed")}
													className="px-2 py-1 text-xs border border-gray-300 rounded bg-white"
												>
													<option value="rejected">Set BRREG Status: Rejected</option>
													<option value="follow_up_needed">Set BRREG Status: Follow-up Needed</option>
												</select>
											</div>
											<div className="flex flex-wrap gap-2">
												<Button
													onClick={handleFlagRejectedMembers}
													disabled={actionLoading}
													variant="destructive"
													size="sm"
													className="flex items-center gap-1.5"
												>
													<Flag className="h-3.5 w-3.5" />
													Flag {verificationResult.flaggedList.length} as {flagTargetStatus === "rejected" ? "Rejected" : "Follow-up"}
												</Button>

												<AlertDialog>
													<AlertDialogTrigger asChild>
														<Button
															disabled={actionLoading}
															variant="outline"
															size="sm"
															className="flex items-center gap-1.5 border-orange-300 text-orange-700 hover:bg-orange-50"
														>
															<Mail className="h-3.5 w-3.5" />
															Email Flagged ({verificationResult.flaggedList.length})
														</Button>
													</AlertDialogTrigger>
													<AlertDialogContent>
														<AlertDialogHeader>
															<AlertDialogTitle>Send BRREG Follow-up Emails?</AlertDialogTitle>
															<AlertDialogDescription>
																This will send follow-up instructions (including BRREG Minside and cancellation form links) to {verificationResult.flaggedList.length} flagged member(s), deduplicated by email address.
															</AlertDialogDescription>
														</AlertDialogHeader>
														<AlertDialogFooter>
															<AlertDialogCancel>Cancel</AlertDialogCancel>
															<AlertDialogAction onClick={handleSendBulkEmails}>Send Follow-up Emails</AlertDialogAction>
														</AlertDialogFooter>
													</AlertDialogContent>
												</AlertDialog>

												<Button
													onClick={handleExportFlagged}
													disabled={actionLoading}
													variant="outline"
													size="sm"
													className="flex items-center gap-1.5 border-blue-300 text-blue-700 hover:bg-blue-50"
												>
													<FileDown className="h-3.5 w-3.5" />
													Export Flagged CSV
												</Button>
											</div>
										</div>
									)}

									{verificationResult.cleanList.length > 0 && (
										<div className="space-y-2">
											<span className="text-xs font-semibold uppercase tracking-wide text-green-700 block">
												2. Verify Clean Members Not in Exception List ({verificationResult.cleanList.length})
											</span>
											<p className="text-xs text-gray-600">
												Will promote <strong>{verificationResult.cleanSummary.toPromoteToActive}</strong> General (16+) to Active (sends approval emails), verify <strong>{verificationResult.cleanSummary.childrenToVerify}</strong> Children (&lt;16, no email), and verify <strong>{verificationResult.cleanSummary.alreadyApprovedToVerify}</strong> already-active members.
											</p>
											<AlertDialog>
												<AlertDialogTrigger asChild>
													<Button disabled={actionLoading} className="flex items-center gap-2 bg-green-600 hover:bg-green-700" size="sm">
														<CheckSquare className="h-4 w-4" />
														Mark {verificationResult.cleanList.length} Clean Members as Verified
													</Button>
												</AlertDialogTrigger>
												<AlertDialogContent>
													<AlertDialogHeader>
														<AlertDialogTitle>Verify &amp; Approve Clean Members?</AlertDialogTitle>
														<AlertDialogDescription asChild>
															<div className="space-y-2 text-sm">
																<p>
																	This will mark <strong>{verificationResult.cleanList.length}</strong> clean member(s) as <strong>BRREG Verified</strong>:
																</p>
																<ul className="list-disc pl-5 space-y-1">
																	<li><strong>{verificationResult.cleanSummary.toPromoteToActive}</strong> General (16+) member(s) → promoted to <strong>Active</strong> + sent password setup email</li>
																	<li><strong>{verificationResult.cleanSummary.childrenToVerify}</strong> Children (&lt;16) member(s) → marked Verified (no login email)</li>
																	<li><strong>{verificationResult.cleanSummary.alreadyApprovedToVerify}</strong> Active/Executive/Advisor member(s) → marked Verified</li>
																</ul>
																{verificationResult.cleanSummary.toPromoteToActive > 20 && (
																	<div className="bg-amber-50 border border-amber-200 rounded p-2 text-amber-800 text-xs">
																		<strong>Quota Notice:</strong> Sending {verificationResult.cleanSummary.toPromoteToActive} approval emails at once may exceed Resend&apos;s free-tier daily quota (100 emails/day total).
																	</div>
																)}
															</div>
														</AlertDialogDescription>
													</AlertDialogHeader>
													<AlertDialogFooter>
														<AlertDialogCancel>Cancel</AlertDialogCancel>
														<AlertDialogAction onClick={handleUpdateVerifiedStatus}>Confirm &amp; Verify Clean Members</AlertDialogAction>
													</AlertDialogFooter>
												</AlertDialogContent>
											</AlertDialog>
										</div>
									)}
								</div>

								{/* Flagged / Rejected Members */}
								{verificationResult.flaggedList.length > 0 && (
									<div className="border rounded-lg p-4 bg-red-50">
										<h4 className="font-semibold text-red-800 mb-2 flex items-center gap-2">
											<XCircle className="h-4 w-4" />
											Rejected / Flagged by BRREG ({verificationResult.flaggedList.length})
										</h4>
										<div className="space-y-2 max-h-48 overflow-y-auto">
											{verificationResult.flaggedList.map((member, index) => (
												<div key={index} className="text-sm text-brand_secondary bg-white/70 rounded p-2 border border-red-100">
													<div className="flex items-center justify-between gap-2">
														<span className="font-medium">
															{member.firstName} {member.lastName} — {member.personalNumber}
														</span>
														<span className="text-xs px-2 py-0.5 rounded bg-white text-red-800 border border-red-200">
															{member.membershipType} / {member.membershipStatus}
														</span>
													</div>
													<div className="text-xs text-red-700 mt-0.5">{member.reason}</div>
												</div>
											))}
										</div>
									</div>
								)}

								{/* Clean Members */}
								{verificationResult.cleanList.length > 0 && (
									<div className="border rounded-lg p-4 bg-green-50">
										<h4 className="font-semibold text-green-800 mb-2">✅ Clean / Not in BRREG Exception List ({verificationResult.cleanList.length})</h4>
										<div className="space-y-1 max-h-40 overflow-y-auto">
											{verificationResult.cleanList.map((member, index) => (
												<div key={index} className="text-sm text-green-700 flex items-center justify-between gap-2">
													<span>
														{member.firstName} {member.lastName} — {member.personalNumber}
													</span>
													<span className="text-xs px-2 py-0.5 rounded bg-white/80 text-green-800 border border-green-200">
														{member.membershipType}
													</span>
												</div>
											))}
										</div>
									</div>
								)}

								{/* Unmatched / Malformed CSV rows */}
								{(verificationResult.unmatchedCsvEntries.length > 0 || verificationResult.malformedCsvEntries.length > 0) && (
									<div className="border rounded-lg p-4 bg-amber-50 border-amber-200">
										<h4 className="font-semibold text-amber-900 mb-2 flex items-center gap-2">
											<AlertTriangle className="h-4 w-4" />
											CSV Numbers Not Matched in Database ({verificationResult.unmatchedCsvEntries.length + verificationResult.malformedCsvEntries.length})
										</h4>
										<div className="space-y-1 max-h-36 overflow-y-auto text-xs text-amber-800">
											{verificationResult.unmatchedCsvEntries.map((entry, idx) => (
												<div key={`unmatched-${idx}`}>
													{entry.personalNumber} — {entry.reason}
												</div>
											))}
											{verificationResult.malformedCsvEntries.map((entry, idx) => (
												<div key={`malformed-${idx}`}>
													Row {entry.rowNumber}: &quot;{entry.rawValue}&quot; (not 11 digits) — {entry.reason}
												</div>
											))}
										</div>
									</div>
								)}
							</div>
						)}
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
