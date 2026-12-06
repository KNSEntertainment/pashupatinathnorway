#!/usr/bin/env node

/**
 * One-time / idempotent migration script to convert existing under-16 non-blocked members
 * (e.g., legacy General/pending records) into membershipType: "Children", membershipStatus: "approved".
 *
 * Usage:
 *   node scripts/migrate-children-membership.js          # dry-run (default)
 *   node scripts/migrate-children-membership.js --apply  # apply changes to MongoDB
 */

const path = require("path");
const { MongoClient } = require("mongodb");

require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const ADULT_MINIMUM_AGE = 16;

function calculateAgeFromPersonalNumber(personalNumber, referenceDate = new Date()) {
	if (!personalNumber || !/^\d{11}$/.test(personalNumber)) return null;

	const rawDay = parseInt(personalNumber.substring(0, 2), 10);
	const day = rawDay > 40 && rawDay <= 71 ? rawDay - 40 : rawDay;
	const month = parseInt(personalNumber.substring(2, 4), 10);
	const yearShort = parseInt(personalNumber.substring(4, 6), 10);
	const individualNumber = parseInt(personalNumber.substring(6, 9), 10);

	if (day < 1 || day > 31 || month < 1 || month > 12) return null;
	if (month === 2 && day > 29) return null;
	if ([4, 6, 9, 11].includes(month) && day > 30) return null;

	const currentYear = referenceDate.getFullYear();
	const currentYearShort = currentYear % 100;

	let fullYear;
	if (yearShort === 0) {
		fullYear = 2000;
	} else if (individualNumber >= 500 && individualNumber <= 999 && yearShort <= 39) {
		fullYear = 2000 + yearShort;
	} else if (yearShort <= currentYearShort && currentYear - (1900 + yearShort) > 100) {
		fullYear = 2000 + yearShort;
	} else {
		fullYear = 1900 + yearShort;
	}

	if (fullYear > currentYear) fullYear -= 100;

	const birthDate = new Date(fullYear, month - 1, day);
	if (
		isNaN(birthDate.getTime()) ||
		birthDate.getFullYear() !== fullYear ||
		birthDate.getMonth() !== month - 1 ||
		birthDate.getDate() !== day
	) {
		return null;
	}

	let age = referenceDate.getFullYear() - birthDate.getFullYear();
	const monthDiff = referenceDate.getMonth() - birthDate.getMonth();
	if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < birthDate.getDate())) {
		age--;
	}

	if (age < 0 || age > 125) return null;
	return age;
}

async function main() {
	const apply = process.argv.includes("--apply");
	const uri = process.env.MONGODB_URI;

	if (!uri) {
		console.error("❌ MONGODB_URI is not set in .env.local or .env");
		process.exit(1);
	}

	const client = new MongoClient(uri);
	try {
		await client.connect();
		const db = client.db();
		const collection = db.collection("memberships");

		const candidates = await collection
			.find({
				membershipType: { $ne: "Children" },
				membershipStatus: { $ne: "blocked" },
				personalNumber: { $exists: true, $ne: "" },
			})
			.project({ _id: 1, membershipId: 1, membershipType: 1, membershipStatus: 1, personalNumber: 1 })
			.toArray();

		const toMigrate = [];
		const byCurrentTypeStatus = {};

		for (const doc of candidates) {
			const age = calculateAgeFromPersonalNumber(doc.personalNumber);
			if (age !== null && age < ADULT_MINIMUM_AGE) {
				toMigrate.push(doc._id);
				const key = `${doc.membershipType}/${doc.membershipStatus}`;
				byCurrentTypeStatus[key] = (byCurrentTypeStatus[key] || 0) + 1;
			}
		}

		console.log(`Mode: ${apply ? "APPLY" : "DRY-RUN"}`);
		console.log(`Scanned non-Children/non-blocked records: ${candidates.length}`);
		console.log(`Eligible under-${ADULT_MINIMUM_AGE} records to convert to Children/approved: ${toMigrate.length}`);
		console.log("Breakdown by current type/status:", byCurrentTypeStatus);

		if (apply && toMigrate.length > 0) {
			const res = await collection.updateMany(
				{ _id: { $in: toMigrate } },
				{
					$set: {
						membershipType: "Children",
						membershipStatus: "approved",
					},
				},
			);
			console.log(`✅ Updated ${res.modifiedCount} records to Children / approved.`);
		} else if (!apply) {
			console.log("ℹ️ Dry run complete. Re-run with --apply to write changes.");
		}
	} finally {
		await client.close();
	}
}

main().catch((err) => {
	console.error("Migration error:", err);
	process.exit(1);
});
