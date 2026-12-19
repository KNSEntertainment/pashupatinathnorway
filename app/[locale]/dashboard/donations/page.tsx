"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Users, CheckCircle, Clock, XCircle, Search, Upload, ChevronLeft, ChevronRight, Edit, Plus, RefreshCw, ArrowUpDown, ArrowUp, ArrowDown, X } from "lucide-react";
import { formatNOK } from "@/lib/norwegianCurrency";
import DonationChart from "@/components/DonationChart";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import UniversalLoader from "@/components/ui/UniversalLoader";

interface Donation {
	_id: string;
	donorName: string;
	donorEmail: string;
	donorPhone?: string;
	personalNumber?: string;
	membershipId?: string;
	taxId?: string;
	amount: number;
	currency: string;
	message?: string;
	address?: string;
	isAnonymous: boolean;
	paymentStatus: "pending" | "completed" | "failed" | "refunded";
	stripeSessionId?: string;
	stripePaymentIntentId?: string;
	causeId?: string | null;
	donationType?: "general" | "cause_specific";
	donationPurpose?: "general" | "cause" | "event";
	eventId?: string;
	linkedRegistrationId?: string;
	createdAt: string;
}

type DonationFormData = Partial<Omit<Donation, "_id">>;

interface Event {
	_id: string;
	eventname: string;
	eventdate?: string;
	eventtime?: string;
}

type SortField = "date" | "amount" | "donorName" | "status";
type SortDirection = "asc" | "desc";
type StatusFilter = "all" | "completed" | "pending" | "failed" | "refunded";
type PaymentSourceFilter = "all" | "vipps" | "stripe" | "manual";
type DatePreset = "all" | "today" | "7d" | "30d" | "month" | "year" | "custom";

function getPaymentSource(donation: Donation): "vipps" | "stripe" | "manual" {
	if (donation.stripePaymentIntentId?.startsWith("don-") || donation.stripeSessionId?.startsWith("don-")) {
		return "vipps";
	}
	if (donation.stripePaymentIntentId || donation.stripeSessionId) {
		return "stripe";
	}
	return "manual";
}

export default function DonationsManagement() {
	const router = useRouter();
	const [donations, setDonations] = useState<Donation[]>([]);
	const [loading, setLoading] = useState(true);
	const [searchTerm, setSearchTerm] = useState("");
	const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
	const [sourceFilter, setSourceFilter] = useState<PaymentSourceFilter>("all");
	const [datePreset, setDatePreset] = useState<DatePreset>("all");
	const [dateFrom, setDateFrom] = useState("");
	const [dateTo, setDateTo] = useState("");
	const [sortField, setSortField] = useState<SortField>("date");
	const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
	const [currentPage, setCurrentPage] = useState(1);
	const [itemsPerPage, setItemsPerPage] = useState(10);
	const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
	const [isEditModalOpen, setIsEditModalOpen] = useState(false);
	const [stats, setStats] = useState({
		total: 0,
		completed: 0,
		pending: 0,
		totalAmount: 0,
	});
	const [isAddModalOpen, setIsAddModalOpen] = useState(false);
	const [syncingDonationId, setSyncingDonationId] = useState<string | null>(null);
	const [events, setEvents] = useState<Event[]>([]);
	const getDefaultNewDonation = (): DonationFormData => ({
		donorName: "",
		donorEmail: "",
		donorPhone: "",
		personalNumber: "",
		address: "",
		amount: 0,
		currency: "NOK",
		message: "",
		isAnonymous: false,
		paymentStatus: "completed",
		donationType: "general",
		donationPurpose: "general",
		eventId: "",
		createdAt: new Date().toISOString(),
	});
	const [newDonation, setNewDonation] = useState<DonationFormData>(getDefaultNewDonation);

	useEffect(() => {
		fetchDonations();
	}, []);

	useEffect(() => {
		fetchEvents();
	}, []);

	const fetchDonations = async () => {
		try {
			const response = await fetch(`/api/donations`);
			const data = await response.json();
			setDonations(data.donations || data);

			// Calculate stats from all donations
			const allDonations = data.donations || data;
			const completed = allDonations.filter((d: Donation) => d.paymentStatus === "completed");
			const pending = allDonations.filter((d: Donation) => d.paymentStatus === "pending");
			const totalAmount = completed.reduce((sum: number, d: Donation) => sum + d.amount, 0);

			setStats({
				total: allDonations.length,
				completed: completed.length,
				pending: pending.length,
				totalAmount,
			});
		} catch (error) {
			console.error("Error fetching donations:", error);
		} finally {
			setLoading(false);
		}
	};

	const fetchEvents = async () => {
		try {
			const response = await fetch("/api/events");
			const data = await response.json();
			setEvents(data.events || []);
		} catch (error) {
			console.error("Error fetching events:", error);
			setEvents([]);
		}
	};

	const getStatusBadge = (status: string) => {
		switch (status) {
			case "completed":
				return (
					<Badge className="bg-success text-white">
						<CheckCircle className="w-3 h-3 mr-1" />
						Completed
					</Badge>
				);
			case "pending":
				return (
					<Badge className="bg-brand_primary text-white">
						<Clock className="w-3 h-3 mr-1" />
						Pending
					</Badge>
				);
			case "failed":
				return (
					<Badge className="bg-red-500 text-white">
						<XCircle className="w-3 h-3 mr-1" />
						Failed
					</Badge>
				);
			case "refunded":
				return (
					<Badge className="bg-gray-500 text-white">
						<XCircle className="w-3 h-3 mr-1" />
						Refunded
					</Badge>
				);
			default:
				return <Badge>{status}</Badge>;
		}
	};

	const formatDate = (dateString: string) => {
		return new Date(dateString).toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	};

	const toDateTimeLocalValue = (dateString?: string) => {
		if (!dateString) return "";
		const date = new Date(dateString);
		if (Number.isNaN(date.getTime())) return "";
		const offsetMs = date.getTimezoneOffset() * 60 * 1000;
		return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
	};

	const fromDateTimeLocalValue = (value: string) => {
		if (!value) return "";
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return "";
		return date.toISOString();
	};

	const handleEditDonation = (donation: Donation) => {
		setEditingDonation({ ...donation, personalNumber: "" });
		setIsEditModalOpen(true);
	};

	const handleCloseEditModal = () => {
		setIsEditModalOpen(false);
		setEditingDonation(null);
	};

	const handleCloseAddModal = () => {
		setIsAddModalOpen(false);
		setNewDonation(getDefaultNewDonation());
	};

	const handleSaveDonation = async (updatedDonation: Partial<Donation>) => {
		if (!editingDonation) return;

		try {
			if (!updatedDonation.donorName?.trim()) {
				alert("Donor name is required");
				return;
			}

			if (!updatedDonation.amount || Number(updatedDonation.amount) <= 0) {
				alert("Amount must be greater than 0");
				return;
			}

			const response = await fetch(`/api/donations/${editingDonation._id}`, {
				method: "PUT",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify(updatedDonation),
			});

			if (response.ok) {
				// Refresh donations list
				fetchDonations();
				handleCloseEditModal();
			} else {
				const error = await response.json();
				console.error("Failed to update donation:", error);
				alert(error.error || error.details || "Failed to update donation");
			}
		} catch (error) {
			console.error("Error updating donation:", error);
			alert(error instanceof Error ? error.message : "Error updating donation");
		}
	};

	const handleSyncVippsDonation = async (donation: Donation) => {
		const reference = donation.stripePaymentIntentId || donation.stripeSessionId;
		if (!reference) return;

		setSyncingDonationId(donation._id);
		try {
			const response = await fetch(`/api/vipps/payment-status?reference=${encodeURIComponent(reference)}`);
			const data = await response.json();

			if (!response.ok) {
				alert(data.error || data.details || "Failed to verify payment with Vipps");
				return;
			}

			await fetchDonations();

			if (data.state === "AUTHORIZED") {
				alert("Vipps payment verified and marked as Completed.");
			} else if (["ABORTED", "EXPIRED", "TERMINATED"].includes(data.state)) {
				alert(`Vipps payment was ${data.state.toLowerCase()} and marked as Failed.`);
			} else {
				alert(`Vipps payment is still ${data.state}.`);
			}
		} catch (error) {
			console.error("Error syncing Vipps donation:", error);
			alert("Failed to verify payment with Vipps");
		} finally {
			setSyncingDonationId(null);
		}
	};

	const handleAddDonation = async () => {
		try {
			if (!newDonation.donorName?.trim()) {
				alert("Donor name is required");
				return;
			}

			if (!newDonation.amount || Number(newDonation.amount) <= 0) {
				alert("Amount must be greater than 0");
				return;
			}

			const response = await fetch("/api/donations", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify(newDonation),
			});

			if (response.ok) {
				// Refresh donations list
				fetchDonations();
				handleCloseAddModal();
			} else {
				const error = await response.json();
				console.error("Failed to add donation:", error);
				alert(error.error || error.details || "Failed to add donation");
			}
		} catch (error) {
			console.error("Error adding donation:", error);
			alert(error instanceof Error ? error.message : "Error adding donation");
		}
	};

	const statusCounts = useMemo(() => {
		const counts = { all: donations.length, completed: 0, pending: 0, failed: 0, refunded: 0 };
		for (const d of donations) {
			if (d.paymentStatus in counts) {
				counts[d.paymentStatus] += 1;
			}
		}
		return counts;
	}, [donations]);

	const filteredDonations = useMemo(() => {
		const searchLower = searchTerm.trim().toLowerCase();
		const now = new Date();
		const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		let rangeStart: Date | null = null;
		let rangeEnd: Date | null = null;

		if (datePreset === "today") {
			rangeStart = startOfToday;
		} else if (datePreset === "7d") {
			rangeStart = new Date(startOfToday);
			rangeStart.setDate(rangeStart.getDate() - 6);
		} else if (datePreset === "30d") {
			rangeStart = new Date(startOfToday);
			rangeStart.setDate(rangeStart.getDate() - 29);
		} else if (datePreset === "month") {
			rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
		} else if (datePreset === "year") {
			rangeStart = new Date(now.getFullYear(), 0, 1);
		} else if (datePreset === "custom") {
			if (dateFrom) {
				rangeStart = new Date(`${dateFrom}T00:00:00`);
			}
			if (dateTo) {
				rangeEnd = new Date(`${dateTo}T23:59:59.999`);
			}
		}

		const filtered = donations.filter((donation) => {
			if (statusFilter !== "all" && donation.paymentStatus !== statusFilter) {
				return false;
			}

			if (sourceFilter !== "all" && getPaymentSource(donation) !== sourceFilter) {
				return false;
			}

			if (rangeStart || rangeEnd) {
				const createdAt = new Date(donation.createdAt);
				if (Number.isNaN(createdAt.getTime())) return false;
				if (rangeStart && createdAt < rangeStart) return false;
				if (rangeEnd && createdAt > rangeEnd) return false;
			}

			if (searchLower) {
				const donorName = donation.isAnonymous ? "anonymous" : (donation.donorName || "").toLowerCase();
				const donorEmail = donation.donorEmail?.toLowerCase() || "";
				const message = donation.message?.toLowerCase() || "";
				const donorPhone = donation.donorPhone?.toLowerCase() || "";
				const address = donation.address?.toLowerCase() || "";
				const taxId = donation.taxId?.toLowerCase() || "";
				const membershipId = donation.membershipId?.toLowerCase() || "";
				const reference = (donation.stripePaymentIntentId || donation.stripeSessionId || "").toLowerCase();

				const matchesSearch =
					donorName.includes(searchLower) ||
					donorEmail.includes(searchLower) ||
					message.includes(searchLower) ||
					donorPhone.includes(searchLower) ||
					address.includes(searchLower) ||
					taxId.includes(searchLower) ||
					membershipId.includes(searchLower) ||
					reference.includes(searchLower);

				if (!matchesSearch) return false;
			}

			return true;
		});

		const multiplier = sortDirection === "asc" ? 1 : -1;
		return [...filtered].sort((a, b) => {
			if (sortField === "amount") {
				return (a.amount - b.amount) * multiplier;
			}
			if (sortField === "donorName") {
				const nameA = (a.isAnonymous ? "Anonymous" : a.donorName || "").toLowerCase();
				const nameB = (b.isAnonymous ? "Anonymous" : b.donorName || "").toLowerCase();
				return nameA.localeCompare(nameB) * multiplier;
			}
			if (sortField === "status") {
				return a.paymentStatus.localeCompare(b.paymentStatus) * multiplier;
			}
			const timeA = new Date(a.createdAt).getTime() || 0;
			const timeB = new Date(b.createdAt).getTime() || 0;
			return (timeA - timeB) * multiplier;
		});
	}, [donations, searchTerm, statusFilter, sourceFilter, datePreset, dateFrom, dateTo, sortField, sortDirection]);

	const filteredCompletedTotal = useMemo(
		() => filteredDonations.filter((d) => d.paymentStatus === "completed").reduce((sum, d) => sum + d.amount, 0),
		[filteredDonations],
	);

	const hasActiveFilters =
		searchTerm.trim() !== "" ||
		statusFilter !== "all" ||
		sourceFilter !== "all" ||
		datePreset !== "all";

	const handleResetFilters = () => {
		setSearchTerm("");
		setStatusFilter("all");
		setSourceFilter("all");
		setDatePreset("all");
		setDateFrom("");
		setDateTo("");
		setSortField("date");
		setSortDirection("desc");
	};

	const handleHeaderSort = (field: SortField) => {
		if (sortField === field) {
			setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
		} else {
			setSortField(field);
			setSortDirection(field === "donorName" || field === "status" ? "asc" : "desc");
		}
	};

	const renderSortIcon = (field: SortField) => {
		if (sortField !== field) {
			return <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />;
		}
		return sortDirection === "asc" ? (
			<ArrowUp className="w-3.5 h-3.5 text-gray-900" />
		) : (
			<ArrowDown className="w-3.5 h-3.5 text-gray-900" />
		);
	};

	// Pagination logic
	const totalPages = Math.ceil(filteredDonations.length / itemsPerPage);
	const startIndex = (currentPage - 1) * itemsPerPage;
	const endIndex = startIndex + itemsPerPage;
	const paginatedDonations = filteredDonations.slice(startIndex, endIndex);

	// Reset to page 1 when filters, sorting, or page size changes
	useEffect(() => {
		setCurrentPage(1);
	}, [searchTerm, statusFilter, sourceFilter, datePreset, dateFrom, dateTo, sortField, sortDirection, itemsPerPage]);

	const paginationControls =
		totalPages > 1 ? (
			<div className="flex flex-wrap items-center justify-between gap-2 my-4">
				<div className="text-sm text-gray-600">
					Showing {startIndex + 1} to {Math.min(endIndex, filteredDonations.length)} of {filteredDonations.length} donations
				</div>
				<div className="flex items-center gap-2">
					<Button variant="outline" size="sm" onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))} disabled={currentPage === 1}>
						<ChevronLeft className="w-4 h-4" />
						Previous
					</Button>

					<span className="text-sm text-gray-600 px-2 tabular-nums">
						Page {currentPage} of {totalPages}
					</span>

					<Button variant="outline" size="sm" onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages}>
						Next
						<ChevronRight className="w-4 h-4" />
					</Button>
				</div>
			</div>
		) : null;

	if (loading) {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<UniversalLoader />
			</div>
		);
	}

	return (
		<DashboardPageLayout
			title="Donations Management"
			description="Track and manage all donations"
			icon="Heart"
			actions={
				<div className="text-right">
					<p className="text-sm text-gray-500 font-medium uppercase tracking-wide">Total Donations till Date</p>
					<p className="text-4xl md:text-5xl font-bold text-green-700 mt-1">{formatNOK(stats.totalAmount)}</p>
					<p className="text-sm text-gray-600 mt-1">From {stats.total} donors</p>
				</div>
			}
		>
			{/* Donations Table */}
			<Card className="border-0 shadow-lg">
				<CardHeader>
					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
						<CardTitle className="flex items-center gap-2">
							<Users className="w-5 h-5" />
							Donations Record
						</CardTitle>
						<div className="flex flex-col sm:flex-row gap-3">
							<div className="relative">
								<Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
								<Input type="text" placeholder="Search name, phone, email, ref..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10 w-full sm:w-72" />
							</div>
							<Button onClick={() => setIsAddModalOpen(true)} size="sm" className="bg-green-600 hover:bg-green-700 text-white whitespace-nowrap">
								<Plus className="w-4 h-4 mr-1" />
								Add Donation
							</Button>
							<Button onClick={() => router.push("donations/bulk-upload")} variant="outline" size="sm" className="whitespace-nowrap">
								<Upload className="w-4 h-4 mr-1" />
								Bulk Upload
							</Button>
						</div>
					</div>
				</CardHeader>
				<CardContent>
					{/* Filter & Sort Controls */}
					<div className="mb-5 p-4 bg-stone-50/80 border border-stone-200 rounded-lg space-y-3">
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
							<div>
								<label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
								<Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
									<SelectTrigger className="bg-white">
										<SelectValue placeholder="All Statuses" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">All Statuses ({statusCounts.all})</SelectItem>
										<SelectItem value="completed">Completed ({statusCounts.completed})</SelectItem>
										<SelectItem value="pending">Pending ({statusCounts.pending})</SelectItem>
										<SelectItem value="failed">Failed ({statusCounts.failed})</SelectItem>
										<SelectItem value="refunded">Refunded ({statusCounts.refunded})</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div>
								<label className="block text-xs font-medium text-gray-600 mb-1">Payment Method</label>
								<Select value={sourceFilter} onValueChange={(value) => setSourceFilter(value as PaymentSourceFilter)}>
									<SelectTrigger className="bg-white">
										<SelectValue placeholder="All Methods" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">All Methods</SelectItem>
										<SelectItem value="vipps">Vipps</SelectItem>
										<SelectItem value="stripe">Stripe</SelectItem>
										<SelectItem value="manual">Manual / Bulk</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div>
								<label className="block text-xs font-medium text-gray-600 mb-1">Date Range</label>
								<Select value={datePreset} onValueChange={(value) => setDatePreset(value as DatePreset)}>
									<SelectTrigger className="bg-white">
										<SelectValue placeholder="All Time" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">All Time</SelectItem>
										<SelectItem value="today">Today</SelectItem>
										<SelectItem value="7d">Last 7 Days</SelectItem>
										<SelectItem value="30d">Last 30 Days</SelectItem>
										<SelectItem value="month">This Month</SelectItem>
										<SelectItem value="year">This Year</SelectItem>
										<SelectItem value="custom">Custom Range</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div>
								<label className="block text-xs font-medium text-gray-600 mb-1">Sort By</label>
								<Select
									value={`${sortField}-${sortDirection}`}
									onValueChange={(value) => {
										const [field, direction] = value.split("-") as [SortField, SortDirection];
										setSortField(field);
										setSortDirection(direction);
									}}
								>
									<SelectTrigger className="bg-white">
										<SelectValue placeholder="Newest First" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="date-desc">Newest First</SelectItem>
										<SelectItem value="date-asc">Oldest First</SelectItem>
										<SelectItem value="amount-desc">Highest Amount</SelectItem>
										<SelectItem value="amount-asc">Lowest Amount</SelectItem>
										<SelectItem value="donorName-asc">Donor Name (A–Z)</SelectItem>
										<SelectItem value="donorName-desc">Donor Name (Z–A)</SelectItem>
										<SelectItem value="status-asc">Status (A–Z)</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div>
								<label className="block text-xs font-medium text-gray-600 mb-1">Rows per page</label>
								<Select value={String(itemsPerPage)} onValueChange={(value) => setItemsPerPage(Number(value))}>
									<SelectTrigger className="bg-white">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="10">10 rows</SelectItem>
										<SelectItem value="25">25 rows</SelectItem>
										<SelectItem value="50">50 rows</SelectItem>
										<SelectItem value="100">100 rows</SelectItem>
									</SelectContent>
								</Select>
							</div>
						</div>

						{datePreset === "custom" && (
							<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
								<div>
									<label className="block text-xs font-medium text-gray-600 mb-1">From Date</label>
									<Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="bg-white" />
								</div>
								<div>
									<label className="block text-xs font-medium text-gray-600 mb-1">To Date</label>
									<Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="bg-white" />
								</div>
							</div>
						)}

						<div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-gray-600">
							<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
								<span>
									Showing <strong className="text-gray-900">{filteredDonations.length}</strong> of {donations.length} donations
								</span>
								<span>·</span>
								<span>
									Completed total: <strong className="text-green-700 tabular-nums">{formatNOK(filteredCompletedTotal)}</strong>
								</span>
							</div>
							{hasActiveFilters && (
								<Button variant="ghost" size="sm" onClick={handleResetFilters} className="h-7 px-2 text-xs text-gray-700 hover:text-gray-900">
									<X className="w-3.5 h-3.5 mr-1" />
									Clear filters
								</Button>
							)}
						</div>
					</div>

					{paginationControls}
					<div className="overflow-x-auto">
						<table className="w-full">
							<thead>
								<tr className="border-b border-gray-200">
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">
										<button type="button" onClick={() => handleHeaderSort("donorName")} className="inline-flex items-center gap-1 hover:text-brand_secondary">
											Donor
											{renderSortIcon("donorName")}
										</button>
									</th>
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">
										<button type="button" onClick={() => handleHeaderSort("date")} className="inline-flex items-center gap-1 hover:text-brand_secondary">
											Date
											{renderSortIcon("date")}
										</button>
									</th>
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">
										<button type="button" onClick={() => handleHeaderSort("amount")} className="inline-flex items-center gap-1 hover:text-brand_secondary">
											Amount
											{renderSortIcon("amount")}
										</button>
									</th>
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">
										<button type="button" onClick={() => handleHeaderSort("status")} className="inline-flex items-center gap-1 hover:text-brand_secondary">
											Status
											{renderSortIcon("status")}
										</button>
									</th>
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">Message</th>
									<th className="text-left py-3 px-4 text-sm font-semibold text-gray-900">Actions</th>
								</tr>
							</thead>
							<tbody>
								{paginatedDonations.length === 0 ? (
									<tr>
										<td colSpan={6} className="text-center py-8 text-gray-500">
											{hasActiveFilters ? "No donations found matching your filters" : "No donations yet"}
										</td>
									</tr>
								) : (
									paginatedDonations.map((donation) => {
										const source = getPaymentSource(donation);
										const sourceLabel = source === "vipps" ? "Vipps" : source === "stripe" ? "Stripe" : "Manual";
										return (
											<tr key={donation._id} className="border-b border-gray-100 hover:bg-light transition-colors">
												<td className="py-3 px-4">
													<div className="space-y-1">
														<p className="font-medium text-gray-900">{donation.isAnonymous ? "Anonymous" : donation.donorName}</p>
														<div className="text-xs text-gray-500 space-y-0.5">
															{donation.donorEmail &&
																donation.donorEmail !== "anonymous@rspnorway.org" &&
																donation.donorEmail !== "anonymous@nepalihindu.no" && (
																	<p>✉️ {donation.donorEmail}</p>
																)}
															{donation.donorPhone && <p>📱 {donation.donorPhone}</p>}
															{donation.address && <p>📍 {donation.address}</p>}
														</div>
													</div>
												</td>
												<td className="py-3 px-4 text-sm text-gray-600 whitespace-nowrap tabular-nums">
													{formatDate(donation.createdAt)}
												</td>
												<td className="py-3 px-4">
													<p className="font-bold text-gray-900 tabular-nums">{formatNOK(donation.amount)}</p>
												</td>
												<td className="py-3 px-4">
													<div className="flex flex-col items-start gap-1">
														{getStatusBadge(donation.paymentStatus)}
														<span className="text-xs text-gray-500 font-medium">{sourceLabel}</span>
													</div>
												</td>
												<td className="py-3 px-4 text-sm text-gray-600 max-w-xs truncate">{donation.message || "-"}</td>
												<td className="py-3 px-4">
													<div className="flex items-center gap-2">
														<Button variant="outline" size="sm" onClick={() => handleEditDonation(donation)} className="flex items-center gap-1">
															<Edit className="w-4 h-4" />
															Edit
														</Button>
														{donation.paymentStatus === "pending" && source === "vipps" && (
															<Button
																variant="outline"
																size="sm"
																onClick={() => handleSyncVippsDonation(donation)}
																disabled={syncingDonationId === donation._id}
																className="flex items-center gap-1"
															>
																<RefreshCw className={`w-4 h-4 ${syncingDonationId === donation._id ? "animate-spin" : ""}`} />
																{syncingDonationId === donation._id ? "Checking..." : "Verify Vipps"}
															</Button>
														)}
													</div>
												</td>
											</tr>
										);
									})
								)}
							</tbody>
						</table>
					</div>

					{paginationControls}
				</CardContent>
			</Card>
			{/* Donation Patterns Chart */}
			<DonationChart className="w-full" />

			{/* Edit Donation Modal */}
			{isEditModalOpen && editingDonation && (
				<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
					<div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
						<div className="flex justify-between items-center mb-6">
							<h2 className="text-xl font-bold text-gray-900">Edit Donation</h2>
							<Button variant="ghost" size="sm" onClick={handleCloseEditModal}>
								✕
							</Button>
						</div>

						<div className="space-y-4">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donation Date</label>
									<Input type="datetime-local" value={toDateTimeLocalValue(editingDonation.createdAt)} onChange={(e) => setEditingDonation({ ...editingDonation, createdAt: fromDateTimeLocalValue(e.target.value) })} />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Name</label>
									<Input defaultValue={editingDonation.donorName} onChange={(e) => setEditingDonation({ ...editingDonation, donorName: e.target.value })} placeholder="Enter donor name" />
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Email</label>
									<Input type="text" value={editingDonation.donorEmail || ""} onChange={(e) => setEditingDonation({ ...editingDonation, donorEmail: e.target.value })} placeholder="Enter donor email" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Phone</label>
									<Input value={editingDonation.donorPhone || ""} onChange={(e) => setEditingDonation({ ...editingDonation, donorPhone: e.target.value })} placeholder="Enter donor phone" />
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Personal Number</label>
									<Input value={editingDonation.personalNumber || ""} onChange={(e) => setEditingDonation({ ...editingDonation, personalNumber: e.target.value })} placeholder="11 digits" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
									<Input value={editingDonation.address || ""} onChange={(e) => setEditingDonation({ ...editingDonation, address: e.target.value })} placeholder="Enter donor address" />
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Amount (NOK)</label>
									<Input type="number" defaultValue={editingDonation.amount} onChange={(e) => setEditingDonation({ ...editingDonation, amount: parseInt(e.target.value) || 0 })} placeholder="Enter amount" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Payment Status</label>
									<select defaultValue={editingDonation.paymentStatus} onChange={(e) => setEditingDonation({ ...editingDonation, paymentStatus: e.target.value as "pending" | "completed" | "failed" | "refunded" })} className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_primary">
										<option value="pending">Pending</option>
										<option value="completed">Completed</option>
										<option value="failed">Failed</option>
										<option value="refunded">Refunded</option>
									</select>
								</div>
							</div>

							<div>
								<label className="block text-sm font-medium text-gray-700 mb-1">Event</label>
								<select
									value={editingDonation.eventId || ""}
									onChange={(e) =>
										setEditingDonation({
											...editingDonation,
											eventId: e.target.value,
											donationPurpose: e.target.value ? "event" : "general",
										})
									}
									className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_primary"
								>
									<option value="">No event</option>
									{events.map((event) => (
										<option key={event._id} value={event._id}>
											{event.eventname}
										</option>
									))}
								</select>
							</div>

							<div>
								<label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
								<textarea defaultValue={editingDonation.message || ""} onChange={(e) => setEditingDonation({ ...editingDonation, message: e.target.value })} placeholder="Enter donation message" className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_primary" rows={3} />
							</div>

							<div className="flex items-center gap-2">
								<input type="checkbox" defaultChecked={editingDonation.isAnonymous} onChange={(e) => setEditingDonation({ ...editingDonation, isAnonymous: e.target.checked })} className="w-4 h-4 text-brand_primary border-gray-300 rounded focus:ring-brand_primary" id="anonymous-edit" />
								<label htmlFor="anonymous-edit" className="text-sm text-gray-700">
									Hide donor name (Anonymous)
								</label>
							</div>
						</div>

						<div className="flex justify-end gap-3 mt-6">
							<Button variant="outline" onClick={handleCloseEditModal}>
								Cancel
							</Button>
							<Button onClick={() => handleSaveDonation(editingDonation)} className="bg-brand_secondary/80 text-white hover:bg-brand_secondary">
								Save Changes
							</Button>
						</div>
					</div>
				</div>
			)}

			{/* Add Donation Modal */}
			{isAddModalOpen && (
				<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
					<div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
						<div className="flex justify-between items-center mb-6">
							<h2 className="text-xl font-bold text-gray-900">Add New Donation</h2>
							<Button variant="ghost" size="sm" onClick={handleCloseAddModal}>
								✕
							</Button>
						</div>
						<div className="space-y-4">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donation Date</label>
									<Input type="datetime-local" value={toDateTimeLocalValue(newDonation.createdAt)} onChange={(e) => setNewDonation({ ...newDonation, createdAt: fromDateTimeLocalValue(e.target.value) })} />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Name</label>
									<Input value={newDonation.donorName || ""} onChange={(e) => setNewDonation({ ...newDonation, donorName: e.target.value })} placeholder="Enter donor name" />
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Amount (NOK)</label>
									<Input type="number" value={newDonation.amount || ""} onChange={(e) => setNewDonation({ ...newDonation, amount: parseInt(e.target.value) || 0 })} placeholder="Enter amount" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Event</label>
									<select
										value={newDonation.eventId || ""}
										onChange={(e) =>
											setNewDonation({
												...newDonation,
												eventId: e.target.value,
												donationPurpose: e.target.value ? "event" : "general",
											})
										}
										className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_primary"
									>
										<option value="">No event</option>
										{events.map((event) => (
											<option key={event._id} value={event._id}>
												{event.eventname}
											</option>
										))}
									</select>
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Email</label>
									<Input type="text" value={newDonation.donorEmail || ""} onChange={(e) => setNewDonation({ ...newDonation, donorEmail: e.target.value })} placeholder="Enter donor email" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Donor Phone</label>
									<Input value={newDonation.donorPhone || ""} onChange={(e) => setNewDonation({ ...newDonation, donorPhone: e.target.value })} placeholder="Enter donor phone" />
								</div>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Personal Number</label>
									<Input value={newDonation.personalNumber || ""} onChange={(e) => setNewDonation({ ...newDonation, personalNumber: e.target.value })} placeholder="11 digits" />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
									<Input value={newDonation.address || ""} onChange={(e) => setNewDonation({ ...newDonation, address: e.target.value })} placeholder="Enter donor address" />
								</div>
							</div>

							<div>
								<label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
								<textarea value={newDonation.message || ""} onChange={(e) => setNewDonation({ ...newDonation, message: e.target.value })} placeholder="Enter donation message" className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand_primary" rows={3} />
							</div>
						</div>

						<div className="flex justify-end gap-3 mt-6">
							<Button variant="outline" onClick={handleCloseAddModal}>
								Cancel
							</Button>
							<Button onClick={handleAddDonation} className="bg-green-600 hover:bg-green-700 text-white">
								Add Donation
							</Button>
						</div>
					</div>
				</div>
			)}
		</DashboardPageLayout>
	);
}
