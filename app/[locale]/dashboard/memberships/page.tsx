"use client";

import React, { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import useFetchData from "@/hooks/useFetchData";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trash2, Eye, CheckCircle, XCircle, Clock, User, Mail, Phone, X, Edit, Download, Upload, ChevronLeft, ChevronRight, AlertTriangle, Plus, Crown, Users, Key, Archive, UserMinus, ShieldCheck, Search } from "lucide-react";
import DashboardPageLayout from "@/components/layout/DashboardPageLayout";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Membership } from "@/types";
import { Link } from "@/i18n/navigation";
import ExecutiveMemberReorder from "@/components/ExecutiveMemberReorder";
import BrregDashboardPanel from "@/components/membership/BrregDashboardPanel";
import MembershipExportVerificationModal, {
	EXPORT_VERIFICATION_HEADER,
} from "@/components/membership/MembershipExportVerificationModal";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { canAccessMemberships } from "@/lib/roles";
import {
	ADULT_MINIMUM_AGE,
	BRREG_REASON_CODES,
	BRREG_REASON_CONFIG,
	CHILD_AGE_CATEGORIES,
	CHILD_AGE_CATEGORY_CONFIG,
	MEMBERSHIP_TYPES,
	MEMBERSHIP_TYPE_CONFIG,
	OSLO_VERIFICATION_CONFIG,
	OSLO_VERIFICATION_STATUSES,
	calculateAgeFromPersonalNumber,
	getAvailableReportingYears,
	getBrregReasonConfig,
	getChildAgeCategoryConfig,
	getChildCategoryFromPersonalNumber,
	getMembershipTypeBadgeClass,
	getOsloVerificationConfig,
	isAdultAge,
	isBoardMembershipType,
	isChildAge,
	isLoginEligibleType,
} from "@/lib/membership";

const maskPersonalNumber = (personalNumber: string): string => {
	if (!personalNumber || personalNumber.length < 5) {
		return personalNumber || "Not provided";
	}
	const visiblePart = personalNumber.slice(0, -5);
	const maskedPart = "*****";
	return visiblePart + maskedPart;
};

export default function MembershipsPage() {
	const [activeTab, setActiveTab] = useState<"members" | "brreg" | "executive">("members");
	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [typeFilter, setTypeFilter] = useState("");
	const [childCategoryFilter, setChildCategoryFilter] = useState("");
	const [osloStatusFilter, setOsloStatusFilter] = useState("");
	const [brregReasonFilter, setBrregReasonFilter] = useState("");
	const [yearFilter, setYearFilter] = useState("");
	const [currentPage, setCurrentPage] = useState(1);
	const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
	const [bulkStatus, setBulkStatus] = useState("");
	const [bulkType, setBulkType] = useState("");
	const [bulkBrregStatus, setBulkBrregStatus] = useState("");
	const [bulkBrregNote, setBulkBrregNote] = useState("");
	const [csvExportMode, setCsvExportMode] = useState<"filtered" | "followup" | "needs_action" | "brreg_submission">("filtered");
	const [exportModalOpen, setExportModalOpen] = useState(false);
	const [viewingMember, setViewingMember] = useState<Membership | null>(null);
	const [editingMember, setEditingMember] = useState<Membership | null>(null);
	const [editFormData, setEditFormData] = useState<Partial<Membership>>({});
	const [addingMember, setAddingMember] = useState(false);
	const [addFormData, setAddFormData] = useState<Partial<Membership>>({
		membershipType: "General",
		membershipStatus: "pending",
		createdAt: new Date().toISOString().slice(0, 10),
	});
	const [passwordResetLoading, setPasswordResetLoading] = useState<string[]>([]);
	const [archiveTermEnd, setArchiveTermEnd] = useState(() => new Date().toISOString().slice(0, 10));
	const [archiveTermStartFallback, setArchiveTermStartFallback] = useState("");
	const [archivingBoard, setArchivingBoard] = useState(false);
	const [resigningMember, setResigningMember] = useState<Membership | null>(null);
	const [resignDate, setResignDate] = useState(() => new Date().toISOString().slice(0, 10));
	const [resignTermStartFallback, setResignTermStartFallback] = useState("");
	const [resigningLoading, setResigningLoading] = useState(false);
	const [resendWelcomeLoading, setResendWelcomeLoading] = useState(false);
	const { data: session, status: sessionStatus } = useSession();
	const hasMembershipAccess = canAccessMemberships(session?.user?.role);
	const MEMBERS_PER_PAGE = 500;
	const { data: memberships, error, loading, mutate } = useFetchData(
		hasMembershipAccess ? "/api/membership" : null,
		"memberships",
	);
	const { toast } = useToast();

	useEffect(() => {
		if (typeof window === "undefined") return;
		const params = new URLSearchParams(window.location.search);
		const tab = params.get("tab");
		const year = params.get("year");
		const osloStatus = params.get("osloStatus");
		const brregReason = params.get("brregReason");
		if (tab === "brreg" || tab === "executive" || tab === "members") {
			setActiveTab(tab);
		}
		if (year !== null) setYearFilter(year);
		if (osloStatus !== null) setOsloStatusFilter(osloStatus);
		if (brregReason !== null) setBrregReasonFilter(brregReason);
	}, []);

	if (sessionStatus === "loading" || (hasMembershipAccess && loading)) return (
		<div className="flex items-center justify-center min-h-[60vh]">
			<UniversalLoader text="Loading..." />
		</div>
	);
	if (!hasMembershipAccess) {
		return (
			<div className="flex items-center justify-center h-64">
				<div className="text-center">
					<h2 className="text-xl font-semibold text-gray-900 mb-2">Access Denied</h2>
					<p className="text-gray-600">You do not have permission to access the Memberships page.</p>
				</div>
			</div>
		);
	}
	if (error) return <p>Error: {error}</p>;

	// const handleDelete = async (id: string) => {
	// 	if (window.confirm("Are you sure you want to delete this membership?")) {
	// 		try {
	// 			const response = await fetch(`/api/membership/${id}`, {
	// 				method: "DELETE",
	// 			});
	// 			if (!response.ok) {
	// 				throw new Error("Failed to delete membership");
	// 			}
	// 			toast({
	// 				title: "Success",
	// 				description: "Membership deleted successfully",
	// 			});
	// 			mutate();
	// 		} catch (error) {
	// 			console.error("Error deleting membership:", error);
	// 			toast({
	// 				title: "Error",
	// 				description: "Failed to delete membership. Please try again.",
	// 				variant: "destructive",
	// 			});
	// 		}
	// 	}
	// };

	const handleStatusUpdate = async (id: string, newStatus: string) => {
		try {
			const response = await fetch(`/api/membership/${id}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ membershipStatus: newStatus }),
			});
			if (!response.ok) {
				const errData = await response.json().catch(() => ({}));
				throw new Error(errData.error || "Failed to update status");
			}

			const data = await response.json();

			if (newStatus === "approved") {
				if (data.emailSent) {
					toast({
						title: "Success",
						description: "Membership approved and welcome email sent successfully",
					});
				} else {
					toast({
						title: "Approved (Email Failed)",
						description: data.emailError ? `Membership approved, but welcome email failed: ${data.emailError}` : "Membership approved, but welcome email could not be sent. Check email provider quota.",
						variant: "destructive",
					});
				}
			} else {
				toast({
					title: "Success",
					description: `Membership ${newStatus} successfully`,
				});
			}

			mutate();
		} catch (error) {
			console.error("Error updating status:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to update status. Please try again.",
				variant: "destructive",
			});
		}
	};

	const handleResendWelcomeEmail = async (memberId: string) => {
		setResendWelcomeLoading(true);
		try {
			const response = await fetch("/api/membership/send-welcome-email", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ membershipId: memberId }),
			});
			const data = await response.json();
			if (!response.ok) {
				throw new Error(data.error || "Failed to send welcome email");
			}
			toast({
				title: "Success",
				description: "Welcome email sent successfully",
			});
		} catch (error) {
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to send welcome email",
				variant: "destructive",
			});
		} finally {
			setResendWelcomeLoading(false);
		}
	};

	const handleEdit = (member: Membership) => {
		setEditingMember(member);
		let formattedJoinedDate = "";
		if (member.createdAt) {
			const d = new Date(member.createdAt);
			if (!isNaN(d.getTime())) {
				formattedJoinedDate = d.toISOString().split("T")[0];
			}
		}
		setEditFormData({
			firstName: member.firstName,
			middleName: member.middleName || "",
			lastName: member.lastName,
			email: member.email,
			phone: member.phone,
			address: member.address,
			city: member.city,
			postalCode: member.postalCode,
			// Don't include personalNumber in edit form - it shouldn't be changed
			gender: member.gender,
			fylke: member.fylke,
			kommune: member.kommune,
			membershipType: member.membershipType,
			membershipStatus: member.membershipStatus,
			osloVerificationStatus: member.osloVerificationStatus || "pending",
			osloVerificationReason: member.osloVerificationReason || "",
			osloVerificationNote: member.osloVerificationNote || "",
			position: member.position || "",
			createdAt: formattedJoinedDate,
		});
	};

	const handleEditSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editingMember) return;

		try {
			const wasPending = editingMember.membershipStatus !== "approved" || editingMember.membershipType === "General";
			const isNowApproved = editFormData.membershipStatus === "approved" || isLoginEligibleType(editFormData.membershipType);
			const isActivating = wasPending && isNowApproved && editFormData.membershipStatus !== "blocked" && editFormData.membershipType !== "Children";

			const response = await fetch(`/api/membership/${editingMember._id}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(editFormData),
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.error || "Failed to update membership");
			}

			const data = await response.json();

			if (isActivating) {
				if (data.emailSent) {
					toast({
						title: "Success",
						description: "Membership updated, approved, and welcome email sent successfully",
					});
				} else {
					toast({
						title: "Updated (Email Failed)",
						description: data.emailError ? `Membership updated and approved, but welcome email failed: ${data.emailError}` : "Membership updated and approved, but welcome email could not be sent. Check email provider quota.",
						variant: "destructive",
					});
				}
			} else {
				toast({
					title: "Success",
					description: "Membership updated successfully",
				});
			}
			setEditingMember(null);
			setEditFormData({});
			mutate();
		} catch (error) {
			console.error("Error updating membership:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to update membership. Please try again.",
				variant: "destructive",
			});
		}
	};

	const handleEditChange = (field: string, value: string | boolean) => {
		setEditFormData((prev) => {
			const updated = { ...prev, [field]: value };
			// If admin selects a login-eligible adult type (Active, Executive, Advisor) and status is pending, automatically set status to approved
			if (field === "membershipType" && isLoginEligibleType(value as string)) {
				if (prev.membershipStatus === "pending") {
					updated.membershipStatus = "approved";
				}
			}
			// If admin selects Children, ensure status is approved (unless blocked)
			if (field === "membershipType" && value === "Children" && prev.membershipStatus === "pending") {
				updated.membershipStatus = "approved";
			}
			// If admin approves status and type was General, automatically set type to Active
			if (field === "membershipStatus" && value === "approved") {
				if (prev.membershipType === "General") {
					updated.membershipType = "Active";
				}
			}
			return updated;
		});
	};

	const handleAddChange = (field: string, value: string | boolean) => {
		setAddFormData((prev) => {
			const updated = { ...prev, [field]: value };
			if (field === "personalNumber" && typeof value === "string") {
				const age = calculateAgeFromPersonalNumber(value.replace(/\D/g, ""));
				if (isChildAge(age)) {
					updated.membershipType = "Children";
					updated.membershipStatus = "approved";
				} else if (isAdultAge(age) && prev.membershipType === "Children") {
					updated.membershipType = "General";
					updated.membershipStatus = "pending";
				}
			}
			if (field === "membershipType" && value === "Children") {
				updated.membershipStatus = "approved";
			}
			return updated;
		});
	};

	const handleAddSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		try {
			// Create member via membership API (all types including Executive/Advisor with positions)
			const response = await fetch("/api/membership", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(addFormData),
			});

			if (!response.ok) {
				const errorData = await response.json();
				throw new Error(errorData.error || "Failed to add member");
			}

			toast({
				title: "Success",
				description: "Member added successfully",
			});

			setAddingMember(false);
			setAddFormData({
				membershipType: "General",
				membershipStatus: "pending",
				createdAt: new Date().toISOString().slice(0, 10),
			});
			mutate();
		} catch (error) {
			console.error("Error adding member:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to add member. Please try again.",
				variant: "destructive",
			});
		}
	};

	const handlePasswordReset = async () => {
		const firstSelectedId = selectedMemberIds[0];
		if (!firstSelectedId) return;

		// Find the member from loaded data
		const selectedMember = (memberships || []).find((member: Membership) => member._id === firstSelectedId) as Membership | undefined;
		if (!selectedMember) return;

		const memberName = `${selectedMember.firstName} ${selectedMember.middleName ? selectedMember.middleName + " " : ""}${selectedMember.lastName}`;
		const memberEmail = selectedMember.email;

		// Validate that we have a valid email
		if (!memberEmail) {
			toast({
				title: "Error",
				description: "Selected member does not have a valid email address.",
				variant: "destructive",
			});
			return;
		}

		// Send password reset email directly without prompting for password
		try {
			const response = await fetch("/api/password/request-reset", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					targetEmail: memberEmail,
					isAdmin: true,
					memberIdentifier: selectedMember.membershipId || selectedMember.personalNumber,
				}),
			});

			if (response.ok) {
				toast({
					title: "Password Reset Email Sent",
					description: `Password reset email sent to ${memberName}.`,
				});
			} else {
				const errorData = await response.json();
				console.error("API Error Response:", errorData);
				throw new Error(errorData.error || "Failed to send password reset email");
			}
		} catch (error) {
			console.error("Password reset error:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to send password reset email. Please try again.",
				variant: "destructive",
			});
		}
	};

	const handleIndividualPasswordReset = async (member: Membership) => {
		const memberName = `${member.firstName} ${member.middleName ? member.middleName + " " : ""}${member.lastName}`;
		const memberEmail = member.email;

		// Validate that we have a valid email
		if (!memberEmail) {
			toast({
				title: "Error",
				description: "Member does not have a valid email address.",
				variant: "destructive",
			});
			return;
		}

		// Only allow password reset for approved members
		if (member.membershipStatus !== "approved") {
			toast({
				title: "Cannot Reset Password",
				description: "Password reset is only available for approved members.",
				variant: "destructive",
			});
			return;
		}

		// Set loading state for this member
		setPasswordResetLoading((prev) => [...prev, member._id]);

		// Send password reset email
		try {
			const response = await fetch("/api/password/request-reset", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					targetEmail: memberEmail,
					isAdmin: true,
					memberIdentifier: member.membershipId || member.personalNumber,
				}),
			});

			if (response.ok) {
				toast({
					title: "Password Reset Email Sent",
					description: `Password reset email sent to ${memberName}.`,
				});
			} else {
				const errorData = await response.json();
				console.error("API Error Response:", errorData);
				throw new Error(errorData.error || "Failed to send password reset email");
			}
		} catch (error) {
			console.error("Password reset error:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to send password reset email. Please try again.",
				variant: "destructive",
			});
		} finally {
			// Remove loading state for this member
			setPasswordResetLoading((prev) => prev.filter((id) => id !== member._id));
		}
	};

	const availableJoinedYears = getAvailableReportingYears(
		(memberships || [])
			.map((m: Membership) => (m.createdAt ? new Date(m.createdAt).getUTCFullYear() : null))
			.filter((yr: number | null): yr is number => typeof yr === "number" && !isNaN(yr)),
	);

	const filteredMemberships =
		memberships?.filter((member: Membership) => {
			const normalizedSearch = search.trim().toLowerCase();
			const compactSearch = normalizedSearch.replace(/\s+/g, "");
			const matchesSearch =
				!normalizedSearch ||
				`${member.firstName} ${member.middleName ? member.middleName + " " : ""}${member.lastName}`.toLowerCase().includes(normalizedSearch) ||
				member.email?.toLowerCase().includes(normalizedSearch) ||
				member.phone?.toLowerCase().includes(normalizedSearch) ||
				member.membershipId?.toLowerCase().includes(normalizedSearch) ||
				member.personalNumber?.toLowerCase().includes(normalizedSearch) ||
				(/^\d+$/.test(compactSearch) && (member.personalNumber?.includes(compactSearch) ?? false));
			const matchesStatus = statusFilter ? member.membershipStatus === statusFilter : true;
			const matchesType = typeFilter ? member.membershipType === typeFilter : true;
			const memberChildCategory = getChildCategoryFromPersonalNumber(member.personalNumber);
			const matchesChildCategory = childCategoryFilter ? memberChildCategory === childCategoryFilter : true;
			const currentBrregStatus = member.osloVerificationStatus || "pending";
			const matchesOsloStatus = !osloStatusFilter
				? true
				: osloStatusFilter === "needs_action"
					? currentBrregStatus === "follow_up_needed" || currentBrregStatus === "rejected"
					: currentBrregStatus === osloStatusFilter;
			const matchesBrregReason = brregReasonFilter
				? member.osloVerificationReason === brregReasonFilter
				: true;
			const matchesYear = yearFilter
				? Boolean(member.createdAt && new Date(member.createdAt).getUTCFullYear() === Number(yearFilter))
				: true;
			return matchesSearch && matchesStatus && matchesType && matchesChildCategory && matchesOsloStatus && matchesBrregReason && matchesYear;
		}) || [];

	// Pagination
	const totalPages = Math.ceil(filteredMemberships.length / MEMBERS_PER_PAGE) || 1;
	const paginatedMemberships = filteredMemberships.slice((currentPage - 1) * MEMBERS_PER_PAGE, currentPage * MEMBERS_PER_PAGE);

	const currentBoardMembers = (memberships || []).filter((member: Membership) => member.membershipType === "Executive" || member.membershipType === "Advisor");
	const currentBoardMissingTermStart = currentBoardMembers.filter((member: Membership) => !member.boardTermStart);

	const allIdsOnPage = paginatedMemberships.map((m: Membership) => m._id);
	const allSelectedOnPage = allIdsOnPage.every((id: string) => selectedMemberIds.includes(id));

	const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
		if (e.target.checked) {
			setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...allIdsOnPage])));
		} else {
			setSelectedMemberIds((prev) => prev.filter((id) => !allIdsOnPage.includes(id)));
		}
	};

	const handleSelectMember = (id: string) => {
		setSelectedMemberIds((prev) => (prev.includes(id) ? prev.filter((mid) => mid !== id) : [...prev, id]));
	};

	const handleBulkDelete = async () => {
		if (!selectedMemberIds.length) return;
		if (!window.confirm("Delete selected memberships?")) return;
		for (const id of selectedMemberIds) {
			await fetch(`/api/membership/${id}`, { method: "DELETE" });
		}
		setSelectedMemberIds([]);
		toast({
			title: "Success",
			description: "Selected memberships deleted successfully",
		});
		mutate();
	};

	const handleBulkStatusChange = async () => {
		if (!selectedMemberIds.length || !bulkStatus) return;

		// Check age for members being approved
		if (bulkStatus === "approved") {
			for (const id of selectedMemberIds) {
				const member = (memberships || []).find((m: Membership) => m._id === id) as Membership | undefined;
				if (member) {
					const age = calculateAgeFromPersonalNumber(member.personalNumber || "");
					if (isChildAge(age) && member.membershipType !== "Children") {
						toast({
							title: "Cannot Approve as Active",
							description: `${member.firstName} ${member.lastName} is under ${ADULT_MINIMUM_AGE} years old. Change their type to Children membership instead.`,
							variant: "destructive",
						});
						return; // Stop execution
					}
				}
			}
		}

		let emailSentCount = 0;
		for (const id of selectedMemberIds) {
			try {
				const response = await fetch(`/api/membership/${id}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ membershipStatus: bulkStatus }),
				});

				if (!response.ok) {
					throw new Error("Failed to update status");
				}
				const data = await response.json().catch(() => null);
				if (data?.emailSent) {
					emailSentCount++;
				}
			} catch (error) {
				console.error("Error updating member:", id, error);
			}
		}

		setSelectedMemberIds([]);
		setBulkStatus("");

		toast({
			title: "Success",
			description:
				bulkStatus === "approved"
					? emailSentCount > 0
						? `Selected memberships approved and ${emailSentCount} welcome email(s) sent successfully`
						: "Selected memberships updated to approved successfully"
					: `Selected memberships ${bulkStatus} successfully`,
		});

		mutate();
	};

	const handleBulkTypeChange = async () => {
		if (!selectedMemberIds.length || !bulkType) return;

		for (const id of selectedMemberIds) {
			const member = (memberships || []).find((m: Membership) => m._id === id) as Membership | undefined;
			if (!member) continue;
			const age = calculateAgeFromPersonalNumber(member.personalNumber || "");

			if (member.membershipType === "Children") {
				toast({
					title: "Cannot Change Children Membership Type",
					description: `${member.firstName} ${member.lastName} is a Children member. Membership type cannot be changed for Children members.`,
					variant: "destructive",
				});
				return;
			}

			if (isChildAge(age) && bulkType !== "Children") {
				toast({
					title: "Cannot Assign Adult Membership",
					description: `${member.firstName} ${member.lastName} is under ${ADULT_MINIMUM_AGE} years old and must remain a Children member.`,
					variant: "destructive",
				});
				return;
			}

			if (bulkType === "Children" && isAdultAge(age)) {
				toast({
					title: "Cannot Assign Children Membership",
					description: `${member.firstName} ${member.lastName} is ${ADULT_MINIMUM_AGE} or older and cannot be assigned Children membership.`,
					variant: "destructive",
				});
				return;
			}

			// Check if trying to change non-active members to Executive
			if (bulkType === "Executive" && member.membershipType !== "Active") {
				toast({
					title: "Cannot Change to Executive",
					description: "Only Active members can be changed to Executive. Please change their membership type to Active first.",
					variant: "destructive",
				});
				return;
			}
		}

		for (const id of selectedMemberIds) {
			try {
				const response = await fetch(`/api/membership/${id}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ membershipType: bulkType }),
				});

				if (!response.ok) {
					throw new Error("Failed to update membership type");
				}
			} catch (error) {
				console.error("Error updating member type:", id, error);
			}
		}

		setSelectedMemberIds([]);
		setBulkType("");

		toast({
			title: "Success",
			description: `Selected memberships updated to ${bulkType} successfully`,
		});

		mutate();
	};

	const handleBulkBrregStatusChange = async () => {
		if (!selectedMemberIds.length || !bulkBrregStatus) return;

		for (const id of selectedMemberIds) {
			try {
				const payload: Record<string, unknown> = {
					osloVerificationStatus: bulkBrregStatus,
				};
				if (bulkBrregNote.trim()) {
					payload.osloVerificationNote = bulkBrregNote.trim();
				}
				if (bulkBrregStatus === "verified") {
					payload.osloVerificationReason = "";
				}
				await fetch(`/api/membership/${id}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(payload),
				});
			} catch (error) {
				console.error("Error updating BRREG status:", id, error);
			}
		}

		setSelectedMemberIds([]);
		setBulkBrregStatus("");
		setBulkBrregNote("");
		toast({
			title: "Success",
			description: "Selected members' BRREG verification status updated",
		});
		mutate();
	};

	const handleArchiveCurrentBoard = async () => {
		if (currentBoardMissingTermStart.length > 0 && !archiveTermStartFallback) return;

		setArchivingBoard(true);
		try {
			const response = await fetch("/api/management-history/archive-current-term", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					termEnd: archiveTermEnd,
					termStart: archiveTermStartFallback || undefined,
				}),
			});

			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.error || "Failed to archive current board");
			}

			toast({
				title: "Board Archived",
				description: `${result.archivedCount} member${result.archivedCount === 1 ? "" : "s"} moved to past board members.`,
			});

			setArchiveTermStartFallback("");
			mutate();
		} catch (error) {
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to archive current board",
				variant: "destructive",
			});
		} finally {
			setArchivingBoard(false);
		}
	};

	const handleResignMember = async () => {
		if (!resigningMember) return;
		if (!resigningMember.boardTermStart && !resignTermStartFallback) return;

		setResigningLoading(true);
		try {
			const response = await fetch(`/api/membership/${resigningMember._id}/resign`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					resignedOn: resignDate,
					termStart: resignTermStartFallback || undefined,
				}),
			});

			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.error || "Failed to record resignation");
			}

			toast({
				title: "Member Resigned",
				description: `${resigningMember.firstName} ${resigningMember.lastName} moved to past board members.`,
			});

			setResigningMember(null);
			setResignTermStartFallback("");
			mutate();
		} catch (error) {
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to record resignation",
				variant: "destructive",
			});
		} finally {
			setResigningLoading(false);
		}
	};

	const buildExportParams = () => {
		const params = new URLSearchParams();
		if (search) params.append("search", search);
		if (statusFilter) params.append("status", statusFilter);
		if (typeFilter) params.append("type", typeFilter);
		if (brregReasonFilter) params.append("brregReason", brregReasonFilter);
		if (yearFilter) params.append("year", yearFilter);

		if (csvExportMode === "followup") {
			params.append("osloStatus", "follow_up_needed");
		} else if (csvExportMode === "needs_action") {
			params.append("osloStatus", "needs_action");
		} else if (csvExportMode === "brreg_submission") {
			if (osloStatusFilter) params.append("osloStatus", osloStatusFilter);
			params.append("excludeBlocked", "1");
			params.append("preset", "brreg_submission");
		} else if (osloStatusFilter) {
			params.append("osloStatus", osloStatusFilter);
		}
		return params;
	};

	const downloadCSV = async (verificationToken: string) => {
		try {
			const params = buildExportParams();
			const response = await fetch(`/api/membership/download-csv?${params}`, {
				headers: {
					[EXPORT_VERIFICATION_HEADER]: verificationToken,
				},
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.error || "Failed to download CSV file");
			}

			const contentDisposition = response.headers.get("content-disposition");
			let filename = "members.csv";
			if (contentDisposition) {
				const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/);
				if (filenameMatch) filename = filenameMatch[1];
			}

			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = filename;
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);
			window.URL.revokeObjectURL(url);

			toast({
				title: "Success",
				description: `CSV file "${filename}" downloaded`,
			});
		} catch (error) {
			console.error("Download CSV error:", error);
			toast({
				title: "Error",
				description: error instanceof Error ? error.message : "Failed to download CSV file",
				variant: "destructive",
			});
			throw error;
		}
	};

	const handlePageChange = (page: number) => {
		if (page >= 1 && page <= totalPages) setCurrentPage(page);
	};

	const getPaginationPages = () => {
		const pages: (number | string)[] = [];
		const maxVisiblePages = 5;

		if (totalPages <= maxVisiblePages) {
			// Show all pages if total is less than or equal to max visible
			for (let i = 1; i <= totalPages; i++) {
				pages.push(i);
			}
		} else {
			// Always show first page
			pages.push(1);

			// Show pages around current page
			let startPage = Math.max(2, currentPage - 1);
			let endPage = Math.min(totalPages - 1, currentPage + 1);

			// Adjust if we're near the start
			if (currentPage <= 3) {
				startPage = 2;
				endPage = Math.min(4, totalPages - 1);
			}

			// Adjust if we're near the end
			if (currentPage >= totalPages - 2) {
				startPage = Math.max(totalPages - 3, 2);
				endPage = totalPages - 1;
			}

			// Add ellipsis if there's a gap after first page
			if (startPage > 2) {
				pages.push("...");
			}

			// Add middle pages
			for (let i = startPage; i <= endPage; i++) {
				pages.push(i);
			}

			// Add ellipsis if there's a gap before last page
			if (endPage < totalPages - 1) {
				pages.push("...");
			}

			// Always show last page
			pages.push(totalPages);
		}

		return pages;
	};

	const getStatusBadge = (status: string) => {
		switch (status) {
			case "approved":
				return (
					<Badge className="bg-success text-white">
						<CheckCircle className="w-3 h-3 mr-1" />
						Approved
					</Badge>
				);
			case "blocked":
				return (
					<Badge className="bg-red-500 text-white">
						<XCircle className="w-3 h-3 mr-1" />
						Blocked
					</Badge>
				);
			case "pending":
				return (
					<Badge className="bg-brand_primary text-white">
						<Clock className="w-3 h-3 mr-1" />
						Pending
					</Badge>
				);
			default:
				return <Badge>{status}</Badge>;
		}
	};

	const formatDate = (date: string) => {
		if (!date) return "Not available";
		const dateObj = new Date(date);
		if (isNaN(dateObj.getTime())) return "Invalid date";
		return dateObj.toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
		});
	};

	const formatDateTime = (date: string) => {
		if (!date) return "Not available";
		const dateObj = new Date(date);
		if (isNaN(dateObj.getTime())) return "Invalid date";
		return dateObj.toLocaleString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	};

	const hasActiveFilters = Boolean(search || statusFilter || typeFilter || childCategoryFilter || osloStatusFilter || brregReasonFilter || yearFilter);
	const clearAllFilters = () => {
		setSearch("");
		setStatusFilter("");
		setTypeFilter("");
		setChildCategoryFilter("");
		setOsloStatusFilter("");
		setBrregReasonFilter("");
		setYearFilter("");
		setCurrentPage(1);
	};
	const filterSelectClass =
		"w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";

	return (
		<DashboardPageLayout title="Members" description="Manage temple membership applications and accounts" icon="Users">
			{/* Tab Navigation */}
			<div className="mb-6">
				<div className="border-b border-gray-200">
					<nav className="-mb-px flex space-x-8">
						<button onClick={() => setActiveTab("members")} className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === "members" ? "border-brand_primary text-brand_secondary" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}>
							<div className="flex items-center gap-2">
								<Users className="w-4 h-4" />
								All Members
							</div>
						</button>
						<button onClick={() => setActiveTab("brreg")} className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === "brreg" ? "border-brand_primary text-brand_secondary" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}>
							<div className="flex items-center gap-2">
								<ShieldCheck className="w-4 h-4" />
								BRREG Verification
							</div>
						</button>
						<button onClick={() => setActiveTab("executive")} className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === "executive" ? "border-brand_primary text-brand_secondary" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}>
							<div className="flex items-center gap-2">
								<Crown className="w-4 h-4" />
								Executive Hierarchy
							</div>
						</button>
					</nav>
				</div>
			</div>

			{/* Tab Content */}
			{activeTab === "executive" ? (
				<ExecutiveMemberReorder />
			) : activeTab === "brreg" ? (
				<BrregDashboardPanel
					onJumpToFilteredMembers={({ year, osloStatus, brregReason }) => {
						if (year !== undefined) setYearFilter(year);
						if (osloStatus !== undefined) setOsloStatusFilter(osloStatus);
						if (brregReason !== undefined) setBrregReasonFilter(brregReason);
						setCurrentPage(1);
						setActiveTab("members");
					}}
					onMembersUpdated={() => mutate()}
				/>
			) : (
				<>
					<div className="mb-4">
						<div className="flex flex-wrap items-center justify-end gap-3">
								<Button onClick={() => setAddingMember(true)} size="sm" className="flex items-center gap-2">
									<Plus className="w-4 h-4" />
									Add Member
								</Button>
								<Button
									size="sm"
									variant="outline"
									onClick={() => setExportModalOpen(true)}
									className="flex items-center gap-2"
								>
									<Download className="w-4 h-4" />
									Export CSV
								</Button>
								<MembershipExportVerificationModal
									open={exportModalOpen}
									onOpenChange={setExportModalOpen}
									exportType="download_members_csv"
									title="Export Members CSV"
									description="This export contains personal member data. State your reason and verify your mobile number via SMS OTP to download."
									confirmButtonLabel="Verify & Download CSV"
									onVerified={downloadCSV}
								>
									<div className="space-y-2 rounded-lg border border-stone-200 bg-white p-3.5">
										<label className="block text-sm font-medium text-stone-900">Dataset</label>
										<select
											value={csvExportMode}
											onChange={(e) => setCsvExportMode(e.target.value as "filtered" | "followup" | "needs_action" | "brreg_submission")}
											className="w-full h-11 px-3 text-base border border-stone-300 rounded-md bg-white text-stone-900"
										>
											<option value="filtered">Current Filtered View ({filteredMemberships.length})</option>
											<option value="followup">Follow-up Needed Only</option>
											<option value="needs_action">Follow-up + Rejected</option>
											<option value="brreg_submission">BRREG Submission List (Non-blocked)</option>
										</select>
										{(search || statusFilter || typeFilter || osloStatusFilter || brregReasonFilter || yearFilter) && (
											<p className="text-sm text-stone-600">
												Active filters applied:
												{search && ` Search="${search}"`}
												{statusFilter && ` Status=${statusFilter}`}
												{typeFilter && ` Type=${typeFilter}`}
												{osloStatusFilter && ` BRREG=${osloStatusFilter}`}
												{brregReasonFilter && ` Reason=${brregReasonFilter}`}
												{yearFilter && ` Year=${yearFilter}`}
											</p>
										)}
									</div>
								</MembershipExportVerificationModal>
								<Button asChild size="sm" variant="outline">
									<Link href="/dashboard/bulk-upload" className="flex items-center gap-2">
										<Upload className="w-4 h-4" />
										Bulk Upload
									</Link>
								</Button>
								<AlertDialog>
									<AlertDialogTrigger asChild>
										<Button size="sm" variant="outline" disabled={currentBoardMembers.length === 0} className="flex items-center gap-2">
											<Archive className="w-4 h-4" />
											Archive Current Board
										</Button>
									</AlertDialogTrigger>
									<AlertDialogContent>
										<AlertDialogHeader>
											<AlertDialogTitle className="flex items-center gap-2">
												<AlertTriangle className="w-5 h-5 text-orange-600" />
												Archive Current Board / Start New Term
											</AlertDialogTitle>
											<AlertDialogDescription asChild>
												<div className="space-y-3 text-left">
													<p>
														This moves all {currentBoardMembers.length} current Executive/Advisor member{currentBoardMembers.length === 1 ? "" : "s"} to past board members and resets them to Active. Use this right after an election or annual meeting once the new board is decided.
													</p>
													<ul className="max-h-32 overflow-y-auto text-sm text-gray-600 list-disc pl-5">
														{currentBoardMembers.map((member: Membership) => (
															<li key={member._id}>
																{member.firstName} {member.lastName} — {member.position || member.membershipType}
															</li>
														))}
													</ul>
													<div>
														<label className="block text-sm font-medium text-gray-700 mb-1">Term end date</label>
														<input type="date" value={archiveTermEnd} onChange={(e) => setArchiveTermEnd(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
													</div>
													{currentBoardMissingTermStart.length > 0 && (
														<div>
															<label className="block text-sm font-medium text-gray-700 mb-1">
																Term start date{" "}
																<span className="text-gray-400">
																	(required — {currentBoardMissingTermStart.length} member{currentBoardMissingTermStart.length === 1 ? "" : "s"} has no recorded start date)
																</span>
															</label>
															<input type="date" value={archiveTermStartFallback} onChange={(e) => setArchiveTermStartFallback(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" required />
														</div>
													)}
												</div>
											</AlertDialogDescription>
										</AlertDialogHeader>
										<AlertDialogFooter>
											<AlertDialogCancel>Cancel</AlertDialogCancel>
											<AlertDialogAction onClick={handleArchiveCurrentBoard} disabled={archivingBoard || (currentBoardMissingTermStart.length > 0 && !archiveTermStartFallback)}>
												{archivingBoard ? "Archiving..." : "Archive Board"}
											</AlertDialogAction>
										</AlertDialogFooter>
									</AlertDialogContent>
								</AlertDialog>
							</div>
					</div>

					{/* Filters Section */}
					<div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 mb-6 space-y-3">
						<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
							<div className="relative flex-1 min-w-0">
								<Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
								<input
									type="text"
									placeholder="Search members by name, email, phone, or personal number..."
									className="w-full h-10 pl-9 pr-9 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
									value={search}
									onChange={(e) => {
										setSearch(e.target.value);
										setCurrentPage(1);
									}}
								/>
								{search && (
									<button
										type="button"
										onClick={() => {
											setSearch("");
											setCurrentPage(1);
										}}
										aria-label="Clear search"
										className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
									>
										<X className="w-4 h-4" />
									</button>
								)}
							</div>
							{hasActiveFilters && (
								<Button type="button" variant="outline" size="sm" onClick={clearAllFilters} className="h-10 px-3 shrink-0 text-gray-600">
									<X className="w-4 h-4 mr-1.5" />
									Clear filters
								</Button>
							)}
						</div>

						<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
							<select
								aria-label="Filter by membership status"
								className={filterSelectClass}
								value={statusFilter}
								onChange={(e) => {
									setStatusFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All Status</option>
								<option value="pending">Pending</option>
								<option value="approved">Approved</option>
								<option value="blocked">Blocked</option>
							</select>
							<select
								aria-label="Filter by membership type"
								className={filterSelectClass}
								value={typeFilter}
								onChange={(e) => {
									setTypeFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All Types</option>
								{MEMBERSHIP_TYPES.map((type) => (
									<option key={type} value={type}>
										{MEMBERSHIP_TYPE_CONFIG[type].label}
									</option>
								))}
							</select>
							<select
								aria-label="Filter by child age category"
								className={filterSelectClass}
								value={childCategoryFilter}
								onChange={(e) => {
									setChildCategoryFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All Age Categories</option>
								{CHILD_AGE_CATEGORIES.map((cat) => (
									<option key={cat} value={cat}>
										{CHILD_AGE_CATEGORY_CONFIG[cat].label}
									</option>
								))}
							</select>
							<select
								aria-label="Filter by BRREG status"
								className={filterSelectClass}
								value={osloStatusFilter}
								onChange={(e) => {
									setOsloStatusFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All BRREG Status</option>
								{OSLO_VERIFICATION_STATUSES.map((st) => (
									<option key={st} value={st}>
										{OSLO_VERIFICATION_CONFIG[st].label}
									</option>
								))}
								<option value="needs_action">Follow-up Needed + Rejected</option>
							</select>
							<select
								aria-label="Filter by BRREG reason"
								className={filterSelectClass}
								value={brregReasonFilter}
								onChange={(e) => {
									setBrregReasonFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All BRREG Reasons</option>
								{BRREG_REASON_CODES.map((code) => (
									<option key={code} value={code}>
										{BRREG_REASON_CONFIG[code].shortLabel}
									</option>
								))}
							</select>
							<select
								aria-label="Filter by joined year"
								className={filterSelectClass}
								value={yearFilter}
								onChange={(e) => {
									setYearFilter(e.target.value);
									setCurrentPage(1);
								}}
							>
								<option value="">All Joined Years</option>
								{availableJoinedYears.map((yr) => (
									<option key={yr} value={String(yr)}>
										Joined {yr}
									</option>
								))}
							</select>
						</div>
					</div>

					{/* Bulk Actions Section */}
					{selectedMemberIds.length > 0 && (() => {
						const selectedMembers = (memberships || []).filter((m: Membership) => selectedMemberIds.includes(m._id)) as Membership[];
						const hasChildrenMemberSelected = selectedMembers.some((member) => member.membershipType === "Children");
						const hasActiveMemberSelected = selectedMembers.some(
							(member) => member.membershipStatus === "approved" && isLoginEligibleType(member.membershipType),
						);

						return (
							<div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
								<div className="flex flex-col sm:flex-row items-center justify-between gap-4">
									<div className="flex flex-wrap items-center gap-3">
										<span className="text-sm font-medium text-blue-900">
											{selectedMemberIds.length} member{selectedMemberIds.length > 1 ? "s" : ""} selected
										</span>
										{hasChildrenMemberSelected && (
											<span className="text-xs font-medium text-pink-700 bg-pink-50 border border-pink-200 px-2 py-0.5 rounded">
												Membership type cannot be changed for Children members
											</span>
										)}
									</div>
									<div className="flex flex-wrap gap-2">
										<Button variant="destructive" size="sm" onClick={handleBulkDelete}>
											<Trash2 className="w-4 h-4 mr-1" />
											Delete
										</Button>
										<select className="px-3 py-1 text-sm border border-gray-300 rounded" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
											<option value="">Change Status</option>
											<option value="approved">Approve</option>
											<option value="blocked">Block</option>
											<option value="pending">Pending</option>
										</select>
										<Button size="sm" onClick={handleBulkStatusChange} disabled={!bulkStatus}>
											Apply
										</Button>
										<select
											className={`px-3 py-1 text-sm border border-gray-300 rounded ${hasChildrenMemberSelected ? "bg-gray-100 text-gray-400 cursor-not-allowed" : ""}`}
											value={hasChildrenMemberSelected ? "" : bulkType}
											onChange={(e) => setBulkType(e.target.value)}
											disabled={hasChildrenMemberSelected}
											title={hasChildrenMemberSelected ? "Membership type cannot be changed for Children members" : undefined}
										>
											<option value="">Change Type</option>
											{MEMBERSHIP_TYPES.map((type) => (
												<option key={type} value={type}>
													{MEMBERSHIP_TYPE_CONFIG[type].label}
												</option>
											))}
										</select>
										<Button size="sm" onClick={handleBulkTypeChange} disabled={!bulkType || hasChildrenMemberSelected}>
											Apply Type
										</Button>
										<Button size="sm" variant="outline" onClick={handlePasswordReset} disabled={!hasActiveMemberSelected}>
											Reset Password
										</Button>
										<select className="px-3 py-1 text-sm border border-gray-300 rounded" value={bulkBrregStatus} onChange={(e) => setBulkBrregStatus(e.target.value)}>
											<option value="">BRREG Status</option>
											{OSLO_VERIFICATION_STATUSES.map((st) => (
												<option key={st} value={st}>
													{OSLO_VERIFICATION_CONFIG[st].label}
												</option>
											))}
										</select>
										<input
											type="text"
											value={bulkBrregNote}
											onChange={(e) => setBulkBrregNote(e.target.value)}
											placeholder="BRREG remark (optional)"
											className="px-2 py-1 text-sm border border-gray-300 rounded w-40"
										/>
										<Button size="sm" variant="outline" onClick={handleBulkBrregStatusChange} disabled={!bulkBrregStatus}>
											Apply BRREG
										</Button>
									</div>
								</div>
							</div>
						);
					})()}

					{/* Members Table */}
					<div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
						{/* Pagination Controls - Top */}
						{totalPages > 1 && (
							<div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
								<div className="text-sm text-gray-600">
									Showing {(currentPage - 1) * MEMBERS_PER_PAGE + 1} to {Math.min(currentPage * MEMBERS_PER_PAGE, filteredMemberships.length)} of {filteredMemberships.length} members
								</div>
								<div className="flex items-center gap-2">
									<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1}>
										<ChevronLeft className="w-4 h-4" />
										Previous
									</Button>
									<div className="flex items-center gap-1">
										{getPaginationPages().map((page, index) =>
											page === "..." ? (
												<span key={`ellipsis-${index}`} className="px-2 text-gray-500">
													...
												</span>
											) : (
												<Button key={page} variant={currentPage === page ? "default" : "outline"} size="sm" onClick={() => handlePageChange(page as number)} className="w-8 h-8 p-0">
													{page}
												</Button>
											),
										)}
									</div>
									<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages}>
										Next
										<ChevronRight className="w-4 h-4" />
									</Button>
								</div>
							</div>
						)}

						<Table>
							<TableHeader>
								<TableRow className="border-b border-gray-100 bg-gray-50/50">
									<TableHead className="w-12 font-medium text-gray-700 py-4">
										<input type="checkbox" checked={allSelectedOnPage} onChange={handleSelectAll} className="w-4 h-4 rounded border-gray-300" />
									</TableHead>
									<TableHead className="font-medium text-gray-700 py-4">Member</TableHead>
									<TableHead className="font-medium text-gray-700 py-4">Contact</TableHead>
									<TableHead className="font-medium text-gray-700 py-4">Type</TableHead>
									<TableHead className="font-medium text-gray-700 py-4">Status</TableHead>
									<TableHead className="font-medium text-gray-700 py-4">BRREG</TableHead>
									<TableHead className="font-medium text-gray-700 py-4 text-right pr-6">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{paginatedMemberships.length > 0 ? (
									paginatedMemberships.map((member: Membership) => (
										<TableRow key={member._id} className={`border-b border-gray-100 hover:bg-gray-50/50 transition-colors ${selectedMemberIds.includes(member._id) ? "bg-blue-50" : ""}`} onClick={() => handleSelectMember(member._id)}>
											<TableCell onClick={(e) => e.stopPropagation()} className="py-4">
												<input type="checkbox" checked={selectedMemberIds.includes(member._id)} onChange={() => handleSelectMember(member._id)} className="w-4 h-4 rounded border-gray-300" />
											</TableCell>
											<TableCell className="py-4">
												<div>
													<div className="font-medium text-gray-900">{`${member.firstName} ${member.middleName ? member.middleName + " " : ""}${member.lastName}`}</div>
												</div>
											</TableCell>
											<TableCell className="py-4">
												<div className="space-y-1">
													<div className="flex items-center gap-1 text-sm text-gray-600">
														<Mail className="w-3 h-3" />
														{member.email}
													</div>
													<div className="flex items-center gap-1 text-sm text-gray-600">
														<Phone className="w-3 h-3" />
														{member.phone}
													</div>
												</div>
											</TableCell>
											<TableCell className="py-4">
												{(() => {
													const catCfg = getChildAgeCategoryConfig(getChildCategoryFromPersonalNumber(member.personalNumber));
													return (
														<div className="flex flex-col items-start gap-1">
															<Badge variant="outline" className={`capitalize ${getMembershipTypeBadgeClass(member.membershipType)}`}>
																{member.membershipType}
															</Badge>
															{catCfg && (
																<Badge variant="outline" className={`text-xs font-medium tabular-nums ${catCfg.badgeClass}`} title={catCfg.label}>
																	{catCfg.shortLabel}
																</Badge>
															)}
														</div>
													);
												})()}
											</TableCell>
											<TableCell className="py-4">{getStatusBadge(member.membershipStatus)}</TableCell>
											<TableCell className="py-4">
												{(() => {
													const brregCfg = getOsloVerificationConfig(member.osloVerificationStatus);
													const reasonCfg = getBrregReasonConfig(member.osloVerificationReason);
													return (
														<div className="space-y-1">
															<div className="flex flex-wrap items-center gap-1">
																<Badge variant="outline" className={brregCfg.badgeClass} title={member.osloVerificationNote || undefined}>
																	{brregCfg.label}
																</Badge>
																{reasonCfg && (
																	<Badge variant="outline" className={`text-[10px] ${reasonCfg.badgeClass}`}>
																		{reasonCfg.shortLabel}
																	</Badge>
																)}
															</div>
															{member.lastBrregCheckedYear && (
																<div className="text-[11px] text-gray-500">
																	Checked: {member.lastBrregCheckedYear}
																	{member.lastBrregVerifiedYear ? ` • Verified: ${member.lastBrregVerifiedYear}` : ""}
																</div>
															)}
															{member.osloVerificationNote && (member.osloVerificationStatus === "rejected" || member.osloVerificationStatus === "follow_up_needed") && (
																<div className="text-xs text-red-700 max-w-[180px] truncate" title={member.osloVerificationNote}>
																	{member.osloVerificationNote}
																</div>
															)}
														</div>
													);
												})()}
											</TableCell>

											<TableCell onClick={(e) => e.stopPropagation()} className="py-4 pr-6">
												<div className="flex items-center justify-end gap-2">
													<Button variant="ghost" size="sm" onClick={() => setViewingMember(member)} className="h-8 px-3 text-gray-600 hover:text-gray-900">
														<Eye className="w-4 h-4" />
													</Button>
													<Button variant="ghost" size="sm" onClick={() => handleEdit(member)} className="h-8 px-3 text-gray-600 hover:text-gray-900">
														<Edit className="w-4 h-4" />
													</Button>
													{["Executive", "Advisor"].includes(member.membershipType) && (
														<AlertDialog open={resigningMember?._id === member._id} onOpenChange={(open) => !open && setResigningMember(null)}>
															<AlertDialogTrigger asChild>
																<Button
																	variant="ghost"
																	size="sm"
																	onClick={() => {
																		setResigningMember(member);
																		setResignDate(new Date().toISOString().slice(0, 10));
																		setResignTermStartFallback("");
																	}}
																	className="h-8 px-3 text-orange-600 hover:text-orange-700"
																	title="Mark as resigned"
																>
																	<UserMinus className="w-4 h-4" />
																</Button>
															</AlertDialogTrigger>
															<AlertDialogContent onClick={(e) => e.stopPropagation()}>
																<AlertDialogHeader>
																	<AlertDialogTitle className="flex items-center gap-2">
																		<AlertTriangle className="w-5 h-5 text-orange-600" />
																		Mark as Resigned
																	</AlertDialogTitle>
																	<AlertDialogDescription asChild>
																		<div className="space-y-3 text-left">
																			<p>
																				{member.firstName} {member.lastName} will be moved to past board members (with just their own term) and reset to Active, without affecting the rest of the current board.
																			</p>
																			<div>
																				<label className="block text-sm font-medium text-gray-700 mb-1">Resignation date</label>
																				<input type="date" value={resignDate} onChange={(e) => setResignDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
																			</div>
																			{!member.boardTermStart && (
																				<div>
																					<label className="block text-sm font-medium text-gray-700 mb-1">
																						Term start date <span className="text-gray-400">(required — no recorded start date)</span>
																					</label>
																					<input type="date" value={resignTermStartFallback} onChange={(e) => setResignTermStartFallback(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" required />
																				</div>
																			)}
																		</div>
																	</AlertDialogDescription>
																</AlertDialogHeader>
																<AlertDialogFooter>
																	<AlertDialogCancel>Cancel</AlertDialogCancel>
																	<AlertDialogAction onClick={handleResignMember} disabled={resigningLoading || (!member.boardTermStart && !resignTermStartFallback)}>
																		{resigningLoading ? "Saving..." : "Confirm Resignation"}
																	</AlertDialogAction>
																</AlertDialogFooter>
															</AlertDialogContent>
														</AlertDialog>
													)}
													{member.membershipStatus === "approved" && isLoginEligibleType(member.membershipType) && (
														<Button variant="ghost" size="sm" onClick={() => handleIndividualPasswordReset(member)} className="h-8 px-3 text-blue-600 hover:text-blue-700" title="Reset password" disabled={passwordResetLoading.includes(member._id)}>
															{passwordResetLoading.includes(member._id) ? <div className="w-4 h-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent"></div> : <Key className="w-4 h-4" />}
														</Button>
													)}{" "}
													{member.membershipStatus === "pending" && (
														<>
															{(() => {
																const age = calculateAgeFromPersonalNumber(member.personalNumber || "");
																const canApprove = isAdultAge(age);
																return (
																	<Button variant="ghost" size="sm" onClick={() => handleStatusUpdate(member._id, "approved")} disabled={!canApprove} className="h-8 px-3 text-green-600 hover:text-green-700" title={!canApprove ? `Member must be at least ${ADULT_MINIMUM_AGE} years old` : "Approve membership"}>
																		<CheckCircle className="w-4 h-4" />
																	</Button>
																);
															})()}
															<Button variant="ghost" size="sm" onClick={() => handleStatusUpdate(member._id, "blocked")} className="h-8 px-3 text-red-600 hover:text-brand_secondary" title="Block membership">
																<XCircle className="w-4 h-4" />
															</Button>
														</>
													)}
												</div>
											</TableCell>
										</TableRow>
									))
								) : (
									<TableRow>
										<TableCell colSpan={7} className="text-center py-12">
											<div className="text-center">
												<div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
													<User className="w-8 h-8 text-gray-400" />
												</div>
												<h3 className="text-lg font-medium text-gray-900 mb-1">No members found</h3>
												<p className="text-sm text-gray-500">Try adjusting your search or filters</p>
											</div>
										</TableCell>
									</TableRow>
								)}
							</TableBody>
						</Table>

						{/* Pagination Controls - Bottom */}
						{totalPages > 1 && (
							<div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
								<div className="text-sm text-gray-600">
									Page {currentPage} of {totalPages}
								</div>
								<div className="flex items-center gap-2">
									<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1}>
										<ChevronLeft className="w-4 h-4" />
										Previous
									</Button>
									<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages}>
										Next
										<ChevronRight className="w-4 h-4" />
									</Button>
								</div>
							</div>
						)}
					</div>

					{/* View Member Modal */}
					{viewingMember && (
						<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
							<div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
								<div className="border-b border-gray-200 p-6">
									<div className="flex items-center justify-between">
										<h2 className="text-xl font-semibold text-gray-900">Member Details</h2>
										<Button variant="ghost" size="sm" onClick={() => setViewingMember(null)}>
											<X className="w-5 h-5" />
										</Button>
									</div>
								</div>
								<div className="p-6">
									<div className="space-y-6">
										{/* Personal Information */}
										<div>
											<h3 className="text-sm font-medium text-gray-900 mb-3">Personal Information</h3>
											<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
												<div>
													<p className="text-sm text-gray-500">Name</p>
													<p className="font-medium">{`${viewingMember.firstName} ${viewingMember.middleName ? viewingMember.middleName + " " : ""}${viewingMember.lastName}`}</p>
												</div>

												<div>
													<p className="text-sm text-gray-500">Email</p>
													<p className="font-medium">{viewingMember.email}</p>
												</div>
												<div>
													<p className="text-sm text-gray-500">Phone</p>
													<p className="font-medium">{viewingMember.phone}</p>
												</div>
												<div>
													<p className="text-sm text-gray-500">Personal Number</p>
													<p className="font-medium">{maskPersonalNumber(viewingMember.personalNumber || "")}</p>
												</div>
											</div>
										</div>

										{/* Address Information */}
										<div>
											<h3 className="text-sm font-medium text-gray-900 mb-3">Address</h3>
											<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
												<div className="md:col-span-2">
													<p className="text-sm text-gray-500">Street Address</p>
													<p className="font-medium">{viewingMember.address || "Not provided"}</p>
												</div>
												<div>
													<p className="text-sm text-gray-500">Postal Code</p>
													<p className="font-medium">{viewingMember.postalCode || "Not provided"}</p>
												</div>
												<div>
													<p className="text-sm text-gray-500">City</p>
													<p className="font-medium">{viewingMember.city || "Not provided"}</p>
												</div>
											</div>
										</div>

										{/* Membership Information */}
										<div>
											<h3 className="text-sm font-medium text-gray-900 mb-3">Membership</h3>
											<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
												<div>
													<p className="text-sm text-gray-500">Type</p>
													{(() => {
														const catCfg = getChildAgeCategoryConfig(getChildCategoryFromPersonalNumber(viewingMember.personalNumber));
														return (
															<div className="flex flex-wrap items-center gap-2 mt-0.5">
																<Badge variant="outline" className={`capitalize ${getMembershipTypeBadgeClass(viewingMember.membershipType)}`}>
																	{viewingMember.membershipType}
																</Badge>
																{catCfg && (
																	<Badge variant="outline" className={`text-xs font-medium tabular-nums ${catCfg.badgeClass}`}>
																		{catCfg.label}
																	</Badge>
																)}
															</div>
														);
													})()}
												</div>
												<div>
													<p className="text-sm text-gray-500">Status</p>
													{getStatusBadge(viewingMember.membershipStatus)}
												</div>
												<div>
													<p className="text-sm text-gray-500">BRREG Verification</p>
													{(() => {
														const brregCfg = getOsloVerificationConfig(viewingMember.osloVerificationStatus);
														const reasonCfg = getBrregReasonConfig(viewingMember.osloVerificationReason);
														return (
															<div className="flex flex-wrap items-center gap-1.5 mt-0.5">
																<Badge variant="outline" className={brregCfg.badgeClass}>
																	{brregCfg.label}
																</Badge>
																{reasonCfg && (
																	<Badge variant="outline" className={reasonCfg.badgeClass}>
																		{reasonCfg.shortLabel}
																	</Badge>
																)}
															</div>
														);
													})()}
													{(viewingMember.lastBrregCheckedYear || viewingMember.lastBrregVerifiedYear) && (
														<p className="text-xs text-gray-500 mt-1">
															{viewingMember.lastBrregCheckedYear ? `Checked: ${viewingMember.lastBrregCheckedYear}` : ""}
															{viewingMember.lastBrregVerifiedYear ? ` • Verified: ${viewingMember.lastBrregVerifiedYear}` : ""}
														</p>
													)}
												</div>
												{viewingMember.osloVerificationNote && (
													<div className="md:col-span-2 bg-red-50 border border-red-200 rounded-lg p-3">
														<p className="text-xs font-semibold text-red-800 uppercase">BRREG Remarks</p>
														<p className="text-sm text-red-900 mt-1">{viewingMember.osloVerificationNote}</p>
													</div>
												)}
												{viewingMember.brregHistory && viewingMember.brregHistory.length > 0 && (
													<div className="md:col-span-2 bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
														<p className="text-xs font-semibold text-gray-700 uppercase">BRREG Year-Wise History</p>
														<div className="space-y-1.5 max-h-40 overflow-y-auto">
															{[...viewingMember.brregHistory].reverse().map((h, i) => (
																<div key={i} className="text-xs bg-white rounded p-2 border flex flex-col gap-0.5">
																	<div className="flex items-center justify-between gap-2">
																		<span className="font-semibold">
																			Year {h.year} — {getOsloVerificationConfig(h.status).label}
																			{h.reasonCode ? ` (${h.reasonCode})` : ""}
																		</span>
																		<span className="text-gray-400">
																			{h.checkedAt ? formatDate(h.checkedAt) : ""}
																		</span>
																	</div>
																	{h.remark && <div className="text-gray-700">{h.remark}</div>}
																	{h.updatedPersonalNumber && (
																		<div className="text-amber-800">
																			PN updated: {h.previousPersonalNumber} → {h.updatedPersonalNumber}
																		</div>
																	)}
																</div>
															))}
														</div>
													</div>
												)}
												<div>
													<p className="text-sm text-gray-500">Joined Date</p>
													<p className="font-medium">{formatDate(viewingMember.createdAt)}</p>
												</div>
												<div>
													<p className="text-sm text-gray-500">Last Updated</p>
													<p className="font-medium">{viewingMember.updatedAt ? formatDateTime(viewingMember.updatedAt) : "Not available"}</p>
												</div>
											</div>
										</div>

										{/* Actions */}
										<div className="flex gap-3 pt-4 border-t">
											<Button onClick={() => handleEdit(viewingMember)}>
												<Edit className="w-4 h-4 mr-2" />
												Edit Member
											</Button>
											{viewingMember.membershipStatus === "approved" && isLoginEligibleType(viewingMember.membershipType) && (
												<Button onClick={() => handleResendWelcomeEmail(viewingMember._id)} disabled={resendWelcomeLoading} variant="outline" className="text-blue-600 border-blue-600 hover:bg-blue-50">
													<Mail className="w-4 h-4 mr-2" />
													{resendWelcomeLoading ? "Sending..." : "Resend Welcome Email"}
												</Button>
											)}
											{viewingMember.membershipStatus === "pending" &&
												(() => {
													const age = calculateAgeFromPersonalNumber(viewingMember.personalNumber || "");
													const canApprove = isAdultAge(age);
													return (
														<>
															<Button onClick={() => handleStatusUpdate(viewingMember._id, "approved")} disabled={!canApprove} className="bg-green-600 hover:bg-green-700 disabled:opacity-50" title={!canApprove ? `Member must be at least ${ADULT_MINIMUM_AGE} years old` : "Approve membership"}>
																<CheckCircle className="w-4 h-4 mr-2" />
																Approve
															</Button>
															<Button onClick={() => handleStatusUpdate(viewingMember._id, "blocked")} variant="destructive">
																<XCircle className="w-4 h-4 mr-2" />
																Block
															</Button>
														</>
													);
												})()}
										</div>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* Edit Member Modal */}
					{editingMember && (
						<div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200" onClick={() => setEditingMember(null)}>
							<div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
								{/* Header */}
								<div className="relative bg-gradient-to-r from-blue-600 to-purple-600 px-8 py-6">
									<button onClick={() => setEditingMember(null)} className="absolute top-4 right-4 text-white/80 hover:text-white hover:bg-white/20 rounded-full p-2 transition-all duration-200">
										<X className="w-5 h-5" />
									</button>
									<h2 className="text-3xl font-bold text-white mb-2">Edit Member</h2>
									<p className="text-blue-100">Update membership information</p>
								</div>

								{/* Form */}
								<form onSubmit={handleEditSubmit} className="overflow-y-auto max-h-[calc(90vh-180px)] px-8 py-6">
									<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
										{/* Personal Information */}
										<div className="space-y-4">
											<h3 className="text-lg font-semibold text-gray-900 mb-4">Personal Information</h3>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">First Name *</label>
												<input type="text" value={editFormData.firstName || ""} onChange={(e) => handleEditChange("firstName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Middle Name</label>
												<input type="text" value={editFormData.middleName || ""} onChange={(e) => handleEditChange("middleName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Last Name *</label>
												<input type="text" value={editFormData.lastName || ""} onChange={(e) => handleEditChange("lastName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Email *</label>
												<input type="email" value={editFormData.email || ""} onChange={(e) => handleEditChange("email", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Phone *</label>
												<input type="tel" value={editFormData.phone || ""} onChange={(e) => handleEditChange("phone", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Personal Number</label>
												<div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-600">{maskPersonalNumber(editingMember?.personalNumber || "Not provided")}</div>
												<p className="text-xs text-gray-500 mt-1">Personal number cannot be changed</p>
											</div>
										</div>

										{/* Location Information */}
										<div className="space-y-4">
											<h3 className="text-lg font-semibold text-gray-900 mb-4">Location Information</h3>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Address</label>
												<input type="text" value={editFormData.address || ""} onChange={(e) => handleEditChange("address", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">City</label>
												<input type="text" value={editFormData.city || ""} onChange={(e) => handleEditChange("city", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Postal Code</label>
												<input type="text" value={editFormData.postalCode || ""} onChange={(e) => handleEditChange("postalCode", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>
											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Fylke</label>
												<input type="text" value={editFormData.fylke || ""} onChange={(e) => handleEditChange("fylke", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>
											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Kommune</label>
												<input type="text" value={editFormData.kommune || ""} onChange={(e) => handleEditChange("kommune", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>
										</div>

										{/* Membership Settings */}
										<div className="space-y-4">
											<h3 className="text-lg font-semibold text-gray-900 mb-4">Membership Settings</h3>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Membership Type *</label>
												{(() => {
													const age = calculateAgeFromPersonalNumber(editingMember?.personalNumber || "");
													const isUnder15 = isChildAge(age);
													const isAdult = isAdultAge(age);
													const isTypeLocked = isUnder15 || (!isAdult && editingMember?.membershipType === "Children");
													return (
														<>
															<select value={editFormData.membershipType || "General"} onChange={(e) => handleEditChange("membershipType", e.target.value)} className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:border-transparent ${isTypeLocked ? "border-gray-300 bg-gray-100 text-gray-500 cursor-not-allowed" : "border-gray-300 focus:ring-blue-500 focus:border-transparent"}`} disabled={isTypeLocked} required>
																{MEMBERSHIP_TYPES.filter((type) => (isAdult ? type !== "Children" : true)).map((type) => (
																	<option key={type} value={type}>
																		{MEMBERSHIP_TYPE_CONFIG[type].label}
																	</option>
																))}
															</select>
															{isTypeLocked && <p className="text-sm text-orange-600 mt-1">Children members remain Children members until they turn {ADULT_MINIMUM_AGE}</p>}
														</>
													);
												})()}
											</div>

											{/* Position field - only show for Executive/Advisor types */}
											{isBoardMembershipType(editFormData.membershipType) && (
												<div>
													<label className="block text-sm font-medium text-gray-900 mb-2">Position *</label>
													<input type="text" value={editFormData.position || ""} onChange={(e) => handleEditChange("position", e.target.value)} placeholder="e.g., Chairperson, Secretary, Advisor" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required />
												</div>
											)}

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Membership Status *</label>
												<select value={editFormData.membershipStatus || "pending"} onChange={(e) => handleEditChange("membershipStatus", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" required>
													<option value="pending">Pending</option>
													<option value="approved">Approved</option>
													<option value="blocked">Blocked</option>
												</select>
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">BRREG Verification Status</label>
												<select value={editFormData.osloVerificationStatus || "pending"} onChange={(e) => handleEditChange("osloVerificationStatus", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent">
													{OSLO_VERIFICATION_STATUSES.map((st) => (
														<option key={st} value={st}>
															{OSLO_VERIFICATION_CONFIG[st].label}
														</option>
													))}
												</select>
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">BRREG Rejection Reason</label>
												<select value={editFormData.osloVerificationReason || ""} onChange={(e) => handleEditChange("osloVerificationReason", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent">
													<option value="">None / Unspecified</option>
													{BRREG_REASON_CODES.map((code) => (
														<option key={code} value={code}>
															{BRREG_REASON_CONFIG[code].label}
														</option>
													))}
												</select>
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">BRREG Remarks</label>
												<input type="text" value={editFormData.osloVerificationNote || ""} onChange={(e) => handleEditChange("osloVerificationNote", e.target.value)} placeholder="e.g., Rejected from BRREG - follow-up needed" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Joined Date</label>
												<input type="date" value={editFormData.createdAt ? editFormData.createdAt.slice(0, 10) : ""} max={new Date().toISOString().split("T")[0]} onChange={(e) => handleEditChange("createdAt", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
												<p className="text-xs text-gray-500 mt-1">Date when the member joined the organization</p>
											</div>
										</div>
									</div>

									{/* Action Buttons */}
									<div className="border-t bg-gray-50 px-8 py-4 mt-6">
										<div className="flex gap-3">
											<Button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700">
												Save Changes
											</Button>
											<Button type="button" variant="outline" onClick={() => setEditingMember(null)} className="px-6">
												Cancel
											</Button>
										</div>
									</div>
								</form>
							</div>
						</div>
					)}

					{/* Add Member Modal */}
					{addingMember && (
						<div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200" onClick={() => setAddingMember(false)}>
							<div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
								{/* Header */}
								<div className="relative bg-gradient-to-r from-green-600 to-blue-600 px-8 py-6">
									<button onClick={() => setAddingMember(false)} className="absolute top-4 right-4 text-white/80 hover:text-white hover:bg-white/20 rounded-full p-2 transition-all duration-200">
										<X className="w-5 h-5" />
									</button>
									<h2 className="text-3xl font-bold text-white mb-2">Add New Member</h2>
									<p className="text-green-100">Create a new membership account</p>
								</div>

								{/* Form */}
								<form onSubmit={handleAddSubmit} className="overflow-y-auto max-h-[calc(90vh-180px)] px-8 py-6">
									<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
										{/* Personal Information */}
										<div className="space-y-4">
											<h3 className="text-lg font-semibold text-gray-900 mb-4">Personal Information</h3>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">First Name *</label>
												<input type="text" value={addFormData.firstName || ""} onChange={(e) => handleAddChange("firstName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Middle Name</label>
												<input type="text" value={addFormData.middleName || ""} onChange={(e) => handleAddChange("middleName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Last Name *</label>
												<input type="text" value={addFormData.lastName || ""} onChange={(e) => handleAddChange("lastName", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Email *</label>
												<input type="email" value={addFormData.email || ""} onChange={(e) => handleAddChange("email", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Phone *</label>
												<input type="tel" value={addFormData.phone || ""} onChange={(e) => handleAddChange("phone", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Personal Number</label>
												<input type="text" value={addFormData.personalNumber || ""} onChange={(e) => handleAddChange("personalNumber", e.target.value)} placeholder="11-digit personal number" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Gender</label>
												<select value={addFormData.gender || ""} onChange={(e) => handleAddChange("gender", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent">
													<option value="">Select Gender</option>
													<option value="male">Male</option>
													<option value="female">Female</option>
													<option value="other">Other</option>
													<option value="prefer_not_to_say">Prefer not to say</option>
												</select>
											</div>
										</div>

										{/* Location & Membership Information */}
										<div className="space-y-4">
											<h3 className="text-lg font-semibold text-gray-900 mb-4">Location & Membership</h3>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Address</label>
												<input type="text" value={addFormData.address || ""} onChange={(e) => handleAddChange("address", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">City</label>
												<input type="text" value={addFormData.city || ""} onChange={(e) => handleAddChange("city", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Postal Code</label>
												<input type="text" value={addFormData.postalCode || ""} onChange={(e) => handleAddChange("postalCode", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Fylke</label>
												<input type="text" value={addFormData.fylke || ""} onChange={(e) => handleAddChange("fylke", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Kommune</label>
												<input type="text" value={addFormData.kommune || ""} onChange={(e) => handleAddChange("kommune", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Membership Type *</label>
												<select value={addFormData.membershipType || "General"} onChange={(e) => handleAddChange("membershipType", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required>
													{MEMBERSHIP_TYPES.map((type) => (
														<option key={type} value={type}>
															{MEMBERSHIP_TYPE_CONFIG[type].label}
														</option>
													))}
												</select>
											</div>

											{/* Position field - only show for Executive/Advisor types */}
											{isBoardMembershipType(addFormData.membershipType) && (
												<div>
													<label className="block text-sm font-medium text-gray-900 mb-2">Position *</label>
													<input type="text" value={addFormData.position || ""} onChange={(e) => handleAddChange("position", e.target.value)} placeholder="e.g., Chairperson, Secretary, Advisor" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required />
												</div>
											)}

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Membership Status *</label>
												<select value={addFormData.membershipStatus || "pending"} onChange={(e) => handleAddChange("membershipStatus", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" required>
													<option value="pending">Pending</option>
													<option value="approved">Approved</option>
													<option value="blocked">Blocked</option>
												</select>
											</div>

											<div>
												<label className="block text-sm font-medium text-gray-900 mb-2">Joined Date</label>
												<input type="date" value={addFormData.createdAt ? addFormData.createdAt.slice(0, 10) : ""} max={new Date().toISOString().split("T")[0]} onChange={(e) => handleAddChange("createdAt", e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
												<p className="text-xs text-gray-500 mt-1">Defaults to today if left empty</p>
											</div>
										</div>
									</div>

									{/* Action Buttons */}
									<div className="border-t bg-gray-50 px-8 py-4 mt-6">
										<div className="flex gap-3">
											<Button type="submit" className="flex-1 bg-green-600 hover:bg-green-700">
												Add Member
											</Button>
											<Button type="button" variant="outline" onClick={() => setAddingMember(false)} className="px-6">
												Cancel
											</Button>
										</div>
									</div>
								</form>
							</div>
						</div>
					)}
				</>
			)}
		</DashboardPageLayout>
	);
}

{
	/* Pagination */
}
// <div className="flex items-center justify-between mt-4">
// 	<div className="text-sm text-gray-900">
// 		Page {currentPage} of {totalPages}
// 	</div>
// 	<div className="flex gap-2">
// 		<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1}>
// 			Previous
// 		</Button>
// 		<Button variant="outline" size="sm" onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === totalPages}>
// 			Next
// 		</Button>
// 	</div>
// </div>
