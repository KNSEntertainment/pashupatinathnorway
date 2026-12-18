"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CheckCircle2, Lock, Mail, ShieldCheck, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface ElectionPosition {
	positionId: string;
	title: string;
	targetMembershipType: "Executive" | "Advisor";
	seats: number;
	displayOrder: number;
	description?: string;
}

interface ApprovedCandidate {
	_id: string;
	memberName: string;
	membershipId: string;
	membershipType: string;
	positionId: string;
	manifesto: string;
	photoUrl?: string;
}

interface CandidateResultItem {
	candidateId: string;
	memberName: string;
	membershipId: string;
	votes: number;
	percentage: number;
	isWinner: boolean;
	isTiedAtCutoff: boolean;
}

interface PositionResultItem {
	positionId: string;
	title: string;
	seats: number;
	totalVotes: number;
	hasTieAtCutoff: boolean;
	candidates: CandidateResultItem[];
	winners: CandidateResultItem[];
}

interface PublicElection {
	_id: string;
	title: string;
	tenureLabel: string;
	description: string;
	status: string;
	effectiveStatus: "draft" | "nomination" | "voting" | "closed" | "results_published" | "archived";
	nominationStart?: string | null;
	nominationEnd?: string | null;
	votingStart?: string | null;
	votingEnd?: string | null;
	eligibleVoterTypes: string[];
	requireBrregVerified: boolean;
	allowSelfNomination: boolean;
	positions: ElectionPosition[];
	candidates: ApprovedCandidate[];
	totalBallotsCast: number;
	eligibleVoterCount: number;
	turnoutPercent: number;
	hasVoted: boolean;
	votedAt?: string | null;
	myNominations: Array<{
		_id: string;
		positionId: string;
		status: string;
		manifesto: string;
		reviewNote: string;
	}>;
	eligibility: { eligible: boolean; reason?: string };
	results: PositionResultItem[] | null;
	resultsPublishedAt?: string | null;
}

interface VerifiedMemberInfo {
	_id: string;
	fullName: string;
	membershipId: string;
	membershipType: string;
	email?: string;
}

const PHASE_LABELS: Record<string, { label: string; className: string }> = {
	nomination: { label: "Nominations Open", className: "bg-amber-50 border-amber-200/80 text-amber-900" },
	voting: { label: "Voting Open", className: "bg-emerald-50 border-emerald-200 text-emerald-800" },
	closed: { label: "Voting Closed", className: "bg-stone-100 border-stone-200 text-stone-700" },
	results_published: { label: "Results Published", className: "bg-emerald-50 border-emerald-200 text-emerald-800" },
};

function formatDate(iso?: string | null): string {
	if (!iso) return "";
	return new Date(iso).toLocaleDateString("en-GB", {
		day: "2-digit",
		month: "short",
		year: "numeric",
	});
}

export default function ElectionVotingPortal({ mode }: { mode: "profile" | "public" }) {
	const searchParams = useSearchParams();
	const queryElectionId = searchParams.get("electionId");

	const [loading, setLoading] = useState(true);
	const [elections, setElections] = useState<PublicElection[]>([]);
	const [selectedElectionId, setSelectedElectionId] = useState<string>("");
	const [sessionMember, setSessionMember] = useState<VerifiedMemberInfo | null>(null);

	// Email OTP verification state (for General members or unauthenticated voters)
	const [otpEmail, setOtpEmail] = useState("");
	const [otpIdentifier, setOtpIdentifier] = useState("");
	const [needsIdentifier, setNeedsIdentifier] = useState(false);
	const [otpSent, setOtpSent] = useState(false);
	const [otpCode, setOtpCode] = useState("");
	const [otpLoading, setOtpLoading] = useState(false);
	const [otpError, setOtpError] = useState("");
	const [verificationToken, setVerificationToken] = useState<string | null>(null);
	const [otpMember, setOtpMember] = useState<VerifiedMemberInfo | null>(null);

	// Voting steps & selections
	const [voteStep, setVoteStep] = useState<1 | 2 | 3>(1);
	const [selectionsByPosition, setSelectionsByPosition] = useState<Record<string, string[]>>({});
	const [submittingBallot, setSubmittingBallot] = useState(false);
	const [ballotError, setBallotError] = useState("");
	const [receiptCode, setReceiptCode] = useState<string | null>(null);

	// Self-nomination form
	const [nomPositionId, setNomPositionId] = useState("");
	const [nomManifesto, setNomManifesto] = useState("");
	const [submittingNomination, setSubmittingNomination] = useState(false);
	const [nomFeedback, setNomFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

	const loadElections = useCallback(async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/elections", { cache: "no-store" });
			const data = await res.json();
			const list: PublicElection[] = Array.isArray(data.elections) ? data.elections : [];
			setElections(list);
			setSessionMember(data.member || null);

			if (list.length > 0) {
				const preferred =
					(queryElectionId && list.find((e) => e._id === queryElectionId)) ||
					list.find((e) => e.effectiveStatus === "voting") ||
					list.find((e) => e.effectiveStatus === "nomination") ||
					list[0];
				setSelectedElectionId((prev) =>
					prev && list.some((e) => e._id === prev) ? prev : preferred._id
				);
			}
		} catch (err) {
			console.error("Failed to load elections:", err);
		} finally {
			setLoading(false);
		}
	}, [queryElectionId]);

	useEffect(() => {
		loadElections();
	}, [loadElections]);

	const selectedElection = useMemo(
		() => elections.find((e) => e._id === selectedElectionId) || null,
		[elections, selectedElectionId]
	);

	const activeMember = otpMember || sessionMember;
	const requiresOtpStep = mode === "public" && !sessionMember && !verificationToken;

	useEffect(() => {
		// Reset per-election step & selections when switching elections
		setVoteStep(requiresOtpStep ? 1 : 2);
		setSelectionsByPosition({});
		setBallotError("");
		setReceiptCode(null);
		setOtpSent(false);
		setOtpCode("");
		setOtpError("");
		setVerificationToken(null);
		setOtpMember(null);
		if (selectedElection?.positions?.length && !nomPositionId) {
			setNomPositionId(selectedElection.positions[0].positionId);
		}
	}, [selectedElectionId]); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect(() => {
		if (!requiresOtpStep && voteStep === 1) {
			setVoteStep(2);
		}
	}, [requiresOtpStep, voteStep]);

	const toggleCandidate = (position: ElectionPosition, candidateId: string) => {
		setBallotError("");
		setSelectionsByPosition((prev) => {
			const current = prev[position.positionId] || [];
			if (current.includes(candidateId)) {
				return {
					...prev,
					[position.positionId]: current.filter((id) => id !== candidateId),
				};
			}
			if (position.seats === 1) {
				return { ...prev, [position.positionId]: [candidateId] };
			}
			if (current.length >= position.seats) {
				setBallotError(
					`You can select up to ${position.seats} candidates for ${position.title}.`
				);
				return prev;
			}
			return { ...prev, [position.positionId]: [...current, candidateId] };
		});
	};

	const flatSelections = useMemo(() => {
		const list: Array<{ positionId: string; candidateId: string }> = [];
		for (const [positionId, ids] of Object.entries(selectionsByPosition)) {
			for (const candidateId of ids) {
				list.push({ positionId, candidateId });
			}
		}
		return list;
	}, [selectionsByPosition]);

	const handleSendOtp = async (purpose: "vote" | "nominate") => {
		if (!selectedElection) return;
		setOtpLoading(true);
		setOtpError("");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/otp`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "send",
					purpose,
					email: otpEmail,
					memberIdentifier: otpIdentifier || undefined,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				if (data.requiresIdentifier) setNeedsIdentifier(true);
				throw new Error(data.error || "Failed to send verification code");
			}
			setOtpSent(true);
		} catch (err) {
			setOtpError(err instanceof Error ? err.message : "Failed to send verification code");
		} finally {
			setOtpLoading(false);
		}
	};

	const handleVerifyOtp = async (purpose: "vote" | "nominate") => {
		if (!selectedElection) return;
		setOtpLoading(true);
		setOtpError("");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/otp`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "verify",
					purpose,
					email: otpEmail,
					memberIdentifier: otpIdentifier || undefined,
					code: otpCode,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || "Invalid verification code");
			}
			setVerificationToken(data.verificationToken);
			setOtpMember(data.member);
			if (purpose === "vote") {
				setVoteStep(2);
			}
		} catch (err) {
			setOtpError(err instanceof Error ? err.message : "Verification failed");
		} finally {
			setOtpLoading(false);
		}
	};

	const handleCastBallot = async () => {
		if (!selectedElection) return;
		if (flatSelections.length === 0) {
			setBallotError("Please select at least one candidate before submitting.");
			return;
		}
		setSubmittingBallot(true);
		setBallotError("");
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/vote`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					selections: flatSelections,
					verificationToken: verificationToken || undefined,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || "Failed to record ballot");
			}
			setReceiptCode(data.receiptCode);
			setVerificationToken(null);
			setOtpMember(null);
			setOtpEmail("");
			setOtpIdentifier("");
			setOtpCode("");
			setOtpSent(false);
			setNeedsIdentifier(false);
			await loadElections();
		} catch (err) {
			setBallotError(err instanceof Error ? err.message : "Failed to record ballot");
		} finally {
			setSubmittingBallot(false);
		}
	};

	const handleSubmitNomination = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedElection || !nomPositionId) return;
		setSubmittingNomination(true);
		setNomFeedback(null);
		try {
			const res = await fetch(`/api/elections/${selectedElection._id}/candidates`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					mode: "self",
					positionId: nomPositionId,
					manifesto: nomManifesto,
					verificationToken: verificationToken || undefined,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || "Failed to submit nomination");
			}
			setNomFeedback({
				type: "success",
				text: data.message || "Nomination submitted for admin review.",
			});
			setNomManifesto("");
			if (verificationToken) {
				setVerificationToken(null);
				setOtpMember(null);
				setOtpCode("");
				setOtpIdentifier("");
				setOtpSent(false);
				setNeedsIdentifier(false);
			}
			await loadElections();
		} catch (err) {
			setNomFeedback({
				type: "error",
				text: err instanceof Error ? err.message : "Failed to submit nomination",
			});
		} finally {
			setSubmittingNomination(false);
		}
	};

	if (loading) {
		return (
			<div className="min-h-[50vh] flex items-center justify-center">
				<UniversalLoader text="Loading elections..." />
			</div>
		);
	}

	if (elections.length === 0) {
		return (
			<div className="max-w-4xl mx-auto py-12 px-4">
				<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-10 text-center shadow-sm">
					<Vote className="w-10 h-10 text-stone-400 mx-auto mb-3" />
					<h1 className="text-2xl font-bold text-stone-900 mb-2">Temple Elections &amp; Voting</h1>
					<p className="text-sm text-stone-600">
						There are no active or published elections at the moment. Please check back when nominations or voting open for the next tenure.
					</p>
				</div>
			</div>
		);
	}

	const phaseMeta = selectedElection
		? PHASE_LABELS[selectedElection.effectiveStatus] || {
				label: selectedElection.effectiveStatus,
				className: "bg-stone-100 border-stone-200 text-stone-700",
			}
		: null;

	return (
		<div className="max-w-6xl mx-auto py-6 px-4 space-y-6">
			{/* Header & Election Switcher */}
			<div className="border-b border-stone-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
				<div>
					<h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
						{selectedElection?.title || "Temple Elections"}
					</h1>
					<div className="flex flex-wrap items-center gap-2.5 mt-2 text-sm text-stone-600">
						{selectedElection && (
							<>
								<span className="font-medium text-stone-800">Tenure: {selectedElection.tenureLabel}</span>
								<span>·</span>
								<span className={`px-2.5 py-0.5 rounded-md border font-medium ${phaseMeta?.className}`}>
									{phaseMeta?.label}
								</span>
								<span>·</span>
								<span className="tabular-nums">
									{selectedElection.totalBallotsCast} / {selectedElection.eligibleVoterCount} voted ({selectedElection.turnoutPercent}%)
								</span>
							</>
						)}
					</div>
					{selectedElection?.description && (
						<p className="text-sm text-stone-600 mt-2 max-w-3xl">{selectedElection.description}</p>
					)}
				</div>

				{elections.length > 1 && (
					<div className="w-full md:w-72">
						<Label htmlFor="election-switcher" className="text-sm text-stone-700">
							Select Election
						</Label>
						<select
							id="election-switcher"
							value={selectedElectionId}
							onChange={(e) => setSelectedElectionId(e.target.value)}
							className="mt-1 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base text-stone-900"
						>
							{elections.map((el) => (
								<option key={el._id} value={el._id}>
									{el.title} ({el.tenureLabel})
								</option>
							))}
						</select>
					</div>
				)}
			</div>

			{selectedElection && (
				<>
					{/* Verified Voter Banner */}
					{activeMember && (
						<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
							<div className="flex items-center gap-3">
								<ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
								<div className="text-sm text-stone-700">
									Verified Member: <strong className="text-stone-900">{activeMember.fullName}</strong> ·{" "}
									<span className="tabular-nums">{activeMember.membershipId}</span> ·{" "}
									<span>{activeMember.membershipType}</span>
								</div>
							</div>
							<div className="flex items-center gap-2 text-sm text-stone-600">
								<Lock className="w-4 h-4 text-stone-500" />
								Secret Ballot Enabled
							</div>
						</div>
					)}

					{/* PHASE: NOMINATION */}
					{selectedElection.effectiveStatus === "nomination" && (
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
							<div className="lg:col-span-7 space-y-6">
								<div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-4">
									<div>
										<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
											Self-Nomination for {selectedElection.tenureLabel}
										</h2>
										<p className="text-sm text-stone-600 mt-1">
											{selectedElection.nominationEnd
												? `Nominations close on ${formatDate(selectedElection.nominationEnd)}.`
												: "Submit your nomination for an eligible board seat. Nominations are reviewed by the Election Admin."}
										</p>
									</div>

									{!selectedElection.allowSelfNomination ? (
										<p className="text-sm text-stone-600 bg-stone-50 border border-stone-200 rounded-lg p-4">
											Candidate nominations are managed directly by the Election Committee for this election.
										</p>
									) : requiresOtpStep ? (
										<OtpVerificationBox
											email={otpEmail}
											setEmail={setOtpEmail}
											identifier={otpIdentifier}
											setIdentifier={setOtpIdentifier}
											needsIdentifier={needsIdentifier}
											otpSent={otpSent}
											otpCode={otpCode}
											setOtpCode={setOtpCode}
											loading={otpLoading}
											error={otpError}
											onSend={() => handleSendOtp("nominate")}
											onVerify={() => handleVerifyOtp("nominate")}
										/>
									) : !selectedElection.eligibility.eligible && !otpMember ? (
										<p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-4">
											{selectedElection.eligibility.reason}
										</p>
									) : (
										<form onSubmit={handleSubmitNomination} className="space-y-4">
											<div>
												<Label htmlFor="nom-position" className="text-sm font-medium text-stone-700">
													Position <span className="text-brand_secondary">*</span>
												</Label>
												<select
													id="nom-position"
													value={nomPositionId}
													onChange={(e) => setNomPositionId(e.target.value)}
													className="mt-1.5 w-full h-11 px-3 rounded-lg border border-stone-200 bg-white text-base text-stone-900"
												>
													{selectedElection.positions.map((pos) => (
														<option key={pos.positionId} value={pos.positionId}>
															{pos.title} ({pos.seats} seat{pos.seats === 1 ? "" : "s"})
														</option>
													))}
												</select>
											</div>

											<div>
												<Label htmlFor="nom-manifesto" className="text-sm font-medium text-stone-700">
													Candidate Statement / Manifesto
												</Label>
												<Textarea
													id="nom-manifesto"
													value={nomManifesto}
													onChange={(e) => setNomManifesto(e.target.value)}
													rows={4}
													placeholder="Share your vision and experience for this role..."
													className="mt-1.5 text-base border-stone-200"
												/>
											</div>

											{nomFeedback && (
												<div
													className={`p-3 rounded-lg border text-sm ${
														nomFeedback.type === "success"
															? "bg-emerald-50 border-emerald-200 text-emerald-800"
															: "bg-red-50 border-red-200 text-red-800"
													}`}
												>
													{nomFeedback.text}
												</div>
											)}

											<Button
												type="submit"
												disabled={submittingNomination}
												className="h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base font-medium"
											>
												{submittingNomination ? "Submitting..." : "Submit Nomination"}
											</Button>
										</form>
									)}
								</div>

								{selectedElection.myNominations.length > 0 && (
									<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-5 space-y-3">
										<h3 className="text-base font-semibold text-stone-900">Your Submitted Nominations</h3>
										{selectedElection.myNominations.map((nom) => {
											const pos = selectedElection.positions.find((p) => p.positionId === nom.positionId);
											return (
												<div key={nom._id} className="bg-white border border-stone-200 rounded-lg p-3.5 flex items-center justify-between gap-3">
													<div>
														<p className="font-medium text-base text-stone-900">{pos?.title || nom.positionId}</p>
														{nom.reviewNote && <p className="text-sm text-stone-600 mt-0.5">{nom.reviewNote}</p>}
													</div>
													<span className="text-sm font-medium capitalize px-2.5 py-1 rounded border border-stone-200 bg-stone-50 text-stone-800">
														{nom.status}
													</span>
												</div>
											);
										})}
									</div>
								)}
							</div>

							<div className="lg:col-span-5">
								<div className="bg-stone-100/70 border border-stone-200 rounded-xl p-5 space-y-4">
									<h3 className="text-lg font-semibold text-stone-900">
										Approved Candidates ({selectedElection.candidates.length})
									</h3>
									{selectedElection.candidates.length === 0 ? (
										<p className="text-sm text-stone-600">No approved candidates published yet.</p>
									) : (
										<div className="space-y-3">
											{selectedElection.positions.map((pos) => {
												const list = selectedElection.candidates.filter((c) => c.positionId === pos.positionId);
												if (list.length === 0) return null;
												return (
													<div key={pos.positionId} className="bg-white border border-stone-200 rounded-lg p-3.5 space-y-2">
														<p className="text-sm font-semibold text-stone-900">{pos.title}</p>
														<ul className="space-y-1 text-sm text-stone-700">
															{list.map((c) => (
																<li key={c._id}>
																	{c.memberName} <span className="text-stone-500">· {c.membershipId}</span>
																</li>
															))}
														</ul>
													</div>
												);
											})}
										</div>
									)}
								</div>
							</div>
						</div>
					)}

					{/* PHASE: VOTING */}
					{selectedElection.effectiveStatus === "voting" && (
						<>
							{receiptCode || selectedElection.hasVoted ? (
								<div className="bg-white border border-stone-200 rounded-xl p-8 max-w-2xl mx-auto text-center shadow-sm space-y-4">
									<CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
									<h2 className="text-2xl font-bold text-stone-900">Your Ballot Has Been Recorded</h2>
									<p className="text-sm text-stone-600">
										Thank you for participating in {selectedElection.title}. Your vote is strictly anonymous and cannot be modified or traced back to your membership.
									</p>
									{receiptCode && (
										<div className="bg-stone-50 border border-stone-200 rounded-lg p-4 inline-block">
											<p className="text-sm text-stone-600">Anonymous Ballot Receipt</p>
											<p className="text-lg font-bold font-mono text-stone-900 mt-0.5 tabular-nums">
												{receiptCode}
											</p>
										</div>
									)}
									{!receiptCode && selectedElection.votedAt && (
										<p className="text-sm text-stone-500 tabular-nums">
											Recorded on {new Date(selectedElection.votedAt).toLocaleString()}
										</p>
									)}
								</div>
							) : (
								<div className="space-y-6">
									{/* Guided Horizontal Step Header */}
									<div className="flex flex-wrap items-center gap-6 border-b border-stone-200 pb-3 text-sm font-semibold">
										{mode === "public" && !sessionMember && (
											<button
												type="button"
												onClick={() => (verificationToken ? null : setVoteStep(1))}
												className={`pb-2 border-b-2 transition-colors ${
													voteStep === 1
														? "border-brand_secondary text-stone-900"
														: "border-transparent text-stone-500"
												}`}
											>
												1. Verify Membership
											</button>
										)}
										<button
											type="button"
											disabled={requiresOtpStep}
											onClick={() => !requiresOtpStep && setVoteStep(2)}
											className={`pb-2 border-b-2 transition-colors ${
												voteStep === 2
													? "border-brand_secondary text-stone-900"
													: "border-transparent text-stone-500"
											}`}
										>
											{mode === "public" && !sessionMember ? "2. Select Candidates" : "1. Select Candidates"}
										</button>
										<button
											type="button"
											disabled={requiresOtpStep || flatSelections.length === 0}
											onClick={() => !requiresOtpStep && flatSelections.length > 0 && setVoteStep(3)}
											className={`pb-2 border-b-2 transition-colors ${
												voteStep === 3
													? "border-brand_secondary text-stone-900"
													: "border-transparent text-stone-500"
											}`}
										>
											{mode === "public" && !sessionMember ? "3. Review & Cast Ballot" : "2. Review & Cast Ballot"}
										</button>
									</div>

									{requiresOtpStep && voteStep === 1 ? (
										<div className="max-w-xl bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-4">
											<div>
												<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
													Verify Your Membership via Email
												</h2>
												<p className="text-sm text-stone-600 mt-1">
													All approved adult members (General, Active, Executive, Advisor) can verify with a one-time 6-digit email code.
												</p>
											</div>
											<OtpVerificationBox
												email={otpEmail}
												setEmail={setOtpEmail}
												identifier={otpIdentifier}
												setIdentifier={setOtpIdentifier}
												needsIdentifier={needsIdentifier}
												otpSent={otpSent}
												otpCode={otpCode}
												setOtpCode={setOtpCode}
												loading={otpLoading}
												error={otpError}
												onSend={() => handleSendOtp("vote")}
												onVerify={() => handleVerifyOtp("vote")}
											/>
										</div>
									) : !selectedElection.eligibility.eligible && !otpMember ? (
										<div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-800">
											{selectedElection.eligibility.reason}
										</div>
									) : (
										<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
											{/* Left Main Ballot */}
											<div className="lg:col-span-7 space-y-5">
												{voteStep === 2 ? (
													<>
														{selectedElection.positions.map((position) => {
															const posCandidates = selectedElection.candidates.filter(
																(c) => c.positionId === position.positionId
															);
															const chosenIds = selectionsByPosition[position.positionId] || [];

															return (
																<div
																	key={position.positionId}
																	className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4"
																>
																	<div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-3">
																		<div>
																			<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
																				{position.title}
																			</h2>
																			{position.description && (
																				<p className="text-sm text-stone-600 mt-0.5">{position.description}</p>
																			)}
																		</div>
																		<span className="text-sm font-medium px-2.5 py-1 rounded border border-stone-200 bg-stone-50 text-stone-700 tabular-nums">
																			Select up to {position.seats} ({chosenIds.length}/{position.seats})
																		</span>
																	</div>

																	{posCandidates.length === 0 ? (
																		<p className="text-sm text-stone-500">No candidates running for this position.</p>
																	) : (
																		<div className="space-y-2.5">
																			{posCandidates.map((cand) => {
																				const isSelected = chosenIds.includes(cand._id);
																				return (
																					<button
																						key={cand._id}
																						type="button"
																						onClick={() => toggleCandidate(position, cand._id)}
																						className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
																							isSelected
																								? "bg-amber-50/35 border-brand_secondary"
																								: "bg-stone-50/70 border-stone-200 hover:bg-stone-100/70"
																						}`}
																					>
																						<div className="space-y-1">
																							<p className="text-base font-semibold text-stone-900">
																								{cand.memberName}
																							</p>
																							<p className="text-sm text-stone-600">
																								{cand.membershipId} · {cand.membershipType}
																							</p>
																							{cand.manifesto && (
																								<p className="text-sm text-stone-700 mt-1.5">
																									{cand.manifesto}
																								</p>
																							)}
																						</div>
																						<span
																							className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
																								isSelected
																									? "bg-brand_secondary border-brand_secondary text-white"
																									: "bg-white border-stone-300"
																							}`}
																						>
																							{isSelected && <Check className="w-4 h-4" />}
																						</span>
																					</button>
																				);
																			})}
																		</div>
																	)}
																</div>
															);
														})}

														<div className="flex justify-end">
															<Button
																type="button"
																onClick={() => {
																	if (flatSelections.length === 0) {
																		setBallotError("Select at least one candidate to review your ballot.");
																		return;
																	}
																	setBallotError("");
																	setVoteStep(3);
																}}
																className="h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base font-medium"
															>
																Continue to Review
															</Button>
														</div>
													</>
												) : (
													<div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-5">
														<div>
															<h2 className="text-lg sm:text-xl font-semibold text-stone-900">
																Confirm &amp; Cast Secret Ballot
															</h2>
															<p className="text-sm text-stone-600 mt-1">
																Review your selections carefully. Once submitted, your secret ballot is final and cannot be changed.
															</p>
														</div>

														<div className="space-y-3">
															{selectedElection.positions.map((pos) => {
																const chosenIds = selectionsByPosition[pos.positionId] || [];
																const chosenCands = selectedElection.candidates.filter((c) =>
																	chosenIds.includes(c._id)
																);
																return (
																	<div
																		key={pos.positionId}
																		className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/70 flex items-start justify-between gap-3"
																	>
																		<div>
																			<p className="text-sm font-semibold text-stone-900">{pos.title}</p>
																			<p className="text-sm text-stone-700 mt-0.5">
																				{chosenCands.length > 0
																					? chosenCands.map((c) => c.memberName).join(", ")
																					: "Abstained / No selection"}
																			</p>
																		</div>
																		<button
																			type="button"
																			onClick={() => setVoteStep(2)}
																			className="text-sm font-medium text-brand_secondary hover:underline shrink-0"
																		>
																			Change
																		</button>
																	</div>
																);
															})}
														</div>

														<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
															<Button
																type="button"
																variant="outline"
																onClick={() => setVoteStep(2)}
																className="h-12 px-5 border-stone-200 text-base"
															>
																Back
															</Button>
															<Button
																type="button"
																disabled={submittingBallot}
																onClick={handleCastBallot}
																className="h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base font-medium"
															>
																{submittingBallot ? "Submitting Ballot..." : "Submit Secret Ballot"}
															</Button>
														</div>
													</div>
												)}

												{ballotError && (
													<div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
														{ballotError}
													</div>
												)}
											</div>

											{/* Persistent Summary Sidebar */}
											<div className="lg:col-span-5">
												<div className="bg-stone-100/70 border border-stone-200 rounded-xl p-5 space-y-4 sticky top-24">
													<div className="flex items-center justify-between border-b border-stone-200 pb-3">
														<h3 className="text-lg font-semibold text-stone-900">Your Ballot Summary</h3>
														<span className="text-sm font-semibold text-brand_secondary tabular-nums">
															{flatSelections.length} selected
														</span>
													</div>

													<div className="space-y-3">
														{selectedElection.positions.map((pos) => {
															const chosenIds = selectionsByPosition[pos.positionId] || [];
															const chosenCands = selectedElection.candidates.filter((c) =>
																chosenIds.includes(c._id)
															);
															return (
																<div key={pos.positionId} className="text-sm space-y-0.5">
																	<div className="flex items-center justify-between">
																		<span className="font-medium text-stone-800">{pos.title}</span>
																		{voteStep === 3 && (
																			<button
																				type="button"
																				onClick={() => setVoteStep(2)}
																				className="text-brand_secondary hover:underline"
																			>
																				Change
																			</button>
																		)}
																	</div>
																	<p className="text-stone-600">
																		{chosenCands.length > 0
																			? chosenCands.map((c) => c.memberName).join(", ")
																			: "No candidate selected"}
																	</p>
																</div>
															);
														})}
													</div>
												</div>
											</div>
										</div>
									)}
								</div>
							)}
						</>
					)}

					{/* PHASE: CLOSED */}
					{selectedElection.effectiveStatus === "closed" && (
						<div className="bg-stone-50/70 border border-stone-200 rounded-xl p-8 text-center space-y-2">
							<Users className="w-10 h-10 text-stone-400 mx-auto" />
							<h2 className="text-xl font-semibold text-stone-900">Voting Has Closed</h2>
							<p className="text-sm text-stone-600 tabular-nums">
								{selectedElection.totalBallotsCast} secret ballots were recorded ({selectedElection.turnoutPercent}% turnout). Results will appear here once verified and published.
							</p>
						</div>
					)}

					{/* PHASE: RESULTS PUBLISHED */}
					{selectedElection.effectiveStatus === "results_published" && selectedElection.results && (
						<div className="space-y-5">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
								{selectedElection.results.map((pos) => (
									<div key={pos.positionId} className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-4">
										<div className="flex items-center justify-between border-b border-stone-100 pb-3">
											<h2 className="text-lg font-semibold text-stone-900">{pos.title}</h2>
											<span className="text-sm text-stone-600 tabular-nums">
												{pos.seats} seat{pos.seats === 1 ? "" : "s"} · {pos.totalVotes} vote{pos.totalVotes === 1 ? "" : "s"}
											</span>
										</div>

										<div className="space-y-3">
											{pos.candidates.map((cand) => (
												<div
													key={cand.candidateId}
													className={`p-3 rounded-lg border ${
														cand.isWinner
															? "bg-emerald-50/60 border-emerald-200"
															: "bg-stone-50/70 border-stone-200"
													}`}
												>
													<div className="flex items-center justify-between gap-2">
														<div className="flex items-center gap-2">
															<span className="font-semibold text-base text-stone-900">{cand.memberName}</span>
															{cand.isWinner && (
																<span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
																	Elected
																</span>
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
									</div>
								))}
							</div>
						</div>
					)}
				</>
			)}
		</div>
	);
}

function OtpVerificationBox({
	email,
	setEmail,
	identifier,
	setIdentifier,
	needsIdentifier,
	otpSent,
	otpCode,
	setOtpCode,
	loading,
	error,
	onSend,
	onVerify,
}: {
	email: string;
	setEmail: (v: string) => void;
	identifier: string;
	setIdentifier: (v: string) => void;
	needsIdentifier: boolean;
	otpSent: boolean;
	otpCode: string;
	setOtpCode: (v: string) => void;
	loading: boolean;
	error: string;
	onSend: () => void;
	onVerify: () => void;
}) {
	return (
		<div className="space-y-4">
			<div>
				<Label htmlFor="otp-email" className="text-sm font-medium text-stone-700">
					Registered Member Email <span className="text-brand_secondary">*</span>
				</Label>
				<div className="relative mt-1.5">
					<Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
					<Input
						id="otp-email"
						type="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="name@example.com"
						className="pl-9 h-11 text-base border-stone-200"
					/>
				</div>
			</div>

			{needsIdentifier && (
				<div>
					<Label htmlFor="otp-identifier" className="text-sm font-medium text-stone-700">
						11-Digit Personal Number (required for shared household email) <span className="text-brand_secondary">*</span>
					</Label>
					<Input
						id="otp-identifier"
						value={identifier}
						onChange={(e) => setIdentifier(e.target.value)}
						placeholder="11 digits (e.g. 15058512345)"
						maxLength={14}
						className="mt-1.5 h-11 text-base border-stone-200 tabular-nums"
					/>
				</div>
			)}

			{otpSent && (
				<div>
					<Label htmlFor="otp-code" className="text-sm font-medium text-stone-700">
						6-Digit Email Verification Code <span className="text-brand_secondary">*</span>
					</Label>
					<Input
						id="otp-code"
						value={otpCode}
						onChange={(e) => setOtpCode(e.target.value)}
						placeholder="123456"
						maxLength={6}
						className="mt-1.5 h-11 text-base font-mono tracking-widest border-stone-200"
					/>
				</div>
			)}

			{error && (
				<div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
					{error}
				</div>
			)}

			<div className="flex flex-wrap gap-3">
				<Button
					type="button"
					variant={otpSent ? "outline" : "default"}
					disabled={loading || !email.trim()}
					onClick={onSend}
					className={otpSent ? "h-11 border-stone-200" : "h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base"}
				>
					{loading && !otpSent ? "Sending..." : otpSent ? "Resend Code" : "Send Verification Code"}
				</Button>
				{otpSent && (
					<Button
						type="button"
						disabled={loading || otpCode.trim().length !== 6}
						onClick={onVerify}
						className="h-12 px-6 bg-brand_secondary hover:bg-red-800 text-white text-base"
					>
						{loading ? "Verifying..." : "Verify & Continue"}
					</Button>
				)}
			</div>
		</div>
	);
}
