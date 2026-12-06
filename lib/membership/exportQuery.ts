import { calculateAgeFromPersonalNumber } from "./age";
import {
	BRREG_REASON_CODES,
	MEMBERSHIP_STATUSES,
	MEMBERSHIP_TYPES,
	OSLO_VERIFICATION_STATUSES,
	getBrregReasonConfig,
	getOsloVerificationConfig,
} from "./constants";

export interface MemberExportFilterParams {
	search: string;
	statusFilter: string;
	typeFilter: string;
	osloStatusFilter: string;
	brregReasonFilter: string;
	yearFilter: string;
	joinedFrom: string;
	joinedTo: string;
	excludeBlocked: boolean;
	exportPreset: string;
}

export function parseMemberExportFilters(searchParams: URLSearchParams): MemberExportFilterParams {
	return {
		search: (searchParams.get("search") || "").trim(),
		statusFilter: (searchParams.get("status") || "").trim(),
		typeFilter: (searchParams.get("type") || "").trim(),
		osloStatusFilter: (searchParams.get("osloStatus") || "").trim(),
		brregReasonFilter: (searchParams.get("brregReason") || "").trim(),
		yearFilter: (searchParams.get("year") || "").trim(),
		joinedFrom: (searchParams.get("joinedFrom") || "").trim(),
		joinedTo: (searchParams.get("joinedTo") || "").trim(),
		excludeBlocked:
			searchParams.get("excludeBlocked") === "1" ||
			searchParams.get("excludeBlocked") === "true",
		exportPreset: (searchParams.get("preset") || "full").trim(),
	};
}

export function buildMemberExportMongoQuery(filters: MemberExportFilterParams): Record<string, unknown> {
	const andClauses: Record<string, unknown>[] = [];

	if (filters.statusFilter) {
		const statuses = filters.statusFilter
			.split(",")
			.map((s) => s.trim())
			.filter((s) => (MEMBERSHIP_STATUSES as readonly string[]).includes(s));
		if (statuses.length === 1) {
			andClauses.push({ membershipStatus: statuses[0] });
		} else if (statuses.length > 1) {
			andClauses.push({ membershipStatus: { $in: statuses } });
		}
	} else if (filters.excludeBlocked) {
		andClauses.push({ membershipStatus: { $ne: "blocked" } });
	}

	if (filters.typeFilter) {
		const types = filters.typeFilter
			.split(",")
			.map((t) => t.trim())
			.filter((t) => (MEMBERSHIP_TYPES as readonly string[]).includes(t));
		if (types.length === 1) {
			andClauses.push({ membershipType: types[0] });
		} else if (types.length > 1) {
			andClauses.push({ membershipType: { $in: types } });
		}
	}

	if (filters.osloStatusFilter) {
		const rawStatuses =
			filters.osloStatusFilter === "needs_action"
				? ["follow_up_needed", "rejected"]
				: filters.osloStatusFilter.split(",").map((s) => s.trim());

		const validStatuses = rawStatuses.filter((s) =>
			(OSLO_VERIFICATION_STATUSES as readonly string[]).includes(s),
		);

		if (validStatuses.length > 0) {
			if (validStatuses.includes("pending")) {
				const nonPending = validStatuses.filter((s) => s !== "pending");
				const pendingOr: Record<string, unknown>[] = [
					{ osloVerificationStatus: "pending" },
					{ osloVerificationStatus: null },
					{ osloVerificationStatus: { $exists: false } },
				];
				if (nonPending.length > 0) {
					pendingOr.unshift({ osloVerificationStatus: { $in: nonPending } });
				}
				andClauses.push({ $or: pendingOr });
			} else if (validStatuses.length === 1) {
				andClauses.push({ osloVerificationStatus: validStatuses[0] });
			} else {
				andClauses.push({ osloVerificationStatus: { $in: validStatuses } });
			}
		}
	}

	if (filters.brregReasonFilter) {
		const reasons = filters.brregReasonFilter
			.split(",")
			.map((r) => r.trim())
			.filter((r) => (BRREG_REASON_CODES as readonly string[]).includes(r));
		if (reasons.length === 1) {
			andClauses.push({ osloVerificationReason: reasons[0] });
		} else if (reasons.length > 1) {
			andClauses.push({ osloVerificationReason: { $in: reasons } });
		}
	}

	// Year or date range filter on createdAt
	const dateRange: Record<string, Date> = {};
	if (filters.yearFilter && /^\d{4}$/.test(filters.yearFilter)) {
		const yr = Number(filters.yearFilter);
		dateRange.$gte = new Date(Date.UTC(yr, 0, 1, 0, 0, 0, 0));
		dateRange.$lte = new Date(Date.UTC(yr, 11, 31, 23, 59, 59, 999));
	}
	if (filters.joinedFrom) {
		const fromDate = new Date(`${filters.joinedFrom.slice(0, 10)}T00:00:00.000Z`);
		if (!isNaN(fromDate.getTime())) dateRange.$gte = fromDate;
	}
	if (filters.joinedTo) {
		const toDate = new Date(`${filters.joinedTo.slice(0, 10)}T23:59:59.999Z`);
		if (!isNaN(toDate.getTime())) dateRange.$lte = toDate;
	}
	if (Object.keys(dateRange).length > 0) {
		andClauses.push({ createdAt: dateRange });
	}

	if (filters.search) {
		const escapedSearch = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const compactDigits = filters.search.replace(/\s+/g, "");
		const personalNumberPattern = /^\d+$/.test(compactDigits) ? compactDigits : escapedSearch;
		andClauses.push({
			$or: [
				{ firstName: { $regex: escapedSearch, $options: "i" } },
				{ lastName: { $regex: escapedSearch, $options: "i" } },
				{ email: { $regex: escapedSearch, $options: "i" } },
				{ phone: { $regex: escapedSearch, $options: "i" } },
				{ personalNumber: { $regex: personalNumberPattern, $options: "i" } },
				{ membershipId: { $regex: escapedSearch, $options: "i" } },
			],
		});
	}

	if (andClauses.length === 0) return {};
	if (andClauses.length === 1) return andClauses[0];
	return { $and: andClauses };
}

export interface ExportableMemberDoc {
	membershipId?: string;
	firstName?: string;
	middleName?: string;
	lastName?: string;
	email?: string;
	phone?: string;
	address?: string;
	city?: string;
	postalCode?: string;
	fylke?: string;
	kommune?: string;
	personalNumber?: string;
	gender?: string;
	membershipType?: string;
	membershipStatus?: string;
	osloVerificationStatus?: string;
	osloVerificationReason?: string;
	osloVerificationNote?: string;
	osloVerificationUpdatedAt?: Date | string;
	lastBrregCheckedYear?: number;
	lastBrregVerifiedYear?: number;
	createdAt?: Date | string;
}

export function formatMemberExportRows(
	memberships: ExportableMemberDoc[],
	preset: string = "full",
): Record<string, unknown>[] {
	if (preset === "brreg_submission") {
		return memberships.map((member) => ({
			Fødselsnummer: member.personalNumber || "",
			"First Name": member.firstName || "",
			"Middle Name": member.middleName || "",
			"Last Name": member.lastName || "",
			Address: member.address || "",
			"Postal Code": member.postalCode || "",
			City: member.city || "",
			"Membership Type": member.membershipType || "",
			"Membership Status": member.membershipStatus || "",
			"Current BRREG Status": getOsloVerificationConfig(member.osloVerificationStatus).label,
			"Joined Date": member.createdAt
				? new Date(member.createdAt).toISOString().split("T")[0]
				: "",
		}));
	}

	return memberships.map((member) => {
		const age = calculateAgeFromPersonalNumber(member.personalNumber || "");
		const brregCfg = getOsloVerificationConfig(member.osloVerificationStatus);
		const reasonCfg = getBrregReasonConfig(member.osloVerificationReason);
		return {
			"Membership ID": member.membershipId || "",
			"First Name": member.firstName || "",
			"Middle Name": member.middleName || "",
			"Last Name": member.lastName || "",
			Email: member.email || "",
			Phone: member.phone || "",
			Address: member.address || "",
			City: member.city || "",
			"Postal Code": member.postalCode || "",
			Fylke: member.fylke || "",
			Kommune: member.kommune || "",
			"Personal Number": member.personalNumber || "",
			"Membership Type": member.membershipType || "",
			"Membership Status": member.membershipStatus || "",
			"BRREG Status": brregCfg.label,
			"BRREG Reason": reasonCfg?.shortLabel || member.osloVerificationReason || "",
			"BRREG Remarks": member.osloVerificationNote || "",
			"Last Checked Year": member.lastBrregCheckedYear || "",
			"Last Verified Year": member.lastBrregVerifiedYear || "",
			"BRREG Updated Date": member.osloVerificationUpdatedAt
				? new Date(member.osloVerificationUpdatedAt).toISOString().split("T")[0]
				: "",
			Age: age !== null ? `${age} years` : "Unknown",
			"Joined Date": member.createdAt
				? new Date(member.createdAt).toISOString().split("T")[0]
				: "",
		};
	});
}
