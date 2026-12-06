/**
 * Shared CSV parsing and serialization helpers for bulk uploads, exports, and BRREG verification.
 */

export function parseCsvLine(row: string): string[] {
	const result: string[] = [];
	let current = "";
	let inQuotes = false;

	for (let i = 0; i < row.length; i++) {
		const char = row[i];
		if (char === '"') {
			// Handle escaped double-quotes inside quoted fields
			if (inQuotes && row[i + 1] === '"') {
				current += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (char === "," && !inQuotes) {
			result.push(current.trim().replace(/^"|"$/g, ""));
			current = "";
		} else {
			current += char;
		}
	}

	result.push(current.trim().replace(/^"|"$/g, ""));
	return result;
}

export function parseCsvText(csvText: string): { headers: string[]; rows: string[][] } {
	const normalized = csvText.replace(/^\uFEFF/, "");
	const lines = normalized.split(/\r?\n/).filter((line) => line.trim());
	if (lines.length === 0) {
		return { headers: [], rows: [] };
	}
	const headers = parseCsvLine(lines[0]).map((h) => h.trim());
	const rows = lines.slice(1).map((line) => parseCsvLine(line));
	return { headers, rows };
}

export function escapeCsvValue(value: unknown): string {
	const stringValue = String(value ?? "");
	return `"${stringValue.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Record<string, unknown>[]): string {
	if (rows.length === 0) return "";
	const headers = Object.keys(rows[0]);
	return [
		headers.map(escapeCsvValue).join(","),
		...rows.map((row) => headers.map((header) => escapeCsvValue(row[header])).join(",")),
	].join("\n");
}
