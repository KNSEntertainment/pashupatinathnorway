import { calculateAgeFromPersonalNumber, isAdultAge, isChildAge, normalizePersonalNumber } from "./age";
import { parseCsvLine } from "./csv";

export const DEFAULT_BRREG_REJECTION_NOTE = "Rejected from BRREG - follow-up needed";

export interface BrregExceptionEntry {
	personalNumber: string;
	rawValue: string;
	reason: string;
}

export interface BrregMalformedEntry {
	rowNumber: number;
	rawValue: string;
	reason: string;
}

export interface ParsedBrregCsvResult {
	entries: BrregExceptionEntry[];
	malformedEntries: BrregMalformedEntry[];
	hasHeaderRow: boolean;
	hasReasonColumn: boolean;
}

export function classifyBrregReason(rawReason?: string): string {
	const trimmed = (rawReason || "").trim();
	if (!trimmed) return DEFAULT_BRREG_REJECTION_NOTE;

	const lower = trimmed.toLowerCase();
	if (
		lower.includes("annet") ||
		lower.includes("tros") ||
		lower.includes("livssyn") ||
		lower.includes("other") ||
		lower.includes("another") ||
		lower.includes("duplicate") ||
		lower.includes("already")
	) {
		return `Registered with another religious organization (${trimmed})`;
	}

	if (
		lower.includes("ugyldig") ||
		lower.includes("invalid") ||
		lower.includes("ukjent") ||
		lower.includes("not found") ||
		lower.includes("feil")
	) {
		return `Invalid personal/D-number (${trimmed})`;
	}

	return trimmed;
}

const HEADER_PN_KEYWORDS = [
	"personal",
	"number",
	"personnummer",
	"fødselsnummer",
	"fodselsnummer",
	"d-nummer",
	"dnummer",
	"dnr",
	"fnr",
	"ssn",
];

const HEADER_REASON_KEYWORDS = [
	"reason",
	"status",
	"error",
	"merknad",
	"årsak",
	"arsak",
	"comment",
	"note",
	"remark",
	"feil",
	"type",
];

/**
 * Parses a BRREG exception CSV (supports headered CSVs, headerless 1-column lists,
 * semicolon or comma delimiters, and optional reason/status columns).
 */
export function parseBrregExceptionCsv(csvText: string): ParsedBrregCsvResult {
	const cleanedText = csvText.replace(/^\uFEFF/, "");
	const rawLines = cleanedText.split(/\r?\n/).filter((line) => line.trim());

	if (rawLines.length === 0) {
		return { entries: [], malformedEntries: [], hasHeaderRow: false, hasReasonColumn: false };
	}

	// Support semicolon-delimited Norwegian Excel CSV exports as well as standard comma CSVs
	const splitLine = (line: string): string[] => {
		const commaCells = parseCsvLine(line);
		if (commaCells.length === 1 && line.includes(";")) {
			return line.split(";").map((c) => c.trim().replace(/^"|"$/g, ""));
		}
		return commaCells;
	};

	const firstRowCells = splitLine(rawLines[0]);
	const firstRowPNCol = firstRowCells.findIndex((cell) => {
		const lower = cell.toLowerCase();
		return HEADER_PN_KEYWORDS.some((kw) => lower.includes(kw));
	});

	// Determine whether row 0 is a header row or already data
	const firstCellNormalized = normalizePersonalNumber(firstRowCells[0] || "");
	const looksLikeHeaderRow =
		firstRowPNCol !== -1 ||
		(firstRowCells.some((c) => /[a-zA-ZæøåÆØÅ]/.test(c)) && !/^\d{11}$/.test(firstCellNormalized));

	let pnColIndex = firstRowPNCol !== -1 ? firstRowPNCol : 0;
	let reasonColIndex = -1;
	let dataStartIndex = 0;

	if (looksLikeHeaderRow) {
		dataStartIndex = 1;
		reasonColIndex = firstRowCells.findIndex((cell, idx) => {
			if (idx === pnColIndex) return false;
			const lower = cell.toLowerCase();
			return HEADER_REASON_KEYWORDS.some((kw) => lower.includes(kw));
		});
		// If header row didn't match known PN keywords, check if another column is numeric in row 1
		if (firstRowPNCol === -1 && rawLines.length > 1) {
			const sampleCells = splitLine(rawLines[1]);
			const numericCol = sampleCells.findIndex((c) => /^\d{11}$/.test(normalizePersonalNumber(c)));
			if (numericCol !== -1) pnColIndex = numericCol;
		}
	} else if (firstRowCells.length >= 2) {
		reasonColIndex = 1;
	}

	const entryMap = new Map<string, BrregExceptionEntry>();
	const malformedEntries: BrregMalformedEntry[] = [];

	for (let i = dataStartIndex; i < rawLines.length; i++) {
		const cells = splitLine(rawLines[i]);
		if (cells.every((c) => !c.trim())) continue;

		const rawValue = (cells[pnColIndex] ?? "").trim();
		const normalized = normalizePersonalNumber(rawValue);
		const rawReason = reasonColIndex >= 0 ? (cells[reasonColIndex] ?? "").trim() : "";
		const reason = classifyBrregReason(rawReason);

		if (/^\d{11}$/.test(normalized)) {
			const existing = entryMap.get(normalized);
			if (existing) {
				if (rawReason && existing.reason === DEFAULT_BRREG_REJECTION_NOTE) {
					existing.reason = reason;
				}
			} else {
				entryMap.set(normalized, {
					personalNumber: normalized,
					rawValue,
					reason,
				});
			}
		} else if (rawValue) {
			malformedEntries.push({
				rowNumber: i + 1,
				rawValue,
				reason,
			});
		}
	}

	return {
		entries: Array.from(entryMap.values()),
		malformedEntries,
		hasHeaderRow: looksLikeHeaderRow,
		hasReasonColumn: reasonColIndex !== -1,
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
	reason: string;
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
	actionPreview: "promote_to_active" | "verify_child" | "mark_verified";
}

export interface BrregPartitionResult {
	totalScopedMembers: number;
	flaggedCount: number;
	cleanCount: number;
	flaggedList: FlaggedMemberItem[];
	cleanList: CleanMemberItem[];
	unmatchedCsvEntries: BrregExceptionEntry[];
	cleanSummary: {
		toPromoteToActive: number;
		childrenToVerify: number;
		alreadyApprovedToVerify: number;
	};
}

/**
 * Partitions scoped DB members against BRREG's exception list:
 * - In CSV -> flaggedList (rejected / follow-up)
 * - Not in CSV -> cleanList (eligible to mark verified / promote)
 * - CSV numbers not in DB -> unmatchedCsvEntries
 */
export function partitionBrregCrosscheckMembers(
	members: CrosscheckMemberInput[],
	parsedEntries: BrregExceptionEntry[],
	referenceDate: Date = new Date(),
): BrregPartitionResult {
	const exceptionByPN = new Map<string, BrregExceptionEntry>();
	for (const entry of parsedEntries) {
		exceptionByPN.set(entry.personalNumber, entry);
	}

	const matchedPNs = new Set<string>();
	const flaggedList: FlaggedMemberItem[] = [];
	const cleanList: CleanMemberItem[] = [];
	const cleanSummary = {
		toPromoteToActive: 0,
		childrenToVerify: 0,
		alreadyApprovedToVerify: 0,
	};

	for (const member of members) {
		const normalizedPN = normalizePersonalNumber(member.personalNumber);
		const matchedException = exceptionByPN.get(normalizedPN);

		if (matchedException) {
			matchedPNs.add(normalizedPN);
			flaggedList.push({
				_id: String(member._id ?? ""),
				firstName: member.firstName,
				lastName: member.lastName,
				personalNumber: normalizedPN || member.personalNumber,
				email: member.email,
				membershipType: member.membershipType,
				membershipStatus: member.membershipStatus,
				osloVerificationStatus: member.osloVerificationStatus || "pending",
				reason: matchedException.reason,
			});
			continue;
		}

		const age = calculateAgeFromPersonalNumber(normalizedPN, referenceDate);
		const isChild = isChildAge(age);
		const isAdult = isAdultAge(age);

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
			actionPreview,
		});
	}

	const unmatchedCsvEntries = parsedEntries.filter((entry) => !matchedPNs.has(entry.personalNumber));

	return {
		totalScopedMembers: members.length,
		flaggedCount: flaggedList.length,
		cleanCount: cleanList.length,
		flaggedList,
		cleanList,
		unmatchedCsvEntries,
		cleanSummary,
	};
}
