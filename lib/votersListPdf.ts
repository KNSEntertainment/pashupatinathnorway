import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
	summarizeVoterRoll,
	type VoterListFilterOptions,
	type VoterRollItem,
} from "./votersList";

export interface VotersPdfExportConfig {
	electionTitle: string;
	tenureLabel: string;
	voters: VoterRollItem[];
	options: VoterListFilterOptions;
	includeContactInfo: boolean;
	includeBrregColumn: boolean;
	includeVoteStatusColumn: boolean;
	includeSignatureColumn: boolean;
}

const PARTICIPATION_LABELS: Record<VoterListFilterOptions["participation"], string> = {
	all: "All Eligible Voters",
	voted: "Voted Only",
	not_voted: "Not Yet Voted",
};

const BRREG_LABELS: Record<string, string> = {
	verified: "Verified",
	pending: "Pending",
	rejected: "Rejected",
	follow_up_needed: "Follow-up",
};

export function generateVotersListPdf({
	electionTitle,
	tenureLabel,
	voters,
	options,
	includeContactInfo,
	includeBrregColumn,
	includeVoteStatusColumn,
	includeSignatureColumn,
}: VotersPdfExportConfig): void {
	const useLandscape =
		includeContactInfo && (includeSignatureColumn || (includeBrregColumn && includeVoteStatusColumn));

	const doc = new jsPDF({
		orientation: useLandscape ? "landscape" : "portrait",
		unit: "mm",
		format: "a4",
	});

	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = 14;
	const summary = summarizeVoterRoll(voters);
	const generatedAt = new Date().toLocaleString("en-GB", {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});

	// Top crimson accent bar
	doc.setFillColor(204, 0, 0);
	doc.rect(0, 0, pageWidth, 3.5, "F");

	// Organization & Election Header
	doc.setFont("helvetica", "bold");
	doc.setFontSize(16);
	doc.setTextColor(28, 25, 23); // stone-900
	doc.text("Pashupatinath Norway Temple", margin, 14);

	doc.setFont("helvetica", "normal");
	doc.setFontSize(11);
	doc.setTextColor(87, 83, 78); // stone-600
	doc.text(`${electionTitle} (${tenureLabel}) — Official Voters List`, margin, 20.5);

	// Right-aligned metadata
	doc.setFontSize(8.5);
	doc.setTextColor(120, 113, 108); // stone-500
	doc.text(`Generated: ${generatedAt}`, pageWidth - margin, 13.5, { align: "right" });
	doc.text(
		`Filter: ${PARTICIPATION_LABELS[options.participation]}${options.brregVerifiedOnly ? " · BRREG Verified" : ""}`,
		pageWidth - margin,
		18.5,
		{ align: "right" }
	);
	doc.text(`Types: ${options.voterTypes.join(", ")}`, pageWidth - margin, 23.5, { align: "right" });

	// Warm stone summary strip
	const boxY = 27;
	const boxH = 14;
	doc.setFillColor(245, 245, 244); // stone-100
	doc.setDrawColor(231, 229, 228); // stone-200
	doc.roundedRect(margin, boxY, pageWidth - margin * 2, boxH, 2, 2, "FD");

	doc.setFont("helvetica", "bold");
	doc.setFontSize(9.5);
	doc.setTextColor(28, 25, 23);
	doc.text(`Total Voters Listed: ${summary.total}`, margin + 4, boxY + 6);

	doc.setFont("helvetica", "normal");
	doc.setFontSize(8.5);
	doc.setTextColor(68, 64, 60);
	const typeBreakdown = [
		`Executive: ${summary.byType.Executive}`,
		`Advisor: ${summary.byType.Advisor}`,
		`Active: ${summary.byType.Active}`,
		`General: ${summary.byType.General}`,
	].join("   ·   ");
	doc.text(typeBreakdown, margin + 4, boxY + 11.2);

	doc.setFont("helvetica", "bold");
	doc.setFontSize(8.5);
	doc.setTextColor(21, 128, 61); // emerald-700
	doc.text(
		`Voted: ${summary.votedCount}   |   Not Voted: ${summary.notVotedCount}`,
		pageWidth - margin - 4,
		boxY + 8.5,
		{ align: "right" }
	);

	// Dynamic Table Columns
	const headRow: string[] = ["#", "Member ID", "Full Name", "Type"];
	if (includeContactInfo) {
		headRow.push("Email", "Phone");
	}
	if (includeBrregColumn) {
		headRow.push("BRREG");
	}
	if (includeVoteStatusColumn) {
		headRow.push("Ballot Status");
	}
	if (includeSignatureColumn) {
		headRow.push("Check-In / Signature");
	}

	const bodyRows = voters.map((voter, idx) => {
		const row: string[] = [
			String(idx + 1),
			voter.membershipId,
			voter.fullName,
			voter.membershipType,
		];
		if (includeContactInfo) {
			row.push(voter.email || "—", voter.phone || "—");
		}
		if (includeBrregColumn) {
			row.push(BRREG_LABELS[voter.osloVerificationStatus] || voter.osloVerificationStatus);
		}
		if (includeVoteStatusColumn) {
			row.push(voter.hasVoted ? "Voted" : "Not Voted");
		}
		if (includeSignatureColumn) {
			row.push("");
		}
		return row;
	});

	const voteColIdx = includeVoteStatusColumn
		? 4 + (includeContactInfo ? 2 : 0) + (includeBrregColumn ? 1 : 0)
		: -1;
	const sigColIdx = includeSignatureColumn
		? 4 + (includeContactInfo ? 2 : 0) + (includeBrregColumn ? 1 : 0) + (includeVoteStatusColumn ? 1 : 0)
		: -1;

	const columnStyles: Record<number, { cellWidth?: number; halign?: "left" | "center" | "right" }> = {
		0: { cellWidth: 10, halign: "center" },
		1: { cellWidth: 36 },
		3: { cellWidth: 22 },
	};
	if (sigColIdx !== -1) {
		columnStyles[sigColIdx] = { cellWidth: 38 };
	}

	autoTable(doc, {
		startY: boxY + boxH + 5,
		head: [headRow],
		body: bodyRows,
		theme: "grid",
		margin: { left: margin, right: margin, bottom: 16 },
		styles: {
			font: "helvetica",
			fontSize: 8.5,
			cellPadding: 2.8,
			textColor: [28, 25, 23],
			lineColor: [231, 229, 228],
			lineWidth: 0.2,
			valign: "middle",
		},
		headStyles: {
			fillColor: [204, 0, 0],
			textColor: [255, 255, 255],
			fontStyle: "bold",
			fontSize: 8.5,
		},
		alternateRowStyles: {
			fillColor: [250, 250, 249],
		},
		columnStyles,
		didParseCell(data) {
			if (data.section === "body" && data.column.index === voteColIdx) {
				if (data.cell.raw === "Voted") {
					data.cell.styles.textColor = [21, 128, 61];
					data.cell.styles.fontStyle = "bold";
				} else {
					data.cell.styles.textColor = [120, 113, 108];
				}
			}
		},
	});

	// Repeating page footer with accurate page numbers
	const totalPages = doc.getNumberOfPages();
	for (let page = 1; page <= totalPages; page++) {
		doc.setPage(page);
		doc.setDrawColor(231, 229, 228);
		doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
		doc.setFont("helvetica", "normal");
		doc.setFontSize(8);
		doc.setTextColor(120, 113, 108);
		doc.text(
			"Pashupatinath Norway Temple · Official Voters List (Confidential)",
			margin,
			pageHeight - 7.5
		);
		doc.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
			align: "right",
		});
	}

	const safeSlug = electionTitle
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	const dateStamp = new Date().toISOString().split("T")[0];
	doc.save(`voters-list-${safeSlug || "election"}-${dateStamp}.pdf`);
}
