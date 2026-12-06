import {
	calculateAgeFromPersonalNumber,
	isAdultAge,
	isChildAge,
	normalizePersonalNumber,
	validateNorwegianPersonalNumber,
} from "./age";
import { BRREG_REASON_CODES, BrregReasonCode } from "./constants";
import { parseCsvLine } from "./csv";

export const DEFAULT_BRREG_REJECTION_NOTE = "Rejected from BRREG - follow-up needed";

export type BrregScopeMode = "joined_in_year" | "cumulative_until_cutoff" | "custom_range";
export type BrregVerificationScope = "all_non_blocked" | "unverified_only" | "unverified_and_followup";

export interface BrregExceptionEntry {
	personalNumber: string;
	rawValue: string;
	rawStatus: string;
	additionalInfo: string;
	reasonCode: BrregReasonCode;
	reason: string;
	recommendedStatus: "rejected" | "follow_up_needed";
	replacementPersonalNumber: string | null;
}

export interface BrregMalformedEntry {
	rowNumber: number;
	rawValue: string;
	rawStatus: string;
	additionalInfo: string;
	reason: string;
}

export const MISSING_FODSELSNUMMER_COLUMN_ERROR =
	"CSV file does not have 'Fødselsnummer' as one of the columns.";

export interface ParsedBrregCsvResult {
	entries: BrregExceptionEntry[];
	malformedEntries: BrregMalformedEntry[];
	hasHeaderRow: boolean;
	hasFodselsnummerColumn: boolean;
	hasReasonColumn: boolean;
	hasAdditionalInfoColumn: boolean;
	reasonCounts: Record<BrregReasonCode, number>;
}

/**
 * Extracts a valid 11-digit replacement Norwegian personal number (if any) from Tilleggsinfo.
 * Useful when BRREG lists an updated Fødselsnummer replacing an old D-number.
 */
export function extractReplacementPersonalNumber(
	additionalInfo?: string,
	originalPersonalNumber?: string,
): string | null {
	if (!additionalInfo) return null;

	// Match 11-digit numbers with optional spaces or hyphens (e.g. "061210 12345" or "061210-12345")
	const candidates = additionalInfo.match(/(?:\d[\s-]?){11}/g) || [];
	for (const rawCandidate of candidates) {
		const digits = normalizePersonalNumber(rawCandidate);
		if (digits.length === 11 && digits !== originalPersonalNumber && validateNorwegianPersonalNumber(digits)) {
			return digits;
		}
	}
	return null;
}

/**
 * Classify a BRREG Status/Reason + Tilleggsinfo string into a normalized reason code,
 * human-readable description, and recommended follow-up/rejected status.
 */
export function classifyBrregReasonDetails(
	rawStatus?: string,
	additionalInfo?: string,
	originalPersonalNumber?: string,
): {
	reasonCode: BrregReasonCode;
	reason: string;
	recommendedStatus: "rejected" | "follow_up_needed";
	replacementPersonalNumber: string | null;
} {
	const trimmedStatus = (rawStatus || "").trim();
	const trimmedInfo = (additionalInfo || "").trim();
	const replacementPersonalNumber = extractReplacementPersonalNumber(trimmedInfo, originalPersonalNumber);

	const combined = `${trimmedStatus} ${trimmedInfo}`.trim().toLowerCase();
	const statusLower = trimmedStatus.toLowerCase();

	let reasonCode: BrregReasonCode = "OTHER";
	let baseReason = trimmedStatus || trimmedInfo || DEFAULT_BRREG_REJECTION_NOTE;
	let recommendedStatus: "rejected" | "follow_up_needed" = "follow_up_needed";

	if (
		combined.includes("dobbelt") ||
		combined.includes("double") ||
		combined.includes("annet") ||
		combined.includes("tros") ||
		combined.includes("livssyn") ||
		combined.includes("other") ||
		combined.includes("another") ||
		combined.includes("duplicate") ||
		combined.includes("already")
	) {
		reasonCode = "DOBBELT_MEDLEMSKAP";
		baseReason = trimmedStatus
			? `DOBBELT MEDLEMSKAP — Registered with another religious organization (${trimmedStatus})`
			: "DOBBELT MEDLEMSKAP — Registered with another religious organization";
		recommendedStatus = "follow_up_needed";
	} else if (
		statusLower.includes("d-nummer") ||
		statusLower.includes("d nummer") ||
		statusLower.includes("dnummer") ||
		statusLower.includes("d-nr") ||
		statusLower === "dnr" ||
		statusLower.includes("d-number") ||
		combined.includes("d-nummer") ||
		combined.includes("d nummer")
	) {
		reasonCode = "D_NUMMER";
		baseReason = trimmedStatus ? `D-NUMMER (${trimmedStatus})` : "D-NUMMER";
		recommendedStatus = "follow_up_needed";
	} else if (
		combined.includes("utgått") ||
		combined.includes("utgatt") ||
		combined.includes("expired") ||
		combined.includes("utflyttet") ||
		combined.includes("emigrat") ||
		combined.includes("deceased") ||
		combined.includes("død")
	) {
		reasonCode = "UTGATT";
		baseReason = trimmedStatus ? `UTGÅTT (${trimmedStatus})` : "UTGÅTT";
		recommendedStatus = replacementPersonalNumber ? "follow_up_needed" : "rejected";
	} else if (
		combined.includes("ugyldig") ||
		combined.includes("invalid") ||
		combined.includes("ukjent") ||
		combined.includes("not found") ||
		combined.includes("feil")
	) {
		reasonCode = "UGYLDIG";
		baseReason = `Invalid personal/D-number (${trimmedStatus || trimmedInfo})`;
		recommendedStatus = "rejected";
	}

	const infoSuffix =
		trimmedInfo && !baseReason.includes(trimmedInfo)
			? ` | Tilleggsinfo: ${trimmedInfo}`
			: "";

	return {
		reasonCode,
		reason: `${baseReason}${infoSuffix}`.trim(),
		recommendedStatus,
		replacementPersonalNumber,
	};
}

export function classifyBrregReason(rawReason?: string, additionalInfo?: string): string {
	return classifyBrregReasonDetails(rawReason, additionalInfo).reason;
}

const FODSELSNUMMER_HEADER_COLUMNS = [
	"fødselsnummer",
	"fødselsnummber",
	"fodselsnummer",
	"fodselsnummber",
];

const HEADER_REASON_KEYWORDS = [
	"status",
	"reason",
	"error",
	"merknad",
	"årsak",
	"arsak",
	"feil",
	"type",
];

const HEADER_INFO_KEYWORDS = [
	"tilleggsinfo",
	"tillegg",
	"additional",
	"info",
	"details",
	"beskrivelse",
	"comment",
	"note",
	"remark",
];

function splitBrregCsvLine(line: string, forceSemicolon = false): string[] {
	if (forceSemicolon) {
		return line.split(";").map((c) => c.trim().replace(/^"|"$/g, ""));
	}
	const commaCells = parseCsvLine(line);
	if (commaCells.length === 1 && line.includes(";")) {
		return line.split(";").map((c) => c.trim().replace(/^"|"$/g, ""));
	}
	return commaCells;
}

/**
 * Checks whether a CSV header cell represents the required Fødselsnummer column
 * (including BRREG's historical "Fødselsnummber" spelling and ASCII variants).
 */
export function isFodselsnummerHeader(cell: string): boolean {
	const normalized = cell.trim().replace(/^"|"$/g, "").toLowerCase();
	if (!normalized) return false;
	return FODSELSNUMMER_HEADER_COLUMNS.includes(normalized);
}

/**
 * Validates that an uploaded BRREG CSV has a header row containing a Fødselsnummer column.
 */
export function validateBrregCsvColumns(csvText: string): {
	valid: boolean;
	error?: string;
	headers: string[];
} {
	const cleanedText = csvText.replace(/^\uFEFF/, "");
	const firstNonEmptyLine = cleanedText
		.split(/\r?\n/)
		.find((line) => line.trim().length > 0);

	if (!firstNonEmptyLine) {
		return {
			valid: false,
			error: MISSING_FODSELSNUMMER_COLUMN_ERROR,
			headers: [],
		};
	}

	const headers = splitBrregCsvLine(firstNonEmptyLine);
	const hasFodselsnummer = headers.some(isFodselsnummerHeader);

	if (!hasFodselsnummer) {
		return {
			valid: false,
			error: MISSING_FODSELSNUMMER_COLUMN_ERROR,
			headers,
		};
	}

	return { valid: true, headers };
}

/**
 * Parses a BRREG exception CSV.
 * Supports:
 * - BRREG 3-column CSV: Fødselsnummer / Fødselsnummber, Status (e.g. UTGÅTT), Tilleggsinfo (e.g. updated PN)
 * - Multi-column CSVs containing a Fødselsnummer column (with optional Status/Reason & Tilleggsinfo)
 * - Both comma (,) and semicolon (;) Norwegian Excel delimiters
 */
export function parseBrregExceptionCsv(csvText: string): ParsedBrregCsvResult {
	const cleanedText = csvText.replace(/^\uFEFF/, "");
	const rawLines = cleanedText.split(/\r?\n/).filter((line) => line.trim());

	const emptyCounts: Record<BrregReasonCode, number> = {
		UTGATT: 0,
		D_NUMMER: 0,
		DOBBELT_MEDLEMSKAP: 0,
		UGYLDIG: 0,
		OTHER: 0,
	};

	if (rawLines.length === 0) {
		return {
			entries: [],
			malformedEntries: [],
			hasHeaderRow: false,
			hasFodselsnummerColumn: false,
			hasReasonColumn: false,
			hasAdditionalInfoColumn: false,
			reasonCounts: emptyCounts,
		};
	}

	const firstRowCommaCells = parseCsvLine(rawLines[0]);
	const usesSemicolon = firstRowCommaCells.length === 1 && rawLines[0].includes(";");
	const firstRowCells = splitBrregCsvLine(rawLines[0], usesSemicolon);
	const pnColIndex = firstRowCells.findIndex(isFodselsnummerHeader);

	if (pnColIndex === -1) {
		return {
			entries: [],
			malformedEntries: [],
			hasHeaderRow: false,
			hasFodselsnummerColumn: false,
			hasReasonColumn: false,
			hasAdditionalInfoColumn: false,
			reasonCounts: emptyCounts,
		};
	}

	const dataStartIndex = 1;
	let reasonColIndex = firstRowCells.findIndex((cell, idx) => {
		if (idx === pnColIndex) return false;
		const lower = cell.toLowerCase();
		return HEADER_REASON_KEYWORDS.some((kw) => lower.includes(kw));
	});

	let infoColIndex = firstRowCells.findIndex((cell, idx) => {
		if (idx === pnColIndex || idx === reasonColIndex) return false;
		const lower = cell.toLowerCase();
		return HEADER_INFO_KEYWORDS.some((kw) => lower.includes(kw));
	});

	// Fallback if 2nd header wasn't matched as reason but matched info
	if (reasonColIndex === -1 && infoColIndex !== -1 && firstRowCells.length === 2) {
		reasonColIndex = infoColIndex;
		infoColIndex = -1;
	}

	const entryMap = new Map<string, BrregExceptionEntry>();
	const malformedEntries: BrregMalformedEntry[] = [];

	for (let i = dataStartIndex; i < rawLines.length; i++) {
		const cells = splitBrregCsvLine(rawLines[i], usesSemicolon);
		if (cells.every((c) => !c.trim())) continue;

		const rawValue = (cells[pnColIndex] ?? "").trim();
		const normalized = normalizePersonalNumber(rawValue);
		const rawStatus = reasonColIndex >= 0 ? (cells[reasonColIndex] ?? "").trim() : "";
		const additionalInfo = infoColIndex >= 0 ? (cells[infoColIndex] ?? "").trim() : "";
		const details = classifyBrregReasonDetails(rawStatus, additionalInfo, normalized);

		if (/^\d{11}$/.test(normalized)) {
			const existing = entryMap.get(normalized);
			if (existing) {
				if (rawStatus && existing.reason === DEFAULT_BRREG_REJECTION_NOTE) {
					existing.rawStatus = rawStatus;
					existing.additionalInfo = additionalInfo || existing.additionalInfo;
					existing.reasonCode = details.reasonCode;
					existing.reason = details.reason;
					existing.recommendedStatus = details.recommendedStatus;
					existing.replacementPersonalNumber =
						details.replacementPersonalNumber || existing.replacementPersonalNumber;
				}
			} else {
				entryMap.set(normalized, {
					personalNumber: normalized,
					rawValue,
					rawStatus,
					additionalInfo,
					reasonCode: details.reasonCode,
					reason: details.reason,
					recommendedStatus: details.recommendedStatus,
					replacementPersonalNumber: details.replacementPersonalNumber,
				});
			}
		} else if (rawValue) {
			malformedEntries.push({
				rowNumber: i + 1,
				rawValue,
				rawStatus,
				additionalInfo,
				reason: details.reason,
			});
		}
	}

	const entries = Array.from(entryMap.values());
	const reasonCounts = { ...emptyCounts };
	for (const entry of entries) {
		reasonCounts[entry.reasonCode] = (reasonCounts[entry.reasonCode] || 0) + 1;
	}

	return {
		entries,
		malformedEntries,
		hasHeaderRow: true,
		hasFodselsnummerColumn: true,
		hasReasonColumn: reasonColIndex !== -1,
		hasAdditionalInfoColumn: infoColIndex !== -1,
		reasonCounts,
	};
}

export interface CrosscheckMemberInput {
	_id?: unknown;
	firstName: string;
	lastName: string;
	personalNumber: string;
	email: string;
	membershipType: string;
	membershipStatus: string;
	osloVerificationStatus?: string;
	osloVerificationNote?: string;
	osloVerificationReason?: string;
	createdAt?: Date | string;
}

export interface FlaggedMemberItem {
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

export interface CleanMemberItem {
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

export interface OutOfScopeCsvItem {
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

export interface BrregPartitionOptions {
	referenceDate?: Date;
	periodStart?: Date | null;
	periodEnd?: Date | null;
	verificationScope?: BrregVerificationScope;
	allMembersForLookup?: CrosscheckMemberInput[];
}

export interface BrregPartitionResult {
	totalScopedMembers: number;
	excludedAfterCutoffCount: number;
	excludedBeforeStartCount: number;
	excludedAlreadyVerifiedCount: number;
	flaggedCount: number;
	cleanCount: number;
	flaggedList: FlaggedMemberItem[];
	flaggedChildrenList: FlaggedMemberItem[];
	cleanList: CleanMemberItem[];
	unmatchedCsvEntries: BrregExceptionEntry[];
	outOfScopeCsvEntries: OutOfScopeCsvItem[];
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
}

function isMemberEligibleInVerificationScope(
	member: CrosscheckMemberInput,
	scope: BrregVerificationScope,
): boolean {
	if (scope === "all_non_blocked") return true;
	const brregStatus = member.osloVerificationStatus || "pending";
	if (scope === "unverified_only") {
		return brregStatus !== "verified" || member.membershipStatus === "pending";
	}
	// unverified_and_followup
	return brregStatus === "pending" || brregStatus === "follow_up_needed" || brregStatus === "rejected";
}

/**
 * Partitions date-scoped DB members against BRREG's exception list:
 * - Members outside [periodStart, periodEnd] are NEVER placed in cleanList (protects Jan-May 2026+ joiners during a 2025 check)
 * - In CSV -> flaggedList (with reasonCode, Tilleggsinfo, replacementPersonalNumber, recommendedStatus)
 * - Not in CSV (and inside date + scope) -> cleanList
 * - CSV entries matching blocked/out-of-period/excluded members -> outOfScopeCsvEntries
 * - CSV numbers not in DB at all -> unmatchedCsvEntries
 */
export function partitionBrregCrosscheckMembers(
	members: CrosscheckMemberInput[],
	parsedEntries: BrregExceptionEntry[],
	referenceDateOrOptions: Date | BrregPartitionOptions = new Date(),
): BrregPartitionResult {
	const options: BrregPartitionOptions =
		referenceDateOrOptions instanceof Date
			? { referenceDate: referenceDateOrOptions }
			: referenceDateOrOptions || {};

	const referenceDate = options.referenceDate ?? new Date();
	const periodStart = options.periodStart ?? null;
	const periodEnd = options.periodEnd ?? null;
	const verificationScope: BrregVerificationScope = options.verificationScope ?? "all_non_blocked";

	const exceptionByPN = new Map<string, BrregExceptionEntry>();
	for (const entry of parsedEntries) {
		exceptionByPN.set(entry.personalNumber, entry);
	}

	const lookupSource = options.allMembersForLookup ?? members;
	const existingPNSet = new Set<string>(
		lookupSource.map((m) => normalizePersonalNumber(m.personalNumber)).filter(Boolean),
	);

	const matchedInScopePNs = new Set<string>();
	const flaggedList: FlaggedMemberItem[] = [];
	const flaggedChildrenList: FlaggedMemberItem[] = [];
	const cleanList: CleanMemberItem[] = [];
	const outOfScopeCsvEntries: OutOfScopeCsvItem[] = [];
	const outOfScopeHandledPNs = new Set<string>();

	const reasonCounts: Record<BrregReasonCode, number> = {
		UTGATT: 0,
		D_NUMMER: 0,
		DOBBELT_MEDLEMSKAP: 0,
		UGYLDIG: 0,
		OTHER: 0,
	};

	const flaggedSummary = {
		total: 0,
		childrenCount: 0,
		adultCount: 0,
		withReplacementPNCount: 0,
	};
	const cleanSummary = {
		toPromoteToActive: 0,
		childrenToVerify: 0,
		alreadyApprovedToVerify: 0,
	};

	let totalScopedMembers = 0;
	let excludedAfterCutoffCount = 0;
	let excludedBeforeStartCount = 0;
	let excludedAlreadyVerifiedCount = 0;

	for (const member of members) {
		const normalizedPN = normalizePersonalNumber(member.personalNumber);
		const matchedException = exceptionByPN.get(normalizedPN);
		const createdAtDate = member.createdAt ? new Date(member.createdAt) : null;
		const validCreatedAt = createdAtDate && !isNaN(createdAtDate.getTime()) ? createdAtDate : null;

		if (member.membershipStatus === "blocked") {
			if (matchedException && !outOfScopeHandledPNs.has(normalizedPN)) {
				outOfScopeHandledPNs.add(normalizedPN);
				outOfScopeCsvEntries.push({
					personalNumber: normalizedPN,
					rawStatus: matchedException.rawStatus,
					additionalInfo: matchedException.additionalInfo,
					reason: matchedException.reason,
					reasonCode: matchedException.reasonCode,
					memberId: String(member._id ?? ""),
					memberName: `${member.firstName} ${member.lastName}`,
					memberStatus: member.membershipStatus,
					joinedAt: validCreatedAt ? validCreatedAt.toISOString() : undefined,
					bucket: "blocked",
				});
			}
			continue;
		}

		if (periodEnd && validCreatedAt && validCreatedAt.getTime() > periodEnd.getTime()) {
			excludedAfterCutoffCount++;
			if (matchedException && !outOfScopeHandledPNs.has(normalizedPN)) {
				outOfScopeHandledPNs.add(normalizedPN);
				outOfScopeCsvEntries.push({
					personalNumber: normalizedPN,
					rawStatus: matchedException.rawStatus,
					additionalInfo: matchedException.additionalInfo,
					reason: matchedException.reason,
					reasonCode: matchedException.reasonCode,
					memberId: String(member._id ?? ""),
					memberName: `${member.firstName} ${member.lastName}`,
					memberStatus: member.membershipStatus,
					joinedAt: validCreatedAt.toISOString(),
					bucket: "after_cutoff",
				});
			}
			continue;
		}

		if (periodStart && validCreatedAt && validCreatedAt.getTime() < periodStart.getTime()) {
			excludedBeforeStartCount++;
			if (matchedException && !outOfScopeHandledPNs.has(normalizedPN)) {
				outOfScopeHandledPNs.add(normalizedPN);
				outOfScopeCsvEntries.push({
					personalNumber: normalizedPN,
					rawStatus: matchedException.rawStatus,
					additionalInfo: matchedException.additionalInfo,
					reason: matchedException.reason,
					reasonCode: matchedException.reasonCode,
					memberId: String(member._id ?? ""),
					memberName: `${member.firstName} ${member.lastName}`,
					memberStatus: member.membershipStatus,
					joinedAt: validCreatedAt.toISOString(),
					bucket: "before_start",
				});
			}
			continue;
		}

		if (!isMemberEligibleInVerificationScope(member, verificationScope)) {
			excludedAlreadyVerifiedCount++;
			if (matchedException && !outOfScopeHandledPNs.has(normalizedPN)) {
				outOfScopeHandledPNs.add(normalizedPN);
				outOfScopeCsvEntries.push({
					personalNumber: normalizedPN,
					rawStatus: matchedException.rawStatus,
					additionalInfo: matchedException.additionalInfo,
					reason: matchedException.reason,
					reasonCode: matchedException.reasonCode,
					memberId: String(member._id ?? ""),
					memberName: `${member.firstName} ${member.lastName}`,
					memberStatus: member.membershipStatus,
					joinedAt: validCreatedAt ? validCreatedAt.toISOString() : undefined,
					bucket: "already_verified",
				});
			}
			continue;
		}

		totalScopedMembers++;

		const age = calculateAgeFromPersonalNumber(normalizedPN, referenceDate);
		const isAdult = isAdultAge(age);
		const isChild = isChildAge(age) || (member.membershipType === "Children" && !isAdult);

		if (matchedException) {
			matchedInScopePNs.add(normalizedPN);
			const replacementConflict = Boolean(
				matchedException.replacementPersonalNumber &&
					existingPNSet.has(matchedException.replacementPersonalNumber),
			);

			const flaggedItem: FlaggedMemberItem = {
				_id: String(member._id ?? ""),
				firstName: member.firstName,
				lastName: member.lastName,
				personalNumber: normalizedPN || member.personalNumber,
				email: member.email,
				membershipType: member.membershipType,
				membershipStatus: member.membershipStatus,
				osloVerificationStatus: member.osloVerificationStatus || "pending",
				rawStatus: matchedException.rawStatus,
				additionalInfo: matchedException.additionalInfo,
				reasonCode: matchedException.reasonCode,
				reason: matchedException.reason,
				recommendedStatus: matchedException.recommendedStatus,
				replacementPersonalNumber: matchedException.replacementPersonalNumber,
				replacementConflict,
				isChild,
				createdAt: validCreatedAt ? validCreatedAt.toISOString() : undefined,
			};

			flaggedList.push(flaggedItem);
			flaggedSummary.total++;
			reasonCounts[matchedException.reasonCode] = (reasonCounts[matchedException.reasonCode] || 0) + 1;
			if (matchedException.replacementPersonalNumber) {
				flaggedSummary.withReplacementPNCount++;
			}
			if (isChild) {
				flaggedChildrenList.push(flaggedItem);
				flaggedSummary.childrenCount++;
			} else {
				flaggedSummary.adultCount++;
			}
			continue;
		}

		let actionPreview: CleanMemberItem["actionPreview"] = "mark_verified";
		if (isChild) {
			actionPreview = "verify_child";
			cleanSummary.childrenToVerify++;
		} else if (member.membershipType === "General" || (member.membershipType === "Children" && isAdult)) {
			actionPreview = "promote_to_active";
			cleanSummary.toPromoteToActive++;
		} else {
			actionPreview = "mark_verified";
			cleanSummary.alreadyApprovedToVerify++;
		}

		cleanList.push({
			_id: String(member._id ?? ""),
			firstName: member.firstName,
			lastName: member.lastName,
			personalNumber: normalizedPN || member.personalNumber,
			email: member.email,
			membershipType: member.membershipType,
			membershipStatus: member.membershipStatus,
			osloVerificationStatus: member.osloVerificationStatus || "pending",
			isChild,
			actionPreview,
			createdAt: validCreatedAt ? validCreatedAt.toISOString() : undefined,
		});
	}

	// Check extra lookup members (e.g. blocked or out-of-period) if caller only passed pre-filtered members
	if (options.allMembersForLookup) {
		for (const member of options.allMembersForLookup) {
			const normalizedPN = normalizePersonalNumber(member.personalNumber);
			if (matchedInScopePNs.has(normalizedPN) || outOfScopeHandledPNs.has(normalizedPN)) continue;
			const matchedException = exceptionByPN.get(normalizedPN);
			if (!matchedException) continue;

			const createdAtDate = member.createdAt ? new Date(member.createdAt) : null;
			const validCreatedAt = createdAtDate && !isNaN(createdAtDate.getTime()) ? createdAtDate : null;
			let bucket: OutOfScopeCsvItem["bucket"] = "already_verified";
			if (member.membershipStatus === "blocked") {
				bucket = "blocked";
			} else if (periodEnd && validCreatedAt && validCreatedAt.getTime() > periodEnd.getTime()) {
				bucket = "after_cutoff";
			} else if (periodStart && validCreatedAt && validCreatedAt.getTime() < periodStart.getTime()) {
				bucket = "before_start";
			}

			outOfScopeHandledPNs.add(normalizedPN);
			outOfScopeCsvEntries.push({
				personalNumber: normalizedPN,
				rawStatus: matchedException.rawStatus,
				additionalInfo: matchedException.additionalInfo,
				reason: matchedException.reason,
				reasonCode: matchedException.reasonCode,
				memberId: String(member._id ?? ""),
				memberName: `${member.firstName} ${member.lastName}`,
				memberStatus: member.membershipStatus,
				joinedAt: validCreatedAt ? validCreatedAt.toISOString() : undefined,
				bucket,
			});
		}
	}

	const unmatchedCsvEntries = parsedEntries.filter(
		(entry) => !matchedInScopePNs.has(entry.personalNumber) && !outOfScopeHandledPNs.has(entry.personalNumber),
	);

	return {
		totalScopedMembers,
		excludedAfterCutoffCount,
		excludedBeforeStartCount,
		excludedAlreadyVerifiedCount,
		flaggedCount: flaggedList.length,
		cleanCount: cleanList.length,
		flaggedList,
		flaggedChildrenList,
		cleanList,
		unmatchedCsvEntries,
		outOfScopeCsvEntries,
		reasonCounts,
		flaggedSummary,
		cleanSummary,
	};
}

export interface BrregReconciliationResult {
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

export function reconcileBrregCounts(params: {
	cleanCount: number;
	flaggedInScopeCount: number;
	totalCsvEntries: number;
	brregGyldigCount?: number | null;
	brregUtgattCount?: number | null;
}): BrregReconciliationResult {
	const gyldig =
		typeof params.brregGyldigCount === "number" && Number.isFinite(params.brregGyldigCount)
			? params.brregGyldigCount
			: null;
	const utgatt =
		typeof params.brregUtgattCount === "number" && Number.isFinite(params.brregUtgattCount)
			? params.brregUtgattCount
			: null;

	const gyldigDelta = gyldig !== null ? params.cleanCount - gyldig : null;
	const utgattDeltaVsCsv = utgatt !== null ? params.totalCsvEntries - utgatt : null;
	const utgattDeltaVsFlagged = utgatt !== null ? params.flaggedInScopeCount - utgatt : null;

	const isExactMatch =
		(gyldig === null || gyldigDelta === 0) &&
		(utgatt === null || utgattDeltaVsCsv === 0) &&
		(gyldig !== null || utgatt !== null);

	return {
		brregGyldigCount: gyldig,
		brregUtgattCount: utgatt,
		cleanCount: params.cleanCount,
		flaggedInScopeCount: params.flaggedInScopeCount,
		totalCsvEntries: params.totalCsvEntries,
		gyldigDelta,
		utgattDeltaVsCsv,
		utgattDeltaVsFlagged,
		isExactMatch,
	};
}

export function getReportingPeriodBounds(
	reportingYear: number,
	scopeMode: BrregScopeMode,
	customStart?: string | null,
	customEnd?: string | null,
): { periodStart: Date | null; periodEnd: Date | null } {
	if (scopeMode === "cumulative_until_cutoff") {
		return {
			periodStart: null,
			periodEnd: new Date(Date.UTC(reportingYear, 11, 31, 23, 59, 59, 999)),
		};
	}

	if (scopeMode === "custom_range") {
		const start = customStart ? new Date(`${customStart.slice(0, 10)}T00:00:00.000Z`) : null;
		const end = customEnd ? new Date(`${customEnd.slice(0, 10)}T23:59:59.999Z`) : null;
		return {
			periodStart: start && !isNaN(start.getTime()) ? start : null,
			periodEnd: end && !isNaN(end.getTime()) ? end : null,
		};
	}

	// Default: joined_in_year (Jan 1 - Dec 31 of reportingYear)
	return {
		periodStart: new Date(Date.UTC(reportingYear, 0, 1, 0, 0, 0, 0)),
		periodEnd: new Date(Date.UTC(reportingYear, 11, 31, 23, 59, 59, 999)),
	};
}

export const BRREG_START_YEAR = 2025;

/**
 * Generates descending list of years starting from BRREG_START_YEAR (2025)
 * up through the current calendar year, merged with any years present in DB data.
 */
export function getAvailableReportingYears(
	extraYears: number[] = [],
	referenceDate: Date = new Date(),
	startYear: number = BRREG_START_YEAR,
): number[] {
	const currentYear = referenceDate.getUTCFullYear();
	const endYear = Math.max(currentYear, startYear);
	const years = new Set<number>();

	for (let yr = startYear; yr <= endYear; yr++) {
		years.add(yr);
	}
	for (const yr of extraYears) {
		if (Number.isInteger(yr) && yr >= startYear && yr <= endYear + 5) {
			years.add(yr);
		} else if (Number.isInteger(yr) && yr >= 2000 && yr < startYear) {
			// Keep any legacy DB record years if present
			years.add(yr);
		}
	}

	return Array.from(years).sort((a, b) => b - a);
}

export function isKnownBrregReasonCode(code: unknown): code is BrregReasonCode {
	return typeof code === "string" && (BRREG_REASON_CODES as readonly string[]).includes(code);
}
