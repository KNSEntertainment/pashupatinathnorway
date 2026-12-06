"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import {
	CheckCircle2,
	Flame,
	Mail,
	Plus,
	RefreshCw,
	Search,
	Trash2,
	UserCheck,
	AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface EligibleMember {
	_id: string;
	membershipId: string;
	fullName: string;
	email: string;
	phone?: string;
	membershipType: string;
	hasPassword: boolean;
}

interface PujariRecord {
	_id: string;
	membershipRef: string;
	membershipId: string;
	name: string;
	email: string;
	phone?: string;
	membershipType: string;
	hasPassword: boolean;
	languages: string[];
	supportsHomeVisit: boolean;
	isActive: boolean;
	availableDates?: Array<{ date: string; slots: unknown[] }>;
}

export default function AdminPujarisPage() {
	const [pujaris, setPujaris] = useState<PujariRecord[]>([]);
	const [eligibleMembers, setEligibleMembers] = useState<EligibleMember[]>([]);
	const [loading, setLoading] = useState(true);
	const [submitting, setSubmitting] = useState(false);

	const [memberSearch, setMemberSearch] = useState("");
	const [selectedMemberId, setSelectedMemberId] = useState("");
	const [languagesInput, setLanguagesInput] = useState("Nepali, Sanskrit, Hindi, English");
	const [supportsHomeVisit, setSupportsHomeVisit] = useState(true);
	const [sendInviteEmail, setSendInviteEmail] = useState(true);

	const fetchData = async () => {
		try {
			setLoading(true);
			const res = await fetch("/api/admin/pujaris");
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to fetch Pujaris");
			setPujaris(data.pujaris || []);
			setEligibleMembers(data.eligibleMembers || []);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to load data");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, []);

	const filteredMembers = useMemo(() => {
		const q = memberSearch.trim().toLowerCase();
		if (!q) return eligibleMembers;
		return eligibleMembers.filter(
			(m) =>
				m.fullName.toLowerCase().includes(q) ||
				m.email.toLowerCase().includes(q) ||
				m.membershipId.toLowerCase().includes(q) ||
				m.membershipType.toLowerCase().includes(q)
		);
	}, [eligibleMembers, memberSearch]);

	const handleAssign = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedMemberId) {
			toast.error("Please select an approved member first");
			return;
		}
		try {
			setSubmitting(true);
			const res = await fetch("/api/admin/pujaris", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					membershipRef: selectedMemberId,
					languages: languagesInput
						.split(",")
						.map((s) => s.trim())
						.filter(Boolean),
					supportsHomeVisit,
					sendInviteEmail,
				}),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to assign Pujari");

			toast.success(
				data.invitedWithPasswordSetup
					? "Pujari added and password-setup email sent to member!"
					: "Member added as Pujari!"
			);
			setSelectedMemberId("");
			fetchData();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to assign Pujari");
		} finally {
			setSubmitting(false);
		}
	};

	const togglePujari = async (pujari: PujariRecord, field: "isActive" | "supportsHomeVisit") => {
		try {
			const res = await fetch("/api/admin/pujaris", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					id: pujari._id,
					[field]: !pujari[field],
				}),
			});
			if (!res.ok) throw new Error("Update failed");
			toast.success("Updated Pujari");
			fetchData();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Update failed");
		}
	};

	const sendPasswordSetup = async (pujariId: string) => {
		try {
			const res = await fetch("/api/admin/pujaris", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ id: pujariId, action: "send_password_setup" }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || "Failed to send email");
			toast.success("Password setup email sent to Pujari!");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to send email");
		}
	};

	const removePujari = async (id: string) => {
		if (!confirm("Remove Pujari role from this member?")) return;
		try {
			const res = await fetch(`/api/admin/pujaris?id=${id}`, { method: "DELETE" });
			if (!res.ok) throw new Error("Failed to remove");
			toast.success("Pujari removed");
			fetchData();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to remove");
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Poojaris (Linked to Members)</h1>
					<p className="text-sm text-gray-600">
						Assign any approved Temple Member (including General Members) as a Pujari. They receive extra sidebar menus in their Member Dashboard.
					</p>
				</div>
				<Button variant="outline" onClick={fetchData} className="gap-2">
					<RefreshCw className="w-4 h-4" /> Refresh
				</Button>
			</div>

			{/* Assign Member as Pujari */}
			<form onSubmit={handleAssign} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4 shadow-sm">
				<h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
					<Flame className="w-5 h-5 text-brand_secondary" />
					Assign Approved Member as Pujari
				</h2>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div>
						<Label>Search Approved Members (General / Active / Executive / Advisor)</Label>
						<div className="relative mt-1">
							<Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
							<Input
								value={memberSearch}
								onChange={(e) => setMemberSearch(e.target.value)}
								placeholder="Search by name, email, or membership ID..."
								className="pl-9"
							/>
						</div>
					</div>
					<div>
						<Label>Select Member ({filteredMembers.length} available)</Label>
						<select
							value={selectedMemberId}
							onChange={(e) => setSelectedMemberId(e.target.value)}
							className="mt-1 w-full h-10 rounded-md border border-gray-200 bg-white px-3 text-sm"
							required
						>
							<option value="">-- Choose a Member --</option>
							{filteredMembers.map((m) => (
								<option key={m._id} value={m._id}>
									{m.fullName} ({m.membershipType} • {m.membershipId}) — {m.email}
								</option>
							))}
						</select>
					</div>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div>
						<Label>Languages Spoken (comma separated)</Label>
						<Input
							value={languagesInput}
							onChange={(e) => setLanguagesInput(e.target.value)}
							className="mt-1"
						/>
					</div>
					<div className="flex flex-wrap items-end gap-5 pb-2">
						<label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
							<input
								type="checkbox"
								checked={supportsHomeVisit}
								onChange={(e) => setSupportsHomeVisit(e.target.checked)}
							/>
							Available for Home Visits
						</label>
						<label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
							<input
								type="checkbox"
								checked={sendInviteEmail}
								onChange={(e) => setSendInviteEmail(e.target.checked)}
							/>
							Send Dashboard / Password Setup Email
						</label>
					</div>
				</div>

				<div className="flex justify-end">
					<Button type="submit" disabled={submitting} className="bg-brand_secondary text-white gap-2">
						<Plus className="w-4 h-4" /> {submitting ? "Assigning..." : "Assign Member as Pujari"}
					</Button>
				</div>
			</form>

			{/* Pujari List */}
			<div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
				<div className="px-6 py-4 border-b border-gray-200 font-bold text-gray-900">
					Active &amp; Listed Poojaris ({pujaris.length})
				</div>
				{loading ? (
					<div className="p-8 flex justify-center">
						<UniversalLoader text="Loading..." />
					</div>
				) : pujaris.length === 0 ? (
					<div className="p-8 text-center text-sm text-gray-500">
						No Pujaris assigned yet. Select an approved member above to add your first Pujari.
					</div>
				) : (
					<div className="divide-y divide-gray-100">
						{pujaris.map((pj) => (
							<div key={pj._id} className="p-5 flex flex-wrap items-center justify-between gap-4">
								<div className="space-y-1">
									<div className="flex flex-wrap items-center gap-2">
										<span className="font-bold text-gray-900">{pj.name}</span>
										<span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
											{pj.membershipType} ({pj.membershipId})
										</span>
										{pj.hasPassword ? (
											<span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
												<CheckCircle2 className="w-3 h-3" /> Can Log In
											</span>
										) : (
											<span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
												<AlertCircle className="w-3 h-3" /> Needs Password Setup
											</span>
										)}
									</div>
									<div className="text-xs text-gray-600">
										{pj.email} {pj.phone ? `• ${pj.phone}` : ""} • Languages: {(pj.languages || []).join(", ")}
									</div>
									<div className="text-xs text-gray-500">
										Configured available dates:{" "}
										<strong>
											{(pj.availableDates || []).filter((d) => Array.isArray(d.slots) && d.slots.length > 0).length}
										</strong>
									</div>
								</div>

								<div className="flex flex-wrap items-center gap-2">
									{!pj.hasPassword && (
										<Button
											size="sm"
											variant="outline"
											onClick={() => sendPasswordSetup(pj._id)}
											className="gap-1.5 text-amber-800 border-amber-300"
										>
											<Mail className="w-3.5 h-3.5" /> Send Password Setup
										</Button>
									)}
									<Button
										size="sm"
										variant="outline"
										onClick={() => togglePujari(pj, "supportsHomeVisit")}
									>
										{pj.supportsHomeVisit ? "Home Visit: ON" : "Home Visit: OFF"}
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => togglePujari(pj, "isActive")}
										className={pj.isActive ? "text-emerald-700 border-emerald-200" : "text-gray-500"}
									>
										<UserCheck className="w-3.5 h-3.5 mr-1" />
										{pj.isActive ? "Active" : "Inactive"}
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => removePujari(pj._id)}
										className="text-red-600 hover:text-red-700"
									>
										<Trash2 className="w-3.5 h-3.5" />
									</Button>
								</div>
							</div>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
