"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
	Archive,
	CheckCircle2,
	Copy,
	FileDown,
	Mail,
	Plus,
	Search,
	Trash2,
	UserPlus,
	Users,
	Vote,
	XCircle,
} from "lucide-react";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { canAccessMemberships } from "@/lib/roles";
import {
	ADULT_VOTER_TYPES,
	STANDARD_BOARD_POSITIONS,
	type ElectionPositionInput,
} from "@/lib/election";
import {
	filterAndSortVoters,
	type VoterParticipationFilter,
	type VoterRollItem,
	type VoterSortMode,
} from "@/lib/votersList";
import { generateVotersListPdf } from "@/lib/votersListPdf";
import MembershipExportVerificationModal, {
	EXPORT_VERIFICATION_HEADER,
} from "@/components/membership/MembershipExportVerificationModal";

interface ElectionCandidate {
	_id: string;
	membershipRef: string;
	memberName: string;
	membershipId: string;
	membershipType: string;
	positionId: string;
	manifesto?: string;
	source: "self_nomination" | "admin_added";
	status: "pending" | "approved" | "rejected" | "withdrawn";
	reviewNote?: string;
}

interface CandidateResult {
	candidateId: string;
	membershipRef: string;
	memberName: string;
	membershipId: string;
	votes: number;
	percentage: number;
	isWinner: boolean;
	isTiedAtCutoff: boolean;
}

interface PositionResult {
	positionId: string;
	title: string;
	targetMembershipType: "Executive" | "Advisor";
	seats: number;
	totalVotes: number;
	hasTieAtCutoff: boolean;
	candidates: CandidateResult[];
	winners: CandidateResult[];
}

interface AdminElection {
	_id: string;
	title: string;
	tenureLabel: string;
	description?: string;
	status: "draft" | "nomination" | "voting" | "closed" | "results_published" | "archived";
	effectiveStatus: "draft" | "nomination" | "voting" | "closed" | "results_published" | "archived";
	nominationStart?: string | null;
	nominationEnd?: string | null;
	votingStart?: string | null;
	votingEnd?: string | null;
	eligibleVoterTypes: string[];
	requireBrregVerified: boolean;
	allowSelfNomination: boolean;
	allowMultiplePositionsPerCandidate?: boolean;
	tallySealed?: boolean;
	positions: ElectionPositionInput[];
	candidates: ElectionCandidate[];
	totalBallotsCast: number;
	eligibleVoterCount: number;
	turnoutPercent: number;
	results: PositionResult[];
	resultsPublishedAt?: string | null;
	boardTransitionedAt?: string | null;
	lastNotificationSentAt?: string | null;
	lastNotificationPhase?: string | null;
}

interface MembershipRow {
	_id: string;
	firstName: string;
	middleName?: string;
	lastName: string;
	email: string;
	membershipId: string;
	membershipType: string;
	membershipStatus: string;
	position?: string;
	boardTermStart?: string;
}

const STATUS_BADGE: Record<string, string> = {
	draft: "bg-stone-100 border-stone-200 text-stone-700",
	nomination: "bg-amber-50 border-amber-200/80 text-amber-900",
	voting: "bg-emerald-50 border-emerald-200 text-emerald-800",
	closed: "bg-stone-100 border-stone-200 text-stone-800",
	results_published: "bg-emerald-50 border-emerald-200 text-emerald-800",
	archived: "bg-stone-100 border-stone-200 text-stone-500",
};

function toDateInputValue(iso?: string | null): string {
	if (!iso) return "";
	return new Date(iso).toISOString().split("T")[0];
}

export default function AdminVotingDashboardPage() {
	const { data: session, status: sessionStatus } = useSession();
	const params = useParams();
	const locale = typeof params?.locale === "string" ? params.locale : "en";
	const { toast } = useToast();

	const hasAccess = canAccessMemberships(session?.user?.role);

	const [loading, setLoading] = useState(true);
	const [elections, setElections] = useState<AdminElection[]>([]);
	const [selectedId, setSelectedId] = useState<string>("");
	const [activeTab, setActiveTab] = useState<"overview" | "candidates" | "results" | "transition">("overview");
	const [busyAction, setBusyAction] = useState<string | null>(null);

	// Members directory for adding candidates & showing current board
	const [members, setMembers] = useState<MembershipRow[]>([]);
	const [candidateSearch, setCandidateSearch] = useState("");
	const [addPositionId, setAddPositionId] = useState("");
	const [addManifesto, setAddManifesto] = useState("");

	// Create election modal
	const [showCreateModal, setShowCreateModal] = useState(false);
	const [newTitle, setNewTitle] = useState("Temple Executive Board Election");
	const [newTenureLabel, setNewTenureLabel] = useState("2027–2029");
	const [newDescription, setNewDescription] = useState("");
	const [newVoterTypes, setNewVoterTypes] = useState<string[]>([...ADULT_VOTER_TYPES]);
	const [newRequireBrreg, setNewRequireBrreg] = useState(false);
	const [newAllowSelfNom, setNewAllowSelfNom] = useState(true);
	const [newAllowMultiplePositions, setNewAllowMultiplePositions] = useState(false);
	const [newPositions, setNewPositions] = useState<ElectionPositionInput[]>(() =>
		STANDARD_BOARD_POSITIONS.map((p) => ({ ...p }))
	);
	const [newNomStart, setNewNomStart] = useState("");
	const [newNomEnd, setNewNomEnd] = useState("");
	const [newVoteStart, setNewVoteStart] = useState("");
	const [newVoteEnd, setNewVoteEnd] = useState("");

	// Schedule editor state for selected election
	const [editNomStart, setEditNomStart] = useState("");
	const [editNomEnd, setEditNomEnd] = useState("");
	const [editVoteStart, setEditVoteStart] = useState("");
	const [editVoteEnd, setEditVoteEnd] = useState("");

	// Board transition dates
	const [transitionTermEnd, setTransitionTermEnd] = useState(() => new Date().toISOString().split("T")[0]);
	const [transitionNewStart, setTransitionNewStart] = useState(() => new Date().toISOString().split("T")[0]);
	const [fallbackOldStart, setFallbackOldStart] = useState("");

	// Voters List PDF Export modal
	const [showVotersOtpModal, setShowVotersOtpModal] = useState(false);
	const [showVotersPdfModal, setShowVotersPdfModal] = useState(false);
	const [loadingVotersRoll, setLoadingVotersRoll] = useState(false);
	const [votersRoll, setVotersRoll] = useState<VoterRollItem[]>([]);
	const [pdfVoterTypes, setPdfVoterTypes] = useState<string[]>([...ADULT_VOTER_TYPES]);
	const [pdfParticipation, setPdfParticipation] = useState<VoterParticipationFilter>("all");
	const [pdfBrregOnly, setPdfBrregOnly] = useState(false);
	const [pdfSortBy, setPdfSortBy] = useState<VoterSortMode>("name");
	const [pdfIncludeContact, setPdfIncludeContact] = useState(true);
	const [pdfIncludeBrreg, setPdfIncludeBrreg] = useState(true);
	const [pdfIncludeVoteStatus, setPdfIncludeVoteStatus] = useState(true);
	const [pdfIncludeSignature, setPdfIncludeSignature] = useState(false);

	const loadData = useCallback(async () => {
		try {
			setLoading(true);
			const [elRes, memRes] = await Promise.all([
				fetch("/api/elections?scope=admin", { cache: "no-store" }),
				fetch("/api/membership?scope=voting", { cache: "no-store" }),
			]);
			const elData = await elRes.json();
			const memData = await memRes.json();

			const list: AdminElection[] = Array.isArray(elData.elections) ? elData.elections : [];
			setElections(list);
			setMembers(Array.isArray(memData) ? memData : []);

			if (list.length > 0) {
				setSelectedId((prev) => (prev && list.some((e) => e._id === prev) ? prev : list[0]._id));
			}
		} catch (err) {
			console.error("Failed to load elections:", err);
			toast({
				title: "Error",
				description: "Failed to load election data.",
				variant: "destructive",
			});
		} finally {
			setLoading(false);
		}
	}, [toast]);

	useEffect(() => {
		if (sessionStatus === "authenticated" && hasAccess) {
			loadData();
		} else if (sessionStatus !== "loading") {
			setLoading(false);
		}
	}, [sessionStatus, hasAccess, loadData]);

	const selectedElection = useMemo(
		() => elections.find((e) => e._id === selectedId) || null,
		[elections, selectedId]
	);

	useEffect(() => {
		if (selectedElection) {
			setEditNomStart(toDateInputValue(selectedElection.nominationStart));
			setEditNomEnd(toDateInputValue(selectedElection.nominationEnd));
			setEditVoteStart(toDateInputValue(selectedElection.votingStart));
			setEditVoteEnd(toDateInputValue(selectedElection.votingEnd));
			if (selectedElection.positions.length > 0) {
				setAddPositionId((prev) =>
					selectedElection.positions.some((p) => p.positionId === prev)
						? prev
						: selectedElection.positions[0].positionId
				);
			}
		}
	}, [selectedElection]);

	const eligibleCandidatePool = useMemo(() => {
		const q = candidateSearch.trim().toLowerCase();
		if (!q) return [];
		return members
			.filter(
				(m) =>
					m.membershipStatus === "approved" &&
					m.membershipType !== "Children" &&
					[m.firstName, m.middleName, m.lastName, m.email, m.membershipId]
						.filter(Boolean)
						.join(" ")
						.toLowerCase()
						.includes(q)
			)
			.slice(0, 10);
	}, [members, candidateSearch]);

	const currentBoardMembers = useMemo(
		() =>
			members.filter(
				(m) => m.membershipType === "Executive" || m.membershipType === "Advisor"
			),
		[members]
	);

	const boardMissingStart = useMemo(
		() => currentBoardMembers.filter((m) => !m.boardTermStart),
		[currentBoardMembers]
	);

	const patchElection = async (payload: Record<string, unknown>, label: string) => {
		if (!selectedElection) return;
		setBusyAction(label);
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Update failed");
			toast({ title: "Updated", description: label });
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to update election",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleCreateElection = async (e: React.FormEvent) => {
		e.preventDefault();
		setBusyAction("create");
		try {
			const res = await fetch("/api/elections", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: newTitle,
					tenureLabel: newTenureLabel,
					description: newDescription,
					eligibleVoterTypes: newVoterTypes,
					requireBrregVerified: newRequireBrreg,
					allowSelfNomination: newAllowSelfNom,
					allowMultiplePositionsPerCandidate: newAllowMultiplePositions,
					positions: newPositions,
					nominationStart: newNomStart || null,
					nominationEnd: newNomEnd || null,
					votingStart: newVoteStart || null,
					votingEnd: newVoteEnd || null,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to create election");
			toast({ title: "Election Created", description: `${data.election.title} is ready.` });
			setShowCreateModal(false);
			setSelectedId(data.election._id);
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to create election",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleAddCandidate = async (member: MembershipRow) => {
		if (!selectedElection || !addPositionId) return;
		setBusyAction(`add-${member._id}`);
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/candidates`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					memberId: member._id,
					positionId: addPositionId,
					manifesto: addManifesto,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to add candidate");
			toast({
				title: "Candidate Added",
				description: `${member.firstName} ${member.lastName} added to ballot.`,
			});
			setCandidateSearch("");
			setAddManifesto("");
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to add candidate",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleCandidateStatus = async (candidateId: string, status: "approved" | "rejected" | "withdrawn") => {
		if (!selectedElection) return;
		setBusyAction(`cand-${candidateId}`);
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/candidates`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ candidateId, status }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to update candidate");
			toast({ title: "Candidate Updated", description: `Status set to ${status}.` });
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to update candidate",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleRemoveCandidate = async (candidateId: string) => {
		if (!selectedElection) return;
		setBusyAction(`del-${candidateId}`);
		try {
			const res = await fetch(
				`/api/elections/${selectedElection._id}/candidates?candidateId=${encodeURIComponent(candidateId)}`,
				{ method: "DELETE" }
			);
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to remove candidate");
			toast({ title: "Candidate Removed" });
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to remove candidate",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleNotifyVoters = async (phase: "nomination" | "voting" | "results_published") => {
		if (!selectedElection) return;
		setBusyAction("notify");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/notify`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ phase, locale }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to notify voters");
			toast({
				title: "Voter Emails Sent",
				description: `Delivered to ${data.sentCount} of ${data.totalRecipients} unique eligible email addresses.`,
			});
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to send notifications",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleTransitionBoard = async () => {
		if (!selectedElection) return;
		setBusyAction("transition");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/transition-board`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					termEnd: transitionTermEnd,
					newTermStart: transitionNewStart,
					fallbackOldTermStart: fallbackOldStart || undefined,
					archiveCurrent: true,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Board transition failed");
			toast({
				title: "Board Transitioned",
				description: `Archived ${data.archivedCount} outgoing board member(s) and promoted ${data.promotedCount} elected winner(s).`,
			});
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Board transition failed",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const handleDeleteDraft = async () => {
		if (!selectedElection) return;
		setBusyAction("delete");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}`, { method: "DELETE" });
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Cannot delete election");
			toast({ title: "Election Deleted" });
			setSelectedId("");
			await loadData();
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Cannot delete election",
				variant: "destructive",
			});
		} finally {
			setBusyAction(null);
		}
	};

	const copyVotingLink = () => {
		if (!selectedElection || typeof window === "undefined") return;
		const url = `${window.location.origin}/${locale}/vote?electionId=${selectedElection._id}`;
		navigator.clipboard.writeText(url);
		toast({ title: "Link Copied", description: url });
	};

	const openVotersPdfModal = () => {
		if (!selectedElection) return;
		setShowVotersOtpModal(true);
	};

	const loadVotersRollWithToken = async (verificationToken: string) => {
		if (!selectedElection) return;
		setLoadingVotersRoll(true);
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/voters`, {
				cache: "no-store",
				headers: {
					[EXPORT_VERIFICATION_HEADER]: verificationToken,
				},
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.error || "Failed to load voters list");
			setVotersRoll(Array.isArray(data.voters) ? data.voters : []);
			setPdfVoterTypes([...selectedElection.eligibleVoterTypes]);
			setPdfBrregOnly(Boolean(selectedElection.requireBrregVerified));
			setPdfParticipation("all");
			setShowVotersPdfModal(true);
		} catch (err) {
			toast({
				title: "Error",
				description: err instanceof Error ? err.message : "Failed to load voters list",
				variant: "destructive",
			});
			throw err;
		} finally {
			setLoadingVotersRoll(false);
		}
	};

	const filteredPdfVoters = useMemo(
		() =>
			filterAndSortVoters(votersRoll, {
				voterTypes: pdfVoterTypes,
				participation: pdfParticipation,
				brregVerifiedOnly: pdfBrregOnly,
				sortBy: pdfSortBy,
			}),
		[votersRoll, pdfVoterTypes, pdfParticipation, pdfBrregOnly, pdfSortBy]
	);

	const handleDownloadVotersPdf = () => {
		if (!selectedElection || filteredPdfVoters.length === 0) return;
		generateVotersListPdf({
			electionTitle: selectedElection.title,
			tenureLabel: selectedElection.tenureLabel,
			voters: filteredPdfVoters,
			options: {
				voterTypes: pdfVoterTypes,
				participation: pdfParticipation,
				brregVerifiedOnly: pdfBrregOnly,
				sortBy: pdfSortBy,
			},
			includeContactInfo: pdfIncludeContact,
			includeBrregColumn: pdfIncludeBrreg,
			includeVoteStatusColumn: pdfIncludeVoteStatus,
			includeSignatureColumn: pdfIncludeSignature,
		});
		toast({
			title: "PDF Downloaded",
			description: `Exported ${filteredPdfVoters.length} voter${filteredPdfVoters.length === 1 ? "" : "s"}.`,
		});
		setShowVotersPdfModal(false);
	};

	if (sessionStatus === "loading" || loading) {
		return (
			<div className="min-h-64 flex items-center justify-center">
				<UniversalLoader text="Loading Elections..." />
			</div>
		);
	}

	if (!hasAccess) {
		return (
			<div className="p-8 text-center">
				<h2 className="text-xl font-semibold text-stone-900">Access Denied</h2>
				<p className="text-sm text-stone-600 mt-1">Only full Administrators can manage elections.</p>
			</div>
		);
	}

	const pendingCandidates =
		selectedElection?.candidates.filter((c) => c.status === "pending") || [];
	const totalWinners =
		selectedElection?.results.reduce((s, p) => s + p.winners.length, 0) || 0;

	return (
		<DashboardPageLayout
			title="Voting & Elections"
			description="Automate tenure nominations, secret ballots, voter notifications, tallying, and board transitions"
			icon="Vote"
		>
			{/* Top Bar: Selector & Create Button */}
			<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-end justify-between gap-4">
				<div className="flex-1">
					<Label htmlFor="admin-election-select" className="text-sm font-medium text-stone-700">
						Active / Manageable Election
					</Label>
					{elections.length === 0 ? (
						<p className="text-sm text-stone-500 mt-1">No elections created yet.</p>
					) : (
						<select
							id="admin-election-select"
							value={selectedId}
							onChange={(e) => setSelectedId(e.target.value)}
							className="mt-1.5 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base text-stone-900"
						>
							{elections.map((el) => (
								<option key={el._id} value={el._id}>
									{el.title} · {el.tenureLabel} ({el.effectiveStatus})
								</option>
							))}
						</select>
					)}
				</div>

				<div className="flex flex-wrap gap-2">
					{selectedElection && (
						<>
							<Button type="button" variant="outline" onClick={openVotersPdfModal} className="h-11 gap-2 border-stone-200">
								<FileDown className="w-4 h-4" />
								Voters List (PDF)
							</Button>
							<Button type="button" variant="outline" onClick={copyVotingLink} className="h-11 gap-2 border-stone-200">
								<Copy className="w-4 h-4" />
								Copy Voter Link
							</Button>
						</>
					)}
					<Button
						type="button"
						onClick={() => setShowCreateModal(true)}
						className="h-11 px-5 bg-brand_secondary hover:bg-red-800 text-white gap-2 text-base"
					>
						<Plus className="w-4 h-4" />
						New Election
					</Button>
				</div>
			</div>

			{!selectedElection ? (
				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-12 text-center space-y-3">
					<Vote className="w-10 h-10 text-stone-400 mx-auto" />
					<h2 className="text-lg font-semibold text-stone-900">Start Your Next Tenure Election</h2>
					<p className="text-sm text-stone-600 max-w-md mx-auto">
						Create an election with standard temple positions, open nominations or voting, notify all eligible adult members with one click, and auto-promote winners.
					</p>
				</div>
			) : (
				<>
					{/* Phase Controls & Live Stats */}
					<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="flex flex-wrap items-center gap-2.5">
								<span
									className={`px-3 py-1 rounded-md border text-sm font-semibold capitalize ${
										STATUS_BADGE[selectedElection.effectiveStatus] || STATUS_BADGE.draft
									}`}
								>
									{selectedElection.effectiveStatus.replace("_", " ")}
								</span>
								<span className="text-sm text-stone-600">
									Tenure: <strong className="text-stone-900">{selectedElection.tenureLabel}</strong>
								</span>
								{pendingCandidates.length > 0 && (
									<span className="px-2.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-amber-900 text-sm font-medium tabular-nums">
										{pendingCandidates.length} pending nomination{pendingCandidates.length === 1 ? "" : "s"}
									</span>
								)}
							</div>

							<div className="flex flex-wrap gap-2">
								{selectedElection.effectiveStatus === "draft" && (
									<Button
										type="button"
										disabled={busyAction !== null}
										onClick={() => patchElection({ status: "nomination" }, "Nominations opened")}
										className="h-10 bg-stone-900 hover:bg-stone-800 text-white"
									>
										Open Nominations
									</Button>
								)}
								{(selectedElection.effectiveStatus === "draft" ||
									selectedElection.effectiveStatus === "nomination") && (
									<Button
										type="button"
										disabled={busyAction !== null}
										onClick={() => patchElection({ status: "voting" }, "Voting opened")}
										className="h-10 bg-brand_secondary hover:bg-red-800 text-white"
									>
										Open Voting Now
									</Button>
								)}
								{selectedElection.effectiveStatus === "voting" && (
									<Button
										type="button"
										disabled={busyAction !== null}
										onClick={() => patchElection({ status: "closed" }, "Voting closed")}
										className="h-10 bg-stone-900 hover:bg-stone-800 text-white"
									>
										Close Voting
									</Button>
								)}
								{selectedElection.effectiveStatus === "closed" && (
									<Button
										type="button"
										disabled={busyAction !== null}
										onClick={() => patchElection({ status: "results_published" }, "Results published")}
										className="h-10 bg-emerald-700 hover:bg-emerald-800 text-white"
									>
										Publish Results
									</Button>
								)}
								{(selectedElection.effectiveStatus === "nomination" ||
									selectedElection.effectiveStatus === "voting" ||
									selectedElection.effectiveStatus === "results_published") && (
									<Button
										type="button"
										variant="outline"
										disabled={busyAction !== null}
										onClick={() =>
											handleNotifyVoters(
												selectedElection.effectiveStatus as
													| "nomination"
													| "voting"
													| "results_published"
											)
										}
										className="h-10 gap-2 border-stone-200"
									>
										<Mail className="w-4 h-4" />
										{busyAction === "notify" ? "Sending Emails..." : "Email All Eligible Voters"}
									</Button>
								)}
							</div>
						</div>

						{/* KPI Cards */}
						<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
								<p className="text-sm text-stone-600">Ballots Cast</p>
								<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
									{selectedElection.totalBallotsCast}{" "}
									<span className="text-sm font-normal text-stone-500">
										/ {selectedElection.eligibleVoterCount}
									</span>
								</p>
							</div>
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
								<p className="text-sm text-stone-600">Turnout</p>
								<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
									{selectedElection.turnoutPercent}%
								</p>
							</div>
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
								<p className="text-sm text-stone-600">Approved Candidates</p>
								<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
									{selectedElection.candidates.filter((c) => c.status === "approved").length}
								</p>
							</div>
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-3.5">
								<p className="text-sm text-stone-600">Board Positions</p>
								<p className="text-2xl font-bold text-stone-900 tabular-nums mt-0.5">
									{selectedElection.positions.length}
								</p>
							</div>
						</div>

						{/* Navigation Tabs */}
						<div className="flex flex-wrap gap-6 border-t border-stone-200 pt-3 text-sm font-semibold">
							{(
								[
									{ id: "overview", label: "Overview & Schedule" },
									{ id: "candidates", label: `Candidates (${selectedElection.candidates.length})` },
									{ id: "results", label: "Ballot Tally & Results" },
									{ id: "transition", label: "Board Transition" },
								] as const
							).map((tab) => (
								<button
									key={tab.id}
									type="button"
									onClick={() => setActiveTab(tab.id)}
									className={`pb-2 border-b-2 transition-colors ${
										activeTab === tab.id
											? "border-brand_secondary text-stone-900"
											: "border-transparent text-stone-500 hover:text-stone-800"
									}`}
								>
									{tab.label}
								</button>
							))}
						</div>
					</div>

					{/* TAB 1: OVERVIEW & SCHEDULE */}
					{activeTab === "overview" && (
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
							<div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
								<h3 className="text-lg font-semibold text-stone-900">Automated Phase Schedule</h3>
								<p className="text-sm text-stone-600">
									Optional dates automatically open/close nominations and voting windows. You can still override phases manually above.
								</p>
								<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
									<div>
										<Label className="text-sm text-stone-700">Nomination Start</Label>
										<Input type="date" value={editNomStart} onChange={(e) => setEditNomStart(e.target.value)} className="mt-1 h-11" />
									</div>
									<div>
										<Label className="text-sm text-stone-700">Nomination End</Label>
										<Input type="date" value={editNomEnd} onChange={(e) => setEditNomEnd(e.target.value)} className="mt-1 h-11" />
									</div>
									<div>
										<Label className="text-sm text-stone-700">Voting Start</Label>
										<Input type="date" value={editVoteStart} onChange={(e) => setEditVoteStart(e.target.value)} className="mt-1 h-11" />
									</div>
									<div>
										<Label className="text-sm text-stone-700">Voting End</Label>
										<Input type="date" value={editVoteEnd} onChange={(e) => setEditVoteEnd(e.target.value)} className="mt-1 h-11" />
									</div>
								</div>
								<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
									<Button
										type="button"
										disabled={busyAction !== null}
										onClick={() =>
											patchElection(
												{
													nominationStart: editNomStart || null,
													nominationEnd: editNomEnd || null,
													votingStart: editVoteStart || null,
													votingEnd: editVoteEnd || null,
												},
												"Schedule saved"
											)
										}
										className="h-11 bg-brand_secondary hover:bg-red-800 text-white"
									>
										Save Schedule
									</Button>
									{selectedElection.totalBallotsCast === 0 && (
										<Button
											type="button"
											variant="outline"
											disabled={busyAction !== null}
											onClick={handleDeleteDraft}
											className="h-11 border-red-200 text-red-700 hover:bg-red-50 gap-2"
										>
											<Trash2 className="w-4 h-4" />
											Delete Election
										</Button>
									)}
								</div>
							</div>

							<div className="lg:col-span-5 bg-stone-100/70 border border-stone-200 rounded-xl p-5 space-y-3">
								<h3 className="text-lg font-semibold text-stone-900">Eligibility &amp; Positions</h3>
								<p className="text-sm text-stone-700">
									<strong>Eligible Voters:</strong> {selectedElection.eligibleVoterTypes.join(", ")}
									{selectedElection.requireBrregVerified ? " (BRREG Verified only)" : ""}
								</p>
								<p className="text-sm text-stone-700">
									<strong>Self-Nomination:</strong> {selectedElection.allowSelfNomination ? "Enabled" : "Disabled"}
								</p>
								<div className="space-y-2 pt-2">
									{selectedElection.positions.map((pos) => (
										<div key={pos.positionId} className="bg-white border border-stone-200 rounded-lg p-3 flex items-center justify-between text-sm">
											<div>
												<p className="font-semibold text-stone-900">{pos.title}</p>
												<p className="text-stone-500">Promotes to {pos.targetMembershipType}</p>
											</div>
											<span className="font-semibold text-stone-800 tabular-nums">
												{pos.seats} seat{pos.seats === 1 ? "" : "s"}
											</span>
										</div>
									))}
								</div>
							</div>
						</div>
					)}

					{/* TAB 2: CANDIDATES & NOMINATIONS */}
					{activeTab === "candidates" && (
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
							<div className="lg:col-span-5 space-y-5">
								{/* Add Candidate Directly */}
								<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
									<h3 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
										<UserPlus className="w-5 h-5 text-brand_secondary" />
										Add Approved Candidate
									</h3>
									<div>
										<Label className="text-sm text-stone-700">Target Position</Label>
										<select
											value={addPositionId}
											onChange={(e) => setAddPositionId(e.target.value)}
											className="mt-1 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base"
										>
											{selectedElection.positions.map((pos) => (
												<option key={pos.positionId} value={pos.positionId}>
													{pos.title}
												</option>
											))}
										</select>
									</div>
									<div>
										<Label className="text-sm text-stone-700">Optional Statement / Bio</Label>
										<Textarea
											rows={2}
											value={addManifesto}
											onChange={(e) => setAddManifesto(e.target.value)}
											placeholder="Short manifesto or bio..."
											className="mt-1 text-base"
										/>
									</div>
									<div>
										<Label className="text-sm text-stone-700">Search Approved Adult Member</Label>
										<div className="relative mt-1">
											<Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
											<Input
												value={candidateSearch}
												onChange={(e) => setCandidateSearch(e.target.value)}
												placeholder="Name, email, or PNT ID..."
												className="pl-9 h-11 text-base"
											/>
										</div>
									</div>

									{eligibleCandidatePool.length > 0 && (
										<div className="space-y-2 max-h-64 overflow-y-auto">
											{eligibleCandidatePool.map((m) => (
												<div
													key={m._id}
													className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/70 flex items-center justify-between gap-2"
												>
													<div className="min-w-0">
														<p className="text-sm font-semibold text-stone-900 truncate">
															{m.firstName} {m.lastName}
														</p>
														<p className="text-xs text-stone-600 truncate">
															{m.membershipId} · {m.membershipType}
														</p>
													</div>
													<Button
														type="button"
														size="sm"
														disabled={busyAction !== null}
														onClick={() => handleAddCandidate(m)}
														className="bg-brand_secondary hover:bg-red-800 text-white shrink-0"
													>
														Add
													</Button>
												</div>
											))}
										</div>
									)}
								</div>
							</div>

							<div className="lg:col-span-7 space-y-5">
								{/* Pending Self-Nominations Queue */}
								{pendingCandidates.length > 0 && (
									<div className="bg-amber-50/35 border border-amber-200/80 rounded-xl p-5 space-y-3">
										<h3 className="text-lg font-semibold text-stone-900">
											Pending Self-Nominations ({pendingCandidates.length})
										</h3>
										{pendingCandidates.map((cand) => {
											const pos = selectedElection.positions.find((p) => p.positionId === cand.positionId);
											return (
												<div key={cand._id} className="bg-white border border-stone-200 rounded-lg p-4 flex flex-wrap items-start justify-between gap-3">
													<div className="space-y-1">
														<p className="font-semibold text-base text-stone-900">
															{cand.memberName} <span className="text-sm font-normal text-stone-500">· {cand.membershipId}</span>
														</p>
														<p className="text-sm font-medium text-brand_secondary">
															For: {pos?.title || cand.positionId}
														</p>
														{cand.manifesto && <p className="text-sm text-stone-700">{cand.manifesto}</p>}
													</div>
													<div className="flex items-center gap-2 shrink-0">
														<Button
															type="button"
															size="sm"
															disabled={busyAction !== null}
															onClick={() => handleCandidateStatus(cand._id, "approved")}
															className="bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
														>
															<CheckCircle2 className="w-4 h-4" /> Approve
														</Button>
														<Button
															type="button"
															size="sm"
															variant="outline"
															disabled={busyAction !== null}
															onClick={() => handleCandidateStatus(cand._id, "rejected")}
															className="border-red-200 text-red-700 hover:bg-red-50 gap-1"
														>
															<XCircle className="w-4 h-4" /> Reject
														</Button>
													</div>
												</div>
											);
										})}
									</div>
								)}

								{/* Candidates Grouped by Position */}
								<div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
									<h3 className="text-lg font-semibold text-stone-900">Ballot Candidates by Position</h3>
									{selectedElection.positions.map((pos) => {
										const list = selectedElection.candidates.filter(
											(c) => c.positionId === pos.positionId && c.status !== "pending"
										);
										return (
											<div key={pos.positionId} className="border border-stone-200 rounded-lg p-4 space-y-2.5">
												<div className="flex items-center justify-between">
													<h4 className="font-semibold text-base text-stone-900">{pos.title}</h4>
													<span className="text-sm text-stone-500 tabular-nums">
														{list.filter((c) => c.status === "approved").length} approved
													</span>
												</div>
												{list.length === 0 ? (
													<p className="text-sm text-stone-500">No candidates added yet.</p>
												) : (
													<div className="space-y-2">
														{list.map((cand) => (
															<div
																key={cand._id}
																className="p-3 rounded-lg bg-stone-50/70 border border-stone-200 flex items-center justify-between gap-3"
															>
																<div>
																	<p className="font-medium text-base text-stone-900">
																		{cand.memberName}{" "}
																		<span className="text-sm text-stone-500">· {cand.membershipId}</span>
																	</p>
																	{cand.manifesto && <p className="text-sm text-stone-600">{cand.manifesto}</p>}
																</div>
																<div className="flex items-center gap-2 shrink-0">
																	<span className="text-xs font-medium px-2 py-0.5 rounded border border-stone-200 bg-white capitalize">
																		{cand.status}
																	</span>
																	{selectedElection.totalBallotsCast === 0 && (
																		<Button
																			type="button"
																			size="sm"
																			variant="outline"
																			disabled={busyAction !== null}
																			onClick={() => handleRemoveCandidate(cand._id)}
																			className="border-red-200 text-red-700 hover:bg-red-50"
																		>
																			<Trash2 className="w-3.5 h-3.5" />
																		</Button>
																	)}
																</div>
															</div>
														))}
													</div>
												)}
											</div>
										);
									})}
								</div>
							</div>
						</div>
					)}

					{/* TAB 3: BALLOT TALLY & RESULTS */}
					{activeTab === "results" && (
						selectedElection.tallySealed ? (
							<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-10 text-center space-y-2">
								<Vote className="w-9 h-9 text-stone-400 mx-auto" />
								<h3 className="text-lg font-semibold text-stone-900">Ballot Tally Is Sealed</h3>
								<p className="text-sm text-stone-600 max-w-lg mx-auto">
									Individual candidate vote counts remain sealed while the election is in{" "}
									<strong className="capitalize">{selectedElection.effectiveStatus.replace("_", " ")}</strong>{" "}
									to prevent interim bias. Click <strong>Close Voting</strong> when ready to unseal and review the tally.
								</p>
							</div>
						) : (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
							{selectedElection.results.map((pos) => (
								<div key={pos.positionId} className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
									<div className="flex items-center justify-between border-b border-stone-100 pb-3">
										<div>
											<h3 className="text-lg font-semibold text-stone-900">{pos.title}</h3>
											<p className="text-sm text-stone-600 tabular-nums">
												{pos.seats} seat{pos.seats === 1 ? "" : "s"} · {pos.totalVotes} vote{pos.totalVotes === 1 ? "" : "s"}
											</p>
										</div>
										{pos.hasTieAtCutoff && (
											<span className="text-xs font-semibold px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-800">
												Tie at Cutoff — Resolve Below
											</span>
										)}
									</div>

									{pos.candidates.length === 0 ? (
										<p className="text-sm text-stone-500">No approved candidates.</p>
									) : (
										<div className="space-y-2.5">
											{pos.candidates.map((cand) => (
												<div
													key={cand.candidateId}
													className={`p-3 rounded-lg border ${
														cand.isWinner
															? "bg-emerald-50/60 border-emerald-200"
															: cand.isTiedAtCutoff
																? "bg-amber-50/50 border-amber-300"
																: "bg-stone-50/70 border-stone-200"
													}`}
												>
													<div className="flex items-center justify-between gap-2">
														<div className="flex items-center gap-2">
															<span className="font-semibold text-base text-stone-900">{cand.memberName}</span>
															{cand.isWinner && (
																<span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
																	Winner
																</span>
															)}
															{cand.isTiedAtCutoff && (
																<Button
																	type="button"
																	size="sm"
																	variant="outline"
																	onClick={() =>
																		patchElection(
																			{ tieBreakWinners: { [pos.positionId]: [cand.candidateId] } },
																			`Tie resolved in favor of ${cand.memberName}`
																		)
																	}
																	className="h-7 text-xs border-amber-300 text-amber-900"
																>
																	Select Tie-Break Winner
																</Button>
															)}
														</div>
														<span className="text-sm font-semibold text-stone-900 tabular-nums">
															{cand.votes} ({cand.percentage}%)
														</span>
													</div>
													<div className="w-full bg-stone-200/70 h-2 rounded-full mt-2 overflow-hidden">
														<div
															className={`h-full rounded-full ${cand.isWinner ? "bg-emerald-600" : "bg-stone-500"}`}
															style={{ width: `${Math.min(100, cand.percentage)}%` }}
														/>
													</div>
												</div>
											))}
										</div>
									)}
								</div>
							))}
						</div>
						)
					)}

					{/* TAB 4: ONE-CLICK BOARD TRANSITION */}
					{activeTab === "transition" && (
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
							<div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-5">
								<div>
									<h3 className="text-xl font-semibold text-stone-900 flex items-center gap-2">
										<Archive className="w-5 h-5 text-brand_secondary" />
										One-Click Tenure Handover
									</h3>
									<p className="text-sm text-stone-600 mt-1">
										Automatically archives all {currentBoardMembers.length} outgoing Executive/Advisor member(s) to Past Board History and promotes the {totalWinners} election winner(s) with their new board roles, positions, and term start dates.
									</p>
								</div>

								{selectedElection.boardTransitionedAt ? (
									<div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
										Board transition completed on{" "}
										<strong className="tabular-nums">
											{new Date(selectedElection.boardTransitionedAt).toLocaleString()}
										</strong>
										.
									</div>
								) : (
									<>
										<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
											<div>
												<Label className="text-sm font-medium text-stone-700">Outgoing Board Term End</Label>
												<Input
													type="date"
													value={transitionTermEnd}
													onChange={(e) => setTransitionTermEnd(e.target.value)}
													className="mt-1.5 h-11"
												/>
											</div>
											<div>
												<Label className="text-sm font-medium text-stone-700">New Board Term Start</Label>
												<Input
													type="date"
													value={transitionNewStart}
													onChange={(e) => setTransitionNewStart(e.target.value)}
													className="mt-1.5 h-11"
												/>
											</div>
										</div>

										{boardMissingStart.length > 0 && (
											<div>
												<Label className="text-sm font-medium text-stone-700">
													Fallback Old Term Start ({boardMissingStart.length} outgoing member(s) missing start date)
												</Label>
												<Input
													type="date"
													value={fallbackOldStart}
													onChange={(e) => setFallbackOldStart(e.target.value)}
													className="mt-1.5 h-11"
												/>
											</div>
										)}

										<Button
											type="button"
											disabled={
												busyAction !== null ||
												selectedElection.tallySealed ||
												totalWinners === 0 ||
												(boardMissingStart.length > 0 && !fallbackOldStart)
											}
											onClick={handleTransitionBoard}
											className="h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base font-medium"
										>
											{busyAction === "transition"
												? "Transitioning Board..."
												: "Archive Old Board & Appoint Winners"}
										</Button>
									</>
								)}
							</div>

							<div className="lg:col-span-5 space-y-4">
								<div className="bg-stone-100/70 border border-stone-200 rounded-xl p-5 space-y-3">
									<h4 className="text-base font-semibold text-stone-900 flex items-center gap-2">
										<Users className="w-4 h-4 text-stone-600" />
										Incoming Winners ({totalWinners})
									</h4>
									{totalWinners === 0 ? (
										<p className="text-sm text-stone-600">No winners tallied yet.</p>
									) : (
										<ul className="space-y-2 text-sm">
											{selectedElection.results.flatMap((pos) =>
												pos.winners.map((w) => (
													<li key={`${pos.positionId}-${w.candidateId}`} className="bg-white border border-stone-200 rounded-lg p-2.5 flex justify-between">
														<span className="font-medium text-stone-900">{w.memberName}</span>
														<span className="text-stone-600">{pos.title} ({pos.targetMembershipType})</span>
													</li>
												))
											)}
										</ul>
									)}
								</div>
							</div>
						</div>
					)}
				</>
			)}

			{/* CREATE ELECTION MODAL */}
			<Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
				<DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>Create Tenure Election</DialogTitle>
						<DialogDescription>
							Configure board seats, eligible adult voters, and automated schedule windows.
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleCreateElection} className="space-y-4">
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
							<div>
								<Label>Election Title <span className="text-brand_secondary">*</span></Label>
								<Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required className="mt-1 h-11" />
							</div>
							<div>
								<Label>Tenure Label <span className="text-brand_secondary">*</span></Label>
								<Input value={newTenureLabel} onChange={(e) => setNewTenureLabel(e.target.value)} placeholder="e.g. 2027–2029" required className="mt-1 h-11" />
							</div>
						</div>

						<div>
							<Label>Description</Label>
							<Textarea rows={2} value={newDescription} onChange={(e) => setNewDescription(e.target.value)} className="mt-1" />
						</div>

						<div>
							<Label className="block mb-2">Eligible Voter Membership Types</Label>
							<div className="flex flex-wrap gap-3">
								{ADULT_VOTER_TYPES.map((type) => {
									const checked = newVoterTypes.includes(type);
									return (
										<label key={type} className="inline-flex items-center gap-2 text-sm cursor-pointer">
											<input
												type="checkbox"
												checked={checked}
												onChange={(e) =>
													setNewVoterTypes((prev) =>
														e.target.checked
															? [...prev, type]
															: prev.filter((t) => t !== type)
													)
												}
											/>
											{type}
										</label>
									);
								})}
							</div>
						</div>

						<div className="flex flex-wrap gap-6">
							<label className="inline-flex items-center gap-2 text-sm cursor-pointer">
								<input type="checkbox" checked={newAllowSelfNom} onChange={(e) => setNewAllowSelfNom(e.target.checked)} />
								Allow member self-nomination
							</label>
							<label className="inline-flex items-center gap-2 text-sm cursor-pointer">
								<input type="checkbox" checked={newRequireBrreg} onChange={(e) => setNewRequireBrreg(e.target.checked)} />
								Require BRREG verified membership
							</label>
							<label className="inline-flex items-center gap-2 text-sm cursor-pointer">
								<input type="checkbox" checked={newAllowMultiplePositions} onChange={(e) => setNewAllowMultiplePositions(e.target.checked)} />
								Allow candidate in multiple positions
							</label>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
							<div>
								<Label className="text-xs">Nomination Start</Label>
								<Input type="date" value={newNomStart} onChange={(e) => setNewNomStart(e.target.value)} className="mt-1 h-10" />
							</div>
							<div>
								<Label className="text-xs">Nomination End</Label>
								<Input type="date" value={newNomEnd} onChange={(e) => setNewNomEnd(e.target.value)} className="mt-1 h-10" />
							</div>
							<div>
								<Label className="text-xs">Voting Start</Label>
								<Input type="date" value={newVoteStart} onChange={(e) => setNewVoteStart(e.target.value)} className="mt-1 h-10" />
							</div>
							<div>
								<Label className="text-xs">Voting End</Label>
								<Input type="date" value={newVoteEnd} onChange={(e) => setNewVoteEnd(e.target.value)} className="mt-1 h-10" />
							</div>
						</div>

						{/* Positions Editor */}
						<div className="space-y-2 border-t border-stone-200 pt-3">
							<div className="flex items-center justify-between">
								<Label className="text-sm font-semibold">Board Positions ({newPositions.length})</Label>
								<div className="flex gap-2">
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => setNewPositions(STANDARD_BOARD_POSITIONS.map((p) => ({ ...p })))}
									>
										Reset Standard Board
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() =>
											setNewPositions((prev) => [
												...prev,
												{
													positionId: `position-${prev.length + 1}`,
													title: "New Position",
													targetMembershipType: "Executive",
													seats: 1,
													displayOrder: prev.length + 1,
												},
											])
										}
									>
										+ Add Position
									</Button>
								</div>
							</div>

							<div className="space-y-2 max-h-56 overflow-y-auto pr-1">
								{newPositions.map((pos, idx) => (
									<div key={idx} className="grid grid-cols-12 gap-2 items-center">
										<Input
											className="col-span-5 h-9"
											value={pos.title}
											onChange={(e) =>
												setNewPositions((prev) =>
													prev.map((p, i) => (i === idx ? { ...p, title: e.target.value } : p))
												)
											}
										/>
										<select
											className="col-span-3 h-9 px-2 border border-stone-200 rounded-md text-sm"
											value={pos.targetMembershipType}
											onChange={(e) =>
												setNewPositions((prev) =>
													prev.map((p, i) =>
														i === idx
															? { ...p, targetMembershipType: e.target.value as "Executive" | "Advisor" }
															: p
													)
												)
											}
										>
											<option value="Executive">Executive</option>
											<option value="Advisor">Advisor</option>
										</select>
										<Input
											type="number"
											min={1}
											className="col-span-2 h-9"
											value={pos.seats}
											onChange={(e) =>
												setNewPositions((prev) =>
													prev.map((p, i) =>
														i === idx ? { ...p, seats: Math.max(1, Number(e.target.value) || 1) } : p
													)
												)
											}
										/>
										<Button
											type="button"
											size="sm"
											variant="outline"
											className="col-span-2 h-9 text-red-700"
											onClick={() =>
												setNewPositions((prev) => prev.filter((_, i) => i !== idx))
											}
										>
											Remove
										</Button>
									</div>
								))}
							</div>
						</div>

						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={busyAction === "create" || newPositions.length === 0}
								className="bg-brand_secondary hover:bg-red-800 text-white"
							>
								{busyAction === "create" ? "Creating..." : "Create Election"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* DOWNLOAD VOTERS LIST PDF MODAL */}
			<Dialog open={showVotersPdfModal} onOpenChange={setShowVotersPdfModal}>
				<DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>Download Official Voters List (PDF)</DialogTitle>
						<DialogDescription>
							Select which voter membership types, ballot statuses, and columns to include in the PDF.
						</DialogDescription>
					</DialogHeader>

					{loadingVotersRoll ? (
						<div className="py-10 flex justify-center">
							<UniversalLoader text="Loading voters roll..." />
						</div>
					) : (
						<div className="space-y-5">
							{/* Membership Types */}
							<div className="space-y-2">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<Label className="text-sm font-semibold text-stone-800">
										Membership Types to Include
									</Label>
									<div className="flex gap-2 text-xs">
										{selectedElection && (
											<button
												type="button"
												onClick={() => setPdfVoterTypes([...selectedElection.eligibleVoterTypes])}
												className="text-brand_secondary hover:underline font-medium"
											>
												Election Eligible
											</button>
										)}
										<button
											type="button"
											onClick={() => setPdfVoterTypes([...ADULT_VOTER_TYPES])}
											className="text-stone-600 hover:underline"
										>
											All Adult Types
										</button>
									</div>
								</div>
								<div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
									{ADULT_VOTER_TYPES.map((type) => {
										const checked = pdfVoterTypes.includes(type);
										return (
											<label
												key={type}
												className={`flex items-center gap-2 p-2.5 rounded-lg border text-sm cursor-pointer transition-colors ${
													checked
														? "bg-amber-50/40 border-brand_secondary text-stone-900 font-medium"
														: "bg-stone-50/70 border-stone-200 text-stone-600"
												}`}
											>
												<input
													type="checkbox"
													checked={checked}
													onChange={(e) =>
														setPdfVoterTypes((prev) =>
															e.target.checked
																? [...prev, type]
																: prev.filter((t) => t !== type)
														)
													}
												/>
												{type}
											</label>
										);
									})}
								</div>
							</div>

							{/* Ballot Status & Sort */}
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								<div>
									<Label className="text-sm font-medium text-stone-700">Ballot Participation Filter</Label>
									<select
										value={pdfParticipation}
										onChange={(e) => setPdfParticipation(e.target.value as VoterParticipationFilter)}
										className="mt-1.5 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base text-stone-900"
									>
										<option value="all">All Selected Voters</option>
										<option value="voted">Voted Only</option>
										<option value="not_voted">Not Yet Voted</option>
									</select>
								</div>
								<div>
									<Label className="text-sm font-medium text-stone-700">Sort Order</Label>
									<select
										value={pdfSortBy}
										onChange={(e) => setPdfSortBy(e.target.value as VoterSortMode)}
										className="mt-1.5 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base text-stone-900"
									>
										<option value="name">Full Name (A–Z)</option>
										<option value="membershipId">Membership ID</option>
										<option value="type">Membership Type, then Name</option>
									</select>
								</div>
							</div>

							{/* Verification & Layout Options */}
							<div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 space-y-2.5">
								<Label className="text-sm font-semibold text-stone-800 block">
									Filters &amp; PDF Columns
								</Label>
								<label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
									<input
										type="checkbox"
										checked={pdfBrregOnly}
										onChange={(e) => setPdfBrregOnly(e.target.checked)}
									/>
									BRREG Verified members only
								</label>
								<label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
									<input
										type="checkbox"
										checked={pdfIncludeContact}
										onChange={(e) => setPdfIncludeContact(e.target.checked)}
									/>
									Include Email &amp; Phone columns
								</label>
								<label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
									<input
										type="checkbox"
										checked={pdfIncludeBrreg}
										onChange={(e) => setPdfIncludeBrreg(e.target.checked)}
									/>
									Include BRREG status column
								</label>
								<label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
									<input
										type="checkbox"
										checked={pdfIncludeVoteStatus}
										onChange={(e) => setPdfIncludeVoteStatus(e.target.checked)}
									/>
									Include Ballot Status column (Voted / Not Voted)
								</label>
								<label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
									<input
										type="checkbox"
										checked={pdfIncludeSignature}
										onChange={(e) => setPdfIncludeSignature(e.target.checked)}
									/>
									Include Check-In / Signature column (for printed AGM check-in)
								</label>
							</div>

							{/* Live Preview Count */}
							<div className="bg-stone-100/70 border border-stone-200 rounded-lg p-3.5 flex items-center justify-between text-sm">
								<span className="text-stone-700">Matching voters ready to export:</span>
								<span className="font-bold text-base text-brand_secondary tabular-nums">
									{filteredPdfVoters.length}
								</span>
							</div>
						</div>
					)}

					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setShowVotersPdfModal(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							disabled={loadingVotersRoll || pdfVoterTypes.length === 0 || filteredPdfVoters.length === 0}
							onClick={handleDownloadVotersPdf}
							className="bg-brand_secondary hover:bg-red-800 text-white gap-2"
						>
							<FileDown className="w-4 h-4" />
							Download PDF ({filteredPdfVoters.length})
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<MembershipExportVerificationModal
				open={showVotersOtpModal}
				onOpenChange={setShowVotersOtpModal}
				exportType="download_voters_list_pdf"
				title="Export Election Voters List"
				description="The voters roll contains member contact details. State your reason and verify your mobile number via SMS OTP to access and export it."
				confirmButtonLabel="Verify & Load Voters List"
				onVerified={loadVotersRollWithToken}
			/>
		</DashboardPageLayout>
	);
}
