"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
	AlertCircle,
	ChevronDown,
	ChevronRight,
	Copy,
	Download,
	Edit,
	FileDown,
	Mail,
	RefreshCw,
	Save,
	Search,
	Send,
} from "lucide-react";
import UniversalLoader from "@/components/ui/UniversalLoader";
import MembershipExportVerificationModal, {
	EXPORT_VERIFICATION_HEADER,
	type MembershipExportType,
} from "@/components/membership/MembershipExportVerificationModal";
import {
	ADULT_MINIMUM_AGE,
	BRREG_REASON_CODES,
	BRREG_REASON_CONFIG,
	BRREG_START_YEAR,
	BrregReasonCode,
	MEMBERSHIP_TYPES,
	MISSING_FODSELSNUMMER_COLUMN_ERROR,
	OsloVerificationStatus,
	getAvailableReportingYears,
	getBrregReasonConfig,
	getChildAgeCategoryConfig,
	getChildCategoryFromPersonalNumber,
	getOsloVerificationConfig,
	validateBrregCsvColumns,
} from "@/lib/membership";

interface FlaggedMemberRow {
	_id: string;
	firstName: string;
	lastName: string;
	personalNumber: string;
	email: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus: string;
	rawStatus: string;
	additionalInfo: string;
	reasonCode: BrregReasonCode;
	reason: string;
	recommendedStatus: "rejected" | "follow_up_needed";
	replacementPersonalNumber: string | null;
	replacementConflict: boolean;
	isChild: boolean;
	createdAt?: string;
}

interface CleanMemberRow {
	_id: string;
	firstName: string;
	lastName: string;
	personalNumber: string;
	email: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus: string;
	isChild: boolean;
	actionPreview: "promote_to_active" | "verify_child" | "mark_verified";
	createdAt?: string;
}

interface OutOfScopeCsvItem {
	personalNumber: string;
	rawStatus: string;
	additionalInfo: string;
	reason: string;
	reasonCode: BrregReasonCode;
	memberId: string;
	memberName: string;
	memberStatus: string;
	joinedAt?: string;
	bucket: "blocked" | "after_cutoff" | "before_start" | "already_verified";
}

interface UnmatchedCsvEntry {
	personalNumber: string;
	rawValue: string;
	rawStatus: string;
	additionalInfo: string;
	reasonCode: BrregReasonCode;
	reason: string;
}

interface MalformedCsvEntry {
	rowNumber: number;
	rawValue: string;
	rawStatus: string;
	additionalInfo: string;
	reason: string;
}

interface ReconciliationResult {
	brregGyldigCount: number | null;
	brregUtgattCount: number | null;
	cleanCount: number;
	flaggedInScopeCount: number;
	totalCsvEntries: number;
	gyldigDelta: number | null;
	utgattDeltaVsCsv: number | null;
	utgattDeltaVsFlagged: number | null;
	isExactMatch: boolean;
}

interface CrosscheckResults {
	batchId: string;
	reportingYear: number;
	scopeMode: "joined_in_year" | "cumulative_until_cutoff" | "custom_range";
	periodStart: string | null;
	periodEnd: string | null;
	totalScopedMembers: number;
	excludedAfterCutoffCount: number;
	excludedBeforeStartCount: number;
	excludedAlreadyVerifiedCount: number;
	flaggedCount: number;
	cleanCount: number;
	flaggedList: FlaggedMemberRow[];
	flaggedChildrenList: FlaggedMemberRow[];
	cleanList: CleanMemberRow[];
	unmatchedCsvEntries: UnmatchedCsvEntry[];
	outOfScopeCsvEntries: OutOfScopeCsvItem[];
	malformedCsvEntries: MalformedCsvEntry[];
	reasonCounts: Record<BrregReasonCode, number>;
	flaggedSummary: {
		total: number;
		childrenCount: number;
		adultCount: number;
		withReplacementPNCount: number;
	};
	cleanSummary: {
		toPromoteToActive: number;
		childrenToVerify: number;
		alreadyApprovedToVerify: number;
	};
	totalCsvEntries: number;
	reconciliation: ReconciliationResult;
	remarks: string;
}

interface FlaggedDraftEdit {
	targetStatus: OsloVerificationStatus;
	remark: string;
	applyReplacementPN: boolean;
}

interface DashboardBatchLog {
	_id: string;
	reportingYear: number;
	scopeMode: string;
	verificationScope: string;
	periodStart: string | null;
	periodEnd: string | null;
	fileName: string;
	brregGyldigCount: number | null;
	brregUtgattCount: number | null;
	totalInScope: number;
	excludedAfterCutoffCount: number;
	cleanCount: number;
	flaggedCount: number;
	flaggedAdultsCount: number;
	flaggedChildrenCount: number;
	unmatchedCsvCount: number;
	outOfScopeCsvCount: number;
	malformedCsvCount: number;
	status: "previewed" | "partially_applied" | "applied";
	appliedFlaggedCount: number;
	appliedFollowUpCount: number;
	appliedRejectedCount: number;
	appliedVerifiedCount: number;
	promotedToActiveCount: number;
	personalNumbersUpdatedCount: number;
	queuedApprovalEmailsCount: number;
	remarks: string;
	performedBy?: { name?: string; email?: string };
	flaggedSnapshot?: Array<{
		personalNumber: string;
		firstName?: string;
		lastName?: string;
		reasonCode?: string;
		rawStatus?: string;
		additionalInfo?: string;
		replacementPersonalNumber?: string;
		appliedStatus?: string;
		remark?: string;
	}>;
	createdAt: string;
	appliedAt?: string;
}

interface BrregDashboardData {
	selectedYear: number | "all";
	availableYears: number[];
	totalMembers: number;
	brregCounts: {
		pending: number;
		verified: number;
		rejected: number;
		follow_up_needed: number;
	};
	membershipStatusCounts: {
		pending: number;
		approved: number;
		blocked: number;
	};
	reasonCounts: Record<string, number>;
	yearlySummary: Array<{
		year: number;
		joinedCount: number;
		verifiedCount: number;
		pendingCount: number;
		followUpCount: number;
		rejectedCount: number;
		typeCounts?: Record<string, number>;
		reasonCounts?: Record<string, number>;
		batchCount: number;
		latestBatch: {
			_id: string;
			status: string;
			fileName?: string;
			brregGyldigCount: number | null;
			brregUtgattCount: number | null;
			cleanCount: number;
			flaggedCount: number;
			remarks: string;
			appliedAt?: string | null;
			createdAt: string;
		} | null;
	}>;
	pendingApprovalEmailCount: number;
	batches: DashboardBatchLog[];
}

export interface BrregDashboardPanelProps {
	onJumpToFilteredMembers?: (filters: {
		year?: string;
		osloStatus?: string;
		brregReason?: string;
	}) => void;
	onMembersUpdated?: () => void;
}

function isCsvFile(file?: File | null): file is File {
	if (!file) return false;
	return (
		file.type === "text/csv" ||
		file.type === "application/vnd.ms-excel" ||
		file.name.toLowerCase().endsWith(".csv")
	);
}

export default function BrregDashboardPanel({
	onJumpToFilteredMembers,
	onMembersUpdated,
}: BrregDashboardPanelProps) {
	const [dashboardYear, setDashboardYear] = useState<string>("all");
	const [dashboard, setDashboard] = useState<BrregDashboardData | null>(null);
	const [dashboardLoading, setDashboardLoading] = useState(false);
	const [expandedYear, setExpandedYear] = useState<number | null>(null);
	const [exportAction, setExportAction] = useState<string>("followup");

	// Queued login emails
	const [emailBatchSize, setEmailBatchSize] = useState<number>(20);
	const [emailLanguage, setEmailLanguage] = useState<"auto" | "ne" | "en">("auto");
	const [sendingEmailBatch, setSendingEmailBatch] = useState(false);
	const [emailBatchMessage, setEmailBatchMessage] = useState<string | null>(null);

	// Crosscheck upload
	const [verificationFile, setVerificationFile] = useState<File | null>(null);
	const [reportingYear, setReportingYear] = useState<number>(() =>
		Math.max(BRREG_START_YEAR, new Date().getFullYear() - 1),
	);
	const [scopeMode, setScopeMode] = useState<"joined_in_year" | "cumulative_until_cutoff" | "custom_range">("joined_in_year");
	const [customStart, setCustomStart] = useState<string>("");
	const [customEnd, setCustomEnd] = useState<string>("");
	const [verificationScope, setVerificationScope] = useState<
		"all_non_blocked" | "unverified_only" | "unverified_and_followup"
	>("all_non_blocked");
	const [batchRemarks, setBatchRemarks] = useState<string>("");

	const [verifying, setVerifying] = useState(false);
	const [actionLoading, setActionLoading] = useState(false);
	const [verificationResult, setVerificationResult] = useState<CrosscheckResults | null>(null);
	const [flaggedDrafts, setFlaggedDrafts] = useState<Record<string, FlaggedDraftEdit>>({});
	const [promoteGeneralToActive, setPromoteGeneralToActive] = useState<boolean>(true);
	const [emailDispatchMode, setEmailDispatchMode] = useState<"queue" | "send_now">("queue");
	const [applyFlaggedEnabled, setApplyFlaggedEnabled] = useState<boolean>(true);
	const [applyCleanEnabled, setApplyCleanEnabled] = useState<boolean>(true);
	const [verificationError, setVerificationError] = useState<string | null>(null);
	const [verificationActionMessage, setVerificationActionMessage] = useState<string | null>(null);
	const [copiedChildrenPNs, setCopiedChildrenPNs] = useState(false);

	// Logs
	const [editingLogId, setEditingLogId] = useState<string | null>(null);
	const [editingLogRemark, setEditingLogRemark] = useState<string>("");
	const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

	// Pending OTP-protected export request
	const [pendingExport, setPendingExport] = useState<{
		exportType: MembershipExportType;
		title: string;
		execute: (verificationToken: string) => Promise<void>;
	} | null>(null);

	const fetchDashboard = useCallback(async () => {
		setDashboardLoading(true);
		try {
			const res = await fetch(`/api/membership/brreg-dashboard?year=${encodeURIComponent(dashboardYear)}`);
			if (res.ok) {
				const data = await res.json();
				setDashboard(data);
			}
		} catch (err) {
			console.error("Failed to fetch BRREG dashboard:", err);
		} finally {
			setDashboardLoading(false);
		}
	}, [dashboardYear]);

	useEffect(() => {
		fetchDashboard();
	}, [fetchDashboard]);

	const executeCsvDownload = async (url: string, fallbackName: string, verificationToken: string) => {
		try {
			const res = await fetch(url, {
				headers: {
					[EXPORT_VERIFICATION_HEADER]: verificationToken,
				},
			});
			if (!res.ok) {
				const data = await res.json().catch(() => ({}));
				throw new Error(data.error || "Download failed");
			}
			const disposition = res.headers.get("content-disposition");
			let filename = fallbackName;
			if (disposition) {
				const match = disposition.match(/filename="?([^"]+)"?/);
				if (match) filename = match[1];
			}
			const blob = await res.blob();
			const blobUrl = window.URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = blobUrl;
			a.download = filename;
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(blobUrl);
			document.body.removeChild(a);
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "CSV download failed");
			throw err;
		}
	};

	const triggerCsvDownload = (url: string, fallbackName: string) => {
		setPendingExport({
			exportType: "download_members_csv",
			title: `Export ${fallbackName}`,
			execute: (token) => executeCsvDownload(url, fallbackName, token),
		});
	};

	const downloadYearlySummaryCsv = () => {
		if (!dashboard || dashboard.yearlySummary.length === 0) return;
		const headers = [
			"Year",
			"Joined",
			"Verified",
			"Pending",
			"Follow-up Needed",
			"Rejected",
			"Children",
			"General",
			"Active",
			"Executive",
			"Advisor",
			"UTGATT",
			"D-NUMMER",
			"DOBBELT MEDLEMSKAP",
			"UGYLDIG",
			"OTHER",
			"BRREG GYLDIG",
			"BRREG UTGATT",
			"Remarks",
		];
		const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
		const lines = [
			headers.map(esc).join(","),
			...dashboard.yearlySummary.map((row) =>
				[
					row.year,
					row.joinedCount,
					row.verifiedCount,
					row.pendingCount,
					row.followUpCount,
					row.rejectedCount,
					row.typeCounts?.Children ?? 0,
					row.typeCounts?.General ?? 0,
					row.typeCounts?.Active ?? 0,
					row.typeCounts?.Executive ?? 0,
					row.typeCounts?.Advisor ?? 0,
					row.reasonCounts?.UTGATT ?? 0,
					row.reasonCounts?.D_NUMMER ?? 0,
					row.reasonCounts?.DOBBELT_MEDLEMSKAP ?? 0,
					row.reasonCounts?.UGYLDIG ?? 0,
					row.reasonCounts?.OTHER ?? 0,
					row.latestBatch?.brregGyldigCount ?? "",
					row.latestBatch?.brregUtgattCount ?? "",
					row.latestBatch?.remarks ?? "",
				]
					.map(esc)
					.join(","),
			),
		].join("\n");

		const blob = new Blob(["\uFEFF" + lines], { type: "text/csv;charset=utf-8;" });
		const url = window.URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `brreg-year-report-${new Date().toISOString().split("T")[0]}.csv`;
		document.body.appendChild(a);
		a.click();
		window.URL.revokeObjectURL(url);
		document.body.removeChild(a);
	};

	const handleRunExportAction = () => {
		const yrParam = dashboardYear !== "all" ? `&year=${dashboardYear}` : "";
		if (exportAction === "summary") {
			downloadYearlySummaryCsv();
		} else if (exportAction === "followup") {
			triggerCsvDownload(
				`/api/membership/download-csv?osloStatus=follow_up_needed${yrParam}`,
				"members_followup_needed.csv",
			);
		} else if (exportAction === "needs_action") {
			triggerCsvDownload(
				`/api/membership/download-csv?osloStatus=needs_action${yrParam}`,
				"members_action_needed.csv",
			);
		} else if (exportAction === "submission") {
			triggerCsvDownload(
				`/api/membership/download-csv?excludeBlocked=1&preset=brreg_submission${yrParam}`,
				`brreg_submission_${dashboardYear}.csv`,
			);
		}
	};

	const handleVerificationFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const inputEl = e.target;
		const selectedFile = inputEl.files?.[0];
		if (!selectedFile) {
			setVerificationFile(null);
			return;
		}

		if (!isCsvFile(selectedFile)) {
			setVerificationError("Please select a CSV file");
			setVerificationFile(null);
			setVerificationResult(null);
			setVerificationActionMessage(null);
			inputEl.value = "";
			return;
		}

		try {
			const text = await selectedFile.text();
			const columnValidation = validateBrregCsvColumns(text);
			if (!columnValidation.valid) {
				setVerificationError(columnValidation.error || MISSING_FODSELSNUMMER_COLUMN_ERROR);
				setVerificationFile(null);
				setVerificationResult(null);
				setVerificationActionMessage(null);
				inputEl.value = "";
				return;
			}

			setVerificationFile(selectedFile);
			setVerificationError(null);
			setVerificationResult(null);
			setVerificationActionMessage(null);
		} catch {
			setVerificationError("Failed to read the selected CSV file");
			setVerificationFile(null);
			setVerificationResult(null);
			setVerificationActionMessage(null);
			inputEl.value = "";
		}
	};

	const initFlaggedDrafts = (flaggedList: FlaggedMemberRow[], mode: "smart" | "follow_up_needed" | "rejected") => {
		const next: Record<string, FlaggedDraftEdit> = {};
		for (const item of flaggedList) {
			next[item._id] = {
				targetStatus: mode === "smart" ? item.recommendedStatus : mode,
				remark: item.reason,
				applyReplacementPN: Boolean(item.replacementPersonalNumber && !item.replacementConflict),
			};
		}
		setFlaggedDrafts(next);
	};

	const handleCrosscheckVerification = async () => {
		if (!verificationFile) {
			setVerificationError("Select a BRREG CSV file first");
			return;
		}

		setVerifying(true);
		setVerificationError(null);
		setVerificationActionMessage(null);

		try {
			const formData = new FormData();
			formData.append("file", verificationFile);
			formData.append("reportingYear", String(reportingYear));
			formData.append("scopeMode", scopeMode);
			formData.append("scope", verificationScope);
			if (scopeMode === "custom_range") {
				if (customStart) formData.append("periodStart", customStart);
				if (customEnd) formData.append("periodEnd", customEnd);
			}
			if (batchRemarks.trim()) formData.append("remarks", batchRemarks.trim());

			const response = await fetch("/api/membership/verification-crosscheck", {
				method: "POST",
				body: formData,
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || "Crosscheck failed");

			setVerificationResult(data.results);
			setApplyFlaggedEnabled((data.results.flaggedList || []).length > 0);
			setApplyCleanEnabled((data.results.cleanList || []).length > 0);
			initFlaggedDrafts(data.results.flaggedList || [], "smart");
			fetchDashboard();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Crosscheck failed");
		} finally {
			setVerifying(false);
		}
	};

	const handleApplyCrosscheck = async () => {
		if (!verificationResult) return;
		const applyFlagged = applyFlaggedEnabled && verificationResult.flaggedList.length > 0;
		const applyClean = applyCleanEnabled && verificationResult.cleanList.length > 0;
		if (!applyFlagged && !applyClean) {
			setVerificationError("Select at least one group (Flagged or Clean) to apply.");
			return;
		}

		setActionLoading(true);
		setVerificationError(null);
		setVerificationActionMessage(null);

		try {
			const flaggedItems = applyFlagged
				? verificationResult.flaggedList.map((member) => {
						const draft = flaggedDrafts[member._id];
						return {
							memberId: member._id,
							personalNumber: member.personalNumber,
							targetStatus: draft?.targetStatus || member.recommendedStatus,
							reasonCode: member.reasonCode,
							rawStatus: member.rawStatus,
							additionalInfo: member.additionalInfo,
							remark: draft?.remark ?? member.reason,
							applyReplacementPN: draft?.applyReplacementPN ?? false,
							replacementPersonalNumber: member.replacementPersonalNumber,
						};
					})
				: [];

			const cleanMemberIds = applyClean ? verificationResult.cleanList.map((m) => m._id) : [];

			const res = await fetch("/api/membership/brreg-apply", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					batchId: verificationResult.batchId,
					reportingYear: verificationResult.reportingYear,
					remarks: batchRemarks,
					applyFlagged,
					applyClean,
					flaggedItems,
					cleanMemberIds,
					promoteGeneralToActive,
					emailDispatchMode,
				}),
			});

			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to apply BRREG results");

			setVerificationActionMessage(data.results.message);
			await fetchDashboard();
			onMembersUpdated?.();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Failed to apply BRREG results");
		} finally {
			setActionLoading(false);
		}
	};

	const handleSendFlaggedFollowupEmails = async () => {
		if (!verificationResult || verificationResult.flaggedList.length === 0) return;

		setActionLoading(true);
		setVerificationError(null);
		setVerificationActionMessage(null);
		try {
			const flaggedMembers = verificationResult.flaggedList.map((m) => ({
				personalNumber: m.personalNumber,
				reason: flaggedDrafts[m._id]?.remark || m.reason,
			}));
			const res = await fetch("/api/membership/send-verification-followup", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ flaggedMembers }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to send follow-up emails");
			setVerificationActionMessage(data.results.message);
			fetchDashboard();
			onMembersUpdated?.();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Failed to send follow-up emails");
		} finally {
			setActionLoading(false);
		}
	};

	const handleExportFlagged = (
		subset?: Array<{ personalNumber: string; reason?: string; remark?: string }>,
		filenamePrefix: string = "brreg-flagged",
	) => {
		const targetList = subset || verificationResult?.flaggedList || [];
		if (targetList.length === 0) return;

		setPendingExport({
			exportType: "export_flagged_members",
			title: "Export BRREG Flagged Members",
			execute: async (verificationToken: string) => {
				try {
					const flaggedMembers = targetList.map((m) => ({
						personalNumber: m.personalNumber,
						reason: ("remark" in m ? m.remark : undefined) || ("reason" in m ? m.reason : undefined) || "",
					}));
					const res = await fetch("/api/membership/export-unverified", {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
							[EXPORT_VERIFICATION_HEADER]: verificationToken,
						},
						body: JSON.stringify({ flaggedMembers }),
					});
					if (!res.ok) {
						const data = await res.json().catch(() => ({}));
						throw new Error(data.error || "Export failed");
					}
					const blob = await res.blob();
					const url = window.URL.createObjectURL(blob);
					const a = document.createElement("a");
					a.href = url;
					a.download = `${filenamePrefix}-${new Date().toISOString().split("T")[0]}.csv`;
					document.body.appendChild(a);
					a.click();
					window.URL.revokeObjectURL(url);
					document.body.removeChild(a);
				} catch (err) {
					setVerificationError(err instanceof Error ? err.message : "Export failed");
					throw err;
				}
			},
		});
	};

	const handleCopyChildrenPNs = async (childrenList: FlaggedMemberRow[]) => {
		if (childrenList.length === 0) return;
		try {
			await navigator.clipboard.writeText(childrenList.map((c) => c.personalNumber).join("\n"));
			setCopiedChildrenPNs(true);
			setTimeout(() => setCopiedChildrenPNs(false), 2000);
		} catch {
			setVerificationError("Could not copy personal numbers");
		}
	};

	const handleSendQueuedApprovalEmails = async () => {
		setSendingEmailBatch(true);
		setEmailBatchMessage(null);
		setVerificationError(null);
		try {
			const res = await fetch("/api/membership/send-approval-emails", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ batchSize: emailBatchSize, language: emailLanguage }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to send login emails");
			setEmailBatchMessage(data.results.message);
			fetchDashboard();
			onMembersUpdated?.();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Failed to send login emails");
		} finally {
			setSendingEmailBatch(false);
		}
	};

	const handleSaveLogRemark = async (batchId: string) => {
		try {
			const res = await fetch("/api/membership/brreg-dashboard", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ batchId, remarks: editingLogRemark }),
			});
			if (!res.ok) throw new Error("Failed to save remark");
			setEditingLogId(null);
			fetchDashboard();
		} catch (err) {
			setVerificationError(err instanceof Error ? err.message : "Failed to save remark");
		}
	};

	const selectableYears = getAvailableReportingYears(dashboard?.availableYears || []);

	return (
		<div className="space-y-6">
			{/* Pending Login Setup Email Queue (only shown when queued) */}
			{(dashboard?.pendingApprovalEmailCount ?? 0) > 0 && (
				<div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
					<div>
						<div className="flex items-center gap-2 text-sm font-medium text-gray-900">
							<Send className="w-4 h-4 text-emerald-600" />
							Login Email Queue: {dashboard?.pendingApprovalEmailCount} Active member(s) pending
						</div>
						{emailBatchMessage && (
							<div className="text-xs text-emerald-700 mt-1">{emailBatchMessage}</div>
						)}
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<select
							value={emailBatchSize}
							onChange={(e) => setEmailBatchSize(Number(e.target.value))}
							className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
						>
							<option value={20}>20 / batch</option>
							<option value={40}>40 / batch</option>
							<option value={80}>80 / batch</option>
						</select>
						<select
							value={emailLanguage}
							onChange={(e) => setEmailLanguage(e.target.value as "auto" | "ne" | "en")}
							className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-md bg-white"
						>
							<option value="auto">Member preference</option>
							<option value="en">Force English</option>
							<option value="ne">Force Nepali</option>
						</select>
						<Button size="sm" onClick={handleSendQueuedApprovalEmails} disabled={sendingEmailBatch}>
							<Mail className="w-3.5 h-3.5 mr-1.5" />
							{sendingEmailBatch ? "Sending..." : "Send Next Batch"}
						</Button>
					</div>
				</div>
			)}

			{/* Overview & Year-Wise Report */}
			<Card className="border-gray-200 shadow-sm">
				<CardHeader className="pb-4 border-b border-gray-100">
					<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
						<CardTitle className="text-lg font-semibold text-gray-900">
							Status &amp; Year-Wise Report
						</CardTitle>
						<div className="flex flex-wrap items-center gap-2">
							<select
								value={dashboardYear}
								onChange={(e) => setDashboardYear(e.target.value)}
								className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
							>
								<option value="all">All Years</option>
								{(dashboard?.availableYears || []).map((yr) => (
									<option key={yr} value={String(yr)}>
										{yr}
									</option>
								))}
							</select>
							<div className="flex items-center">
								<select
									value={exportAction}
									onChange={(e) => setExportAction(e.target.value)}
									className="px-3 py-1.5 text-sm border border-gray-300 rounded-l-lg bg-white"
								>
									<option value="followup">Follow-up Needed CSV</option>
									<option value="needs_action">Follow-up + Rejected CSV</option>
									<option value="submission">BRREG Submission CSV</option>
									<option value="summary">Year-Wise Summary CSV</option>
								</select>
								<Button
									variant="outline"
									size="sm"
									onClick={handleRunExportAction}
									className="rounded-l-none border-l-0 h-[34px]"
								>
									<Download className="w-3.5 h-3.5 mr-1.5" />
									Export
								</Button>
							</div>
							<Button variant="ghost" size="sm" onClick={fetchDashboard} disabled={dashboardLoading}>
								<RefreshCw className={`w-4 h-4 ${dashboardLoading ? "animate-spin" : ""}`} />
							</Button>
						</div>
					</div>
				</CardHeader>
				<CardContent className="pt-5 space-y-5">
					{dashboard ? (
						<>
							{/* Stat Strip */}
							<div className="grid grid-cols-2 md:grid-cols-5 gap-3">
								{[
									{ label: "Total", value: dashboard.totalMembers, osloStatus: "", accent: "text-gray-900" },
									{ label: "Verified", value: dashboard.brregCounts.verified, osloStatus: "verified", accent: "text-emerald-700" },
									{ label: "Pending", value: dashboard.brregCounts.pending, osloStatus: "pending", accent: "text-amber-700" },
									{ label: "Follow-up", value: dashboard.brregCounts.follow_up_needed, osloStatus: "follow_up_needed", accent: "text-orange-700" },
									{ label: "Rejected", value: dashboard.brregCounts.rejected, osloStatus: "rejected", accent: "text-brand_secondary" },
								].map((stat) => (
									<button
										key={stat.label}
										type="button"
										onClick={() =>
											onJumpToFilteredMembers?.({
												year: dashboardYear === "all" ? "" : dashboardYear,
												osloStatus: stat.osloStatus,
											})
										}
										className="text-left p-3.5 rounded-lg border border-gray-200 bg-gray-50/50 hover:bg-gray-100/70 transition"
									>
										<div className="text-xs text-gray-500">{stat.label}</div>
										<div className={`text-2xl font-semibold mt-0.5 ${stat.accent}`}>{stat.value}</div>
									</button>
								))}
							</div>

							{/* Rejection Reasons Strip */}
							<div className="flex flex-wrap items-center gap-2">
								<span className="text-xs font-medium text-gray-500 mr-1">Reasons:</span>
								{BRREG_REASON_CODES.map((code) => {
									const cfg = BRREG_REASON_CONFIG[code];
									const count = dashboard.reasonCounts[code] || 0;
									return (
										<button
											key={code}
											type="button"
											disabled={count === 0}
											onClick={() =>
												onJumpToFilteredMembers?.({
													year: dashboardYear === "all" ? "" : dashboardYear,
													brregReason: code,
												})
											}
											className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition ${
												count > 0
													? `${cfg.badgeClass} hover:opacity-80`
													: "bg-gray-50 text-gray-400 border-gray-200 cursor-default"
											}`}
										>
											<span>{cfg.shortLabel}</span>
											<strong>{count}</strong>
										</button>
									);
								})}
							</div>

							{/* Year-Wise Report Table */}
							<div className="border border-gray-200 rounded-lg overflow-hidden">
								<div className="overflow-x-auto">
									<table className="w-full text-sm">
										<thead className="bg-gray-50 text-xs text-gray-600 border-b border-gray-200">
											<tr>
												<th className="text-left px-3 py-2.5 font-medium">Year</th>
												<th className="text-right px-3 py-2.5 font-medium">Joined</th>
												<th className="text-right px-3 py-2.5 font-medium">Verified</th>
												<th className="text-right px-3 py-2.5 font-medium">Pending</th>
												<th className="text-right px-3 py-2.5 font-medium">Follow-up</th>
												<th className="text-right px-3 py-2.5 font-medium">Rejected</th>
												<th className="text-left px-3 py-2.5 font-medium">BRREG Totals</th>
												<th className="text-right px-3 py-2.5 font-medium">Actions</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-gray-100">
											{dashboard.yearlySummary.map((row) => {
												const isOpen = expandedYear === row.year;
												return (
													<React.Fragment key={row.year}>
														<tr className="hover:bg-gray-50/70">
															<td className="px-3 py-2.5 font-medium text-gray-900">
																<button
																	type="button"
																	onClick={() => setExpandedYear(isOpen ? null : row.year)}
																	className="inline-flex items-center gap-1.5 hover:underline"
																>
																	{isOpen ? (
																		<ChevronDown className="w-3.5 h-3.5 text-gray-500" />
																	) : (
																		<ChevronRight className="w-3.5 h-3.5 text-gray-500" />
																	)}
																	{row.year}
																</button>
															</td>
															<td className="px-3 py-2.5 text-right font-semibold">{row.joinedCount}</td>
															<td className="px-3 py-2.5 text-right text-emerald-700">{row.verifiedCount}</td>
															<td className="px-3 py-2.5 text-right text-amber-700">{row.pendingCount}</td>
															<td className="px-3 py-2.5 text-right text-orange-700">{row.followUpCount}</td>
															<td className="px-3 py-2.5 text-right text-brand_secondary">{row.rejectedCount}</td>
															<td className="px-3 py-2.5 text-xs text-gray-600">
																{row.latestBatch ? (
																	<span>
																		GYLDIG: {row.latestBatch.brregGyldigCount ?? row.latestBatch.cleanCount} / UTGÅTT:{" "}
																		{row.latestBatch.brregUtgattCount ?? row.latestBatch.flaggedCount}
																	</span>
																) : (
																	<span className="text-gray-400">—</span>
																)}
															</td>
															<td className="px-3 py-2.5 text-right">
																<div className="inline-flex items-center gap-1">
																	<Button
																		type="button"
																		variant="ghost"
																		size="sm"
																		onClick={() =>
																			onJumpToFilteredMembers?.({
																				year: String(row.year),
																				osloStatus: "",
																			})
																		}
																		className="h-7 px-2 text-xs"
																	>
																		Members
																	</Button>
																	<Button
																		type="button"
																		variant="outline"
																		size="sm"
																		onClick={() =>
																			triggerCsvDownload(
																				`/api/membership/download-csv?year=${row.year}`,
																				`members_${row.year}.csv`,
																			)
																		}
																		className="h-7 px-2 text-xs"
																	>
																		CSV
																	</Button>
																	<Button
																		type="button"
																		variant="outline"
																		size="sm"
																		onClick={() =>
																			triggerCsvDownload(
																				`/api/membership/download-csv?year=${row.year}&osloStatus=needs_action`,
																				`members_${row.year}_followup.csv`,
																			)
																		}
																		className="h-7 px-2 text-xs"
																	>
																		Follow-up
																	</Button>
																</div>
															</td>
														</tr>
														{isOpen && (
															<tr className="bg-gray-50/70">
																<td colSpan={8} className="px-4 py-3 text-xs text-gray-700 space-y-2">
																	<div className="flex flex-wrap gap-4">
																		<div>
																			<span className="font-medium text-gray-900">Categories: </span>
																			{MEMBERSHIP_TYPES.map((t) => `${t}: ${row.typeCounts?.[t] ?? 0}`).join(" • ")}
																		</div>
																	</div>
																	<div className="flex flex-wrap gap-4">
																		<div>
																			<span className="font-medium text-gray-900">Reasons: </span>
																			{BRREG_REASON_CODES.map(
																				(c) => `${BRREG_REASON_CONFIG[c].shortLabel}: ${row.reasonCounts?.[c] ?? 0}`,
																			).join(" • ")}
																		</div>
																	</div>
																	{row.latestBatch?.remarks && (
																		<div>
																			<span className="font-medium text-gray-900">Latest Remark: </span>
																			{row.latestBatch.remarks}
																		</div>
																	)}
																</td>
															</tr>
														)}
													</React.Fragment>
												);
											})}
										</tbody>
									</table>
								</div>
							</div>
						</>
					) : (
						<div className="flex justify-center py-6">
							<UniversalLoader size="sm" text="Loading..." />
						</div>
					)}
				</CardContent>
			</Card>

			{/* BRREG Crosscheck Upload */}
			<Card className="border-gray-200 shadow-sm">
				<CardHeader className="pb-4 border-b border-gray-100">
					<CardTitle className="text-lg font-semibold text-gray-900">
						BRREG Crosscheck
					</CardTitle>
				</CardHeader>
				<CardContent className="pt-5 space-y-4">
					<div className="grid grid-cols-1 md:grid-cols-3 gap-3">
						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Reporting Year</label>
							<select
								value={reportingYear}
								onChange={(e) => setReportingYear(Number(e.target.value))}
								className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
							>
								{selectableYears.map((yr) => (
									<option key={yr} value={yr}>
										{yr}
									</option>
								))}
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Date Cutoff</label>
							<select
								value={scopeMode}
								onChange={(e) =>
									setScopeMode(
										e.target.value as "joined_in_year" | "cumulative_until_cutoff" | "custom_range",
									)
								}
								className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
							>
								<option value="joined_in_year">Joined in {reportingYear} (Jan 1 – Dec 31)</option>
								<option value="cumulative_until_cutoff">Up to Dec 31, {reportingYear}</option>
								<option value="custom_range">Custom Date Range</option>
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Member Scope</label>
							<select
								value={verificationScope}
								onChange={(e) =>
									setVerificationScope(
										e.target.value as "all_non_blocked" | "unverified_only" | "unverified_and_followup",
									)
								}
								className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
							>
								<option value="all_non_blocked">All Non-Blocked</option>
								<option value="unverified_only">Unverified / Pending Only</option>
								<option value="unverified_and_followup">Pending + Follow-up + Rejected</option>
							</select>
						</div>
					</div>

					{scopeMode === "custom_range" && (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
							<div>
								<label className="block text-xs font-medium text-gray-700 mb-1">Joined From</label>
								<input
									type="date"
									value={customStart}
									onChange={(e) => setCustomStart(e.target.value)}
									className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
								/>
							</div>
							<div>
								<label className="block text-xs font-medium text-gray-700 mb-1">Joined Until</label>
								<input
									type="date"
									value={customEnd}
									onChange={(e) => setCustomEnd(e.target.value)}
									className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
								/>
							</div>
						</div>
					)}

					<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">
								BRREG CSV (Fødselsnummber, Status, Tilleggsinfo)
							</label>
							<input
								type="file"
								accept=".csv"
								onChange={handleVerificationFileChange}
								className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-gray-300 file:text-xs file:font-medium file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
							/>
						</div>
						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Remarks</label>
							<input
								type="text"
								value={batchRemarks}
								onChange={(e) => setBatchRemarks(e.target.value)}
								placeholder="Batch remark for log & member history"
								className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
							/>
						</div>
					</div>

					<div className="flex justify-end">
						<Button
							onClick={handleCrosscheckVerification}
							disabled={!verificationFile || verifying || actionLoading}
						>
							<Search className="w-4 h-4 mr-1.5" />
							{verifying ? "Checking..." : "Run Crosscheck"}
						</Button>
					</div>

					{verificationError && (
						<Alert variant="destructive">
							<AlertCircle className="h-4 w-4" />
							<AlertDescription>{verificationError}</AlertDescription>
						</Alert>
					)}

					{verificationActionMessage && (
						<Alert className="border-emerald-200 bg-emerald-50 text-emerald-900">
							<AlertDescription>{verificationActionMessage}</AlertDescription>
						</Alert>
					)}

					{verificationResult && (
						<div className="space-y-4 pt-2 border-t border-gray-200">
							{/* Tally Summary Bar */}
							<div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
								<div className="flex flex-wrap items-center gap-4">
									<span>
										In Scope ({verificationResult.reportingYear}):{" "}
										<strong>{verificationResult.totalScopedMembers}</strong>
									</span>
									<span className="text-emerald-700">
										GYLDIG (Clean): <strong>{verificationResult.cleanCount}</strong>
									</span>
									<span className="text-brand_secondary">
										UTGÅTT / Flagged: <strong>{verificationResult.flaggedCount}</strong>
									</span>
									{verificationResult.excludedAfterCutoffCount > 0 && (
										<span className="text-gray-600">
											Post-cutoff excluded: <strong>{verificationResult.excludedAfterCutoffCount}</strong>
										</span>
									)}
								</div>
							</div>

							{/* Flagged Table */}
							{verificationResult.flaggedList.length > 0 && (
								<div className="border border-gray-200 rounded-lg overflow-hidden">
									<div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
										<div className="text-sm font-medium text-gray-900">
											Flagged ({verificationResult.flaggedList.length})
											{verificationResult.flaggedChildrenList.length > 0 && (
												<span className="ml-2 text-xs text-gray-500">
													({verificationResult.flaggedChildrenList.length} Children)
												</span>
											)}
										</div>
										<div className="flex flex-wrap items-center gap-1.5">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => initFlaggedDrafts(verificationResult.flaggedList, "smart")}
												className="h-7 text-xs"
											>
												Auto Status
											</Button>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() =>
													initFlaggedDrafts(verificationResult.flaggedList, "follow_up_needed")
												}
												className="h-7 text-xs"
											>
												All Follow-up
											</Button>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => initFlaggedDrafts(verificationResult.flaggedList, "rejected")}
												className="h-7 text-xs"
											>
												All Rejected
											</Button>
											{verificationResult.flaggedChildrenList.length > 0 && (
												<Button
													type="button"
													variant="outline"
													size="sm"
													onClick={() => handleCopyChildrenPNs(verificationResult.flaggedChildrenList)}
													className="h-7 text-xs"
												>
													<Copy className="w-3 h-3 mr-1" />
													{copiedChildrenPNs ? "Copied" : "Copy Children PNs"}
												</Button>
											)}
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => handleExportFlagged()}
												className="h-7 text-xs"
											>
												<FileDown className="w-3 h-3 mr-1" />
												Export Flagged
											</Button>
											<AlertDialog>
												<AlertDialogTrigger asChild>
													<Button type="button" variant="outline" size="sm" className="h-7 text-xs">
														<Mail className="w-3 h-3 mr-1" />
														Email Flagged
													</Button>
												</AlertDialogTrigger>
												<AlertDialogContent>
													<AlertDialogHeader>
														<AlertDialogTitle>Send Follow-up Emails?</AlertDialogTitle>
														<AlertDialogDescription>
															Send BRREG follow-up instructions to {verificationResult.flaggedList.length} flagged member(s), deduplicated by email.
														</AlertDialogDescription>
													</AlertDialogHeader>
													<AlertDialogFooter>
														<AlertDialogCancel>Cancel</AlertDialogCancel>
														<AlertDialogAction onClick={handleSendFlaggedFollowupEmails}>
															Send
														</AlertDialogAction>
													</AlertDialogFooter>
												</AlertDialogContent>
											</AlertDialog>
										</div>
									</div>

									<div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
										{verificationResult.flaggedList.map((member) => {
											const draft = flaggedDrafts[member._id] || {
												targetStatus: member.recommendedStatus,
												remark: member.reason,
												applyReplacementPN: false,
											};
											const reasonCfg = getBrregReasonConfig(member.reasonCode);
											return (
												<div key={member._id} className="p-3 space-y-2 bg-white">
													<div className="flex flex-wrap items-center justify-between gap-2">
														<div className="text-sm">
															<span className="font-medium text-gray-900">
																{member.firstName} {member.lastName}
															</span>{" "}
															<code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">
																{member.personalNumber}
															</code>
															<span className="text-xs text-gray-500 ml-2">
																{member.membershipType} / {member.membershipStatus}
																{(() => {
																	const catCfg = getChildAgeCategoryConfig(getChildCategoryFromPersonalNumber(member.personalNumber));
																	return catCfg ? ` · ${catCfg.shortLabel}` : "";
																})()}
															</span>
														</div>
														<div className="flex items-center gap-2">
															{reasonCfg && (
																<Badge variant="outline" className={`text-xs ${reasonCfg.badgeClass}`}>
																	{reasonCfg.shortLabel}
																</Badge>
															)}
															<select
																value={draft.targetStatus}
																onChange={(e) =>
																	setFlaggedDrafts((prev) => ({
																		...prev,
																		[member._id]: {
																			...draft,
																			targetStatus: e.target.value as OsloVerificationStatus,
																		},
																	}))
																}
																className="px-2 py-1 text-xs border border-gray-300 rounded bg-white"
															>
																<option value="follow_up_needed">Follow-up Needed</option>
																<option value="rejected">BRREG Rejected</option>
																<option value="pending">Pending</option>
																<option value="verified">Verified</option>
															</select>
														</div>
													</div>

													{member.additionalInfo && (
														<div className="text-xs text-gray-600">
															<strong>Tilleggsinfo:</strong> {member.additionalInfo}
														</div>
													)}

													{member.replacementPersonalNumber && (
														<div className="flex flex-wrap items-center gap-2 text-xs bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded">
															<span>
																New PN in Tilleggsinfo:{" "}
																<code className="font-mono font-semibold">
																	{member.replacementPersonalNumber}
																</code>
															</span>
															{member.replacementConflict ? (
																<span className="text-brand_secondary font-medium">
																	(Duplicate in DB)
																</span>
															) : (
																<label className="flex items-center gap-1.5 cursor-pointer font-medium">
																	<input
																		type="checkbox"
																		checked={draft.applyReplacementPN}
																		onChange={(e) =>
																			setFlaggedDrafts((prev) => ({
																				...prev,
																				[member._id]: {
																					...draft,
																					applyReplacementPN: e.target.checked,
																				},
																			}))
																		}
																	/>
																	Update PN
																</label>
															)}
														</div>
													)}

													<input
														type="text"
														value={draft.remark}
														onChange={(e) =>
															setFlaggedDrafts((prev) => ({
																...prev,
																[member._id]: { ...draft, remark: e.target.value },
															}))
														}
														placeholder="Remark..."
														className="w-full px-2.5 py-1 text-xs border border-gray-300 rounded"
													/>
												</div>
											);
										})}
									</div>
								</div>
							)}

							{/* Apply Controls */}
							<div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3">
								<div className="flex flex-wrap items-center gap-4 text-xs text-gray-700">
									{verificationResult.flaggedList.length > 0 && (
										<label className="flex items-center gap-1.5 cursor-pointer font-medium">
											<input
												type="checkbox"
												checked={applyFlaggedEnabled}
												onChange={(e) => setApplyFlaggedEnabled(e.target.checked)}
											/>
											Update Flagged ({verificationResult.flaggedList.length})
										</label>
									)}
									{verificationResult.cleanList.length > 0 && (
										<label className="flex items-center gap-1.5 cursor-pointer font-medium">
											<input
												type="checkbox"
												checked={applyCleanEnabled}
												onChange={(e) => setApplyCleanEnabled(e.target.checked)}
											/>
											Verify Clean ({verificationResult.cleanList.length}:{" "}
											{verificationResult.cleanSummary.toPromoteToActive} General,{" "}
											{verificationResult.cleanSummary.childrenToVerify} Children,{" "}
											{verificationResult.cleanSummary.alreadyApprovedToVerify} Active)
										</label>
									)}
								</div>

								{applyCleanEnabled && verificationResult.cleanSummary.toPromoteToActive > 0 && (
									<div className="flex flex-wrap items-center gap-3 text-xs">
										<label className="flex items-center gap-1.5 cursor-pointer">
											<input
												type="checkbox"
												checked={promoteGeneralToActive}
												onChange={(e) => setPromoteGeneralToActive(e.target.checked)}
											/>
											Promote General ({ADULT_MINIMUM_AGE}+) to Active
										</label>
										{promoteGeneralToActive && (
											<select
												value={emailDispatchMode}
												onChange={(e) => setEmailDispatchMode(e.target.value as "queue" | "send_now")}
												className="px-2.5 py-1 border border-gray-300 rounded bg-white text-xs"
											>
												<option value="queue">Queue login setup emails</option>
												<option value="send_now">Send first 20 now + queue rest</option>
											</select>
										)}
									</div>
								)}

								<div className="flex justify-end">
									<AlertDialog>
										<AlertDialogTrigger asChild>
											<Button disabled={actionLoading || (!applyFlaggedEnabled && !applyCleanEnabled)}>
												{actionLoading ? "Applying..." : "Apply Crosscheck"}
											</Button>
										</AlertDialogTrigger>
										<AlertDialogContent>
											<AlertDialogHeader>
												<AlertDialogTitle>
													Apply {verificationResult.reportingYear} BRREG Crosscheck?
												</AlertDialogTitle>
												<AlertDialogDescription>
													Updates {applyFlaggedEnabled ? verificationResult.flaggedList.length : 0} flagged and{" "}
													{applyCleanEnabled ? verificationResult.cleanList.length : 0} clean member(s).{" "}
													{verificationResult.excludedAfterCutoffCount > 0
														? `${verificationResult.excludedAfterCutoffCount} post-cutoff member(s) stay Pending.`
														: ""}
												</AlertDialogDescription>
											</AlertDialogHeader>
											<AlertDialogFooter>
												<AlertDialogCancel>Cancel</AlertDialogCancel>
												<AlertDialogAction onClick={handleApplyCrosscheck}>Apply</AlertDialogAction>
											</AlertDialogFooter>
										</AlertDialogContent>
									</AlertDialog>
								</div>
							</div>

							{/* Unmatched / Out of Scope */}
							{(verificationResult.outOfScopeCsvEntries.length > 0 ||
								verificationResult.unmatchedCsvEntries.length > 0 ||
								verificationResult.malformedCsvEntries.length > 0) && (
								<div className="border border-gray-200 rounded-lg p-3 bg-gray-50 text-xs text-gray-700 space-y-1 max-h-36 overflow-y-auto">
									<div className="font-medium text-gray-900">
										Unmatched / Out-of-Scope CSV Rows ({verificationResult.outOfScopeCsvEntries.length} out-of-scope,{" "}
										{verificationResult.unmatchedCsvEntries.length} not in DB,{" "}
										{verificationResult.malformedCsvEntries.length} invalid)
									</div>
									{verificationResult.outOfScopeCsvEntries.map((e, i) => (
										<div key={`o-${i}`}>
											[{e.bucket}] {e.memberName} ({e.personalNumber}) — {e.reason}
										</div>
									))}
									{verificationResult.unmatchedCsvEntries.map((e, i) => (
										<div key={`u-${i}`}>
											[Not in DB] {e.personalNumber} — {e.reason}
										</div>
									))}
									{verificationResult.malformedCsvEntries.map((e, i) => (
										<div key={`m-${i}`}>
											Row {e.rowNumber}: {e.rawValue} — {e.reason}
										</div>
									))}
								</div>
							)}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Verification Logs */}
			<Card className="border-gray-200 shadow-sm">
				<CardHeader className="pb-4 border-b border-gray-100">
					<CardTitle className="text-lg font-semibold text-gray-900">
						Verification Logs ({dashboard?.batches?.length ?? 0})
					</CardTitle>
				</CardHeader>
				<CardContent className="pt-4">
					{dashboard && dashboard.batches.length > 0 ? (
						<div className="divide-y divide-gray-200">
							{dashboard.batches.map((batch) => {
								const isExpanded = expandedLogId === batch._id;
								const isEditingRemark = editingLogId === batch._id;
								return (
									<div key={batch._id} className="py-3 space-y-2">
										<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
											<div className="flex flex-wrap items-center gap-2 text-sm">
												<Badge variant="outline" className="bg-gray-100 text-gray-800 border-gray-300">
													{batch.reportingYear}
												</Badge>
												<Badge
													variant="outline"
													className={
														batch.status === "applied"
															? "bg-emerald-50 text-emerald-700 border-emerald-200"
															: "bg-amber-50 text-amber-800 border-amber-200"
													}
												>
													{batch.status.replace("_", " ")}
												</Badge>
												<span className="font-medium text-gray-900">{batch.fileName}</span>
												<span className="text-xs text-gray-500">
													{batch.performedBy?.name || "Admin"} •{" "}
													{new Date(batch.createdAt).toLocaleDateString()}
												</span>
											</div>
											<div className="flex items-center gap-1.5">
												{batch.flaggedSnapshot && batch.flaggedSnapshot.length > 0 && (
													<Button
														variant="outline"
														size="sm"
														onClick={() =>
															handleExportFlagged(
																batch.flaggedSnapshot!.map((s) => ({
																	personalNumber: s.personalNumber,
																	remark: s.remark || s.rawStatus || "",
																})),
																`brreg-${batch.reportingYear}-flagged`,
															)
														}
														className="h-7 text-xs"
													>
														<FileDown className="w-3 h-3 mr-1" />
														CSV ({batch.flaggedSnapshot.length})
													</Button>
												)}
												<Button
													variant="ghost"
													size="sm"
													onClick={() => setExpandedLogId(isExpanded ? null : batch._id)}
													className="h-7 text-xs"
												>
													{isExpanded ? "Hide" : "Details"}
												</Button>
											</div>
										</div>

										<div className="flex flex-wrap gap-4 text-xs text-gray-600">
											<span>Scope: {batch.totalInScope}</span>
											<span>Excluded: {batch.excludedAfterCutoffCount}</span>
											<span>GYLDIG (Clean): {batch.brregGyldigCount ?? batch.cleanCount}</span>
											<span>UTGÅTT / Flagged: {batch.brregUtgattCount ?? batch.flaggedCount}</span>
											{batch.personalNumbersUpdatedCount > 0 && (
												<span>PNs Updated: {batch.personalNumbersUpdatedCount}</span>
											)}
										</div>

										<div className="text-xs text-gray-700">
											{isEditingRemark ? (
												<div className="flex items-center gap-2">
													<input
														type="text"
														value={editingLogRemark}
														onChange={(e) => setEditingLogRemark(e.target.value)}
														className="flex-1 px-2 py-1 border border-gray-300 rounded bg-white"
													/>
													<Button size="sm" className="h-7 text-xs" onClick={() => handleSaveLogRemark(batch._id)}>
														<Save className="w-3 h-3 mr-1" />
														Save
													</Button>
													<Button
														size="sm"
														variant="ghost"
														className="h-7 text-xs"
														onClick={() => setEditingLogId(null)}
													>
														Cancel
													</Button>
												</div>
											) : (
												<div className="flex items-center gap-2">
													<span className="text-gray-500">Remarks:</span>
													<span>{batch.remarks || "—"}</span>
													<button
														type="button"
														onClick={() => {
															setEditingLogId(batch._id);
															setEditingLogRemark(batch.remarks || "");
														}}
														className="text-gray-400 hover:text-gray-700"
														title="Edit remark"
													>
														<Edit className="w-3 h-3" />
													</button>
												</div>
											)}
										</div>

										{isExpanded && batch.flaggedSnapshot && batch.flaggedSnapshot.length > 0 && (
											<div className="bg-gray-50 rounded border border-gray-200 p-2.5 max-h-44 overflow-y-auto space-y-1 text-xs">
												{batch.flaggedSnapshot.map((s, idx) => (
													<div key={idx} className="flex flex-wrap justify-between gap-2">
														<span>
															{s.firstName} {s.lastName} ({s.personalNumber}) — {s.reasonCode || s.rawStatus}
														</span>
														<span className="text-gray-600">
															{s.appliedStatus ? `${getOsloVerificationConfig(s.appliedStatus).label} • ` : ""}
															{s.remark}
														</span>
													</div>
												))}
											</div>
										)}
									</div>
								);
							})}
						</div>
					) : (
						<div className="text-sm text-gray-500 py-4">No verification logs yet.</div>
					)}
				</CardContent>
			</Card>

			<MembershipExportVerificationModal
				open={Boolean(pendingExport)}
				onOpenChange={(nextOpen) => {
					if (!nextOpen) setPendingExport(null);
				}}
				exportType={pendingExport?.exportType || "download_members_csv"}
				title={pendingExport?.title || "Export Member Data"}
				description="This export contains personal member data. State your reason and verify your mobile number via SMS OTP to download."
				confirmButtonLabel="Verify & Download CSV"
				onVerified={async (token) => {
					if (pendingExport) {
						await pendingExport.execute(token);
					}
				}}
			/>
		</div>
	);
}
