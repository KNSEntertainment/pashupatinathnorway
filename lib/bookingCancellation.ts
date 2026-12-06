import { SignJWT, jwtVerify } from "jose";
import { extractNorwegianPhoneDigits, formatNorwegianPhoneNumber } from "@/lib/phone";

export type CancellationTier = "before_48h" | "emergency_24h" | "under_24h_no_refund";

export interface CancellationPolicyCalculation {
	hoursUntilStart: number;
	tier: CancellationTier;
	feePercent: number;
	refundPercent: number;
	feeAmountNOK: number;
	refundAmountNOK: number;
	requiresEmergencyConfirmation: boolean;
}

function getJwtSecret(): Uint8Array {
	const secret = process.env.NEXTAUTH_SECRET || process.env.ENCRYPTION_KEY || "fallback-booking-cancel-secret";
	return new TextEncoder().encode(secret);
}

/**
 * Normalizes a phone number into comparable digits (8-digit Norwegian or digits-only fallback).
 */
export function normalizePhoneForMatch(phone: string): string {
	const noDigits = extractNorwegianPhoneDigits(phone);
	if (noDigits) return noDigits;
	return (phone || "").replace(/\D/g, "");
}

/**
 * Checks whether a stored booking phone matches the user's verified phone.
 */
export function phonesMatch(storedPhone: string | undefined, inputPhone: string): boolean {
	if (!storedPhone || !inputPhone) return false;
	const a = normalizePhoneForMatch(storedPhone);
	const b = normalizePhoneForMatch(inputPhone);
	return Boolean(a && b && a === b);
}

/**
 * Converts a YYYY-MM-DD date and HH:MM time in Europe/Oslo timezone to a UTC timestamp (ms).
 */
export function getOsloStartTimestampMs(dateStr: string, timeSlotLabel: string): number {
	const timeMatch = (timeSlotLabel || "").match(/(\d{1,2}):(\d{2})/);
	const hour = timeMatch ? Number(timeMatch[1]) : 9;
	const minute = timeMatch ? Number(timeMatch[2]) : 0;

	const [year, month, day] = dateStr.split("-").map(Number);
	if (!year || !month || !day) {
		return Date.now();
	}

	// Start with a UTC guess and adjust by the Europe/Oslo wall-clock offset
	const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
	const formatter = new Intl.DateTimeFormat("en-US", {
		timeZone: "Europe/Oslo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	});

	const parts = formatter.formatToParts(new Date(utcGuess));
	const partVal = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
	const osloAsUtc = Date.UTC(
		partVal("year"),
		partVal("month") - 1,
		partVal("day"),
		partVal("hour") === 24 ? 0 : partVal("hour"),
		partVal("minute"),
		partVal("second")
	);

	const offsetMs = osloAsUtc - utcGuess;
	return utcGuess - offsetMs;
}

/**
 * Applies Pashupatinath Norway Temple's 3-tier booking cancellation policy:
 * - >= 48 hours before start: 25% admin fee, 75% refund
 * - 24 to < 48 hours (emergency situation): 50% charge, 50% refund
 * - < 24 hours / no-show on the day: 100% charge, 0% refund
 */
export function calculateCancellationPolicy(params: {
	date: string;
	timeSlotLabel: string;
	totalNOK: number;
	nowMs?: number;
}): CancellationPolicyCalculation {
	const now = params.nowMs ?? Date.now();
	const startMs = getOsloStartTimestampMs(params.date, params.timeSlotLabel);
	const hoursUntilStart = (startMs - now) / (1000 * 60 * 60);
	const total = Math.max(0, Number(params.totalNOK || 0));

	if (hoursUntilStart >= 48) {
		const feeAmountNOK = Math.round(total * 0.25);
		const refundAmountNOK = Math.max(0, total - feeAmountNOK);
		return {
			hoursUntilStart,
			tier: "before_48h",
			feePercent: 25,
			refundPercent: 75,
			feeAmountNOK,
			refundAmountNOK,
			requiresEmergencyConfirmation: false,
		};
	}

	if (hoursUntilStart >= 24) {
		const feeAmountNOK = Math.round(total * 0.5);
		const refundAmountNOK = Math.max(0, total - feeAmountNOK);
		return {
			hoursUntilStart,
			tier: "emergency_24h",
			feePercent: 50,
			refundPercent: 50,
			feeAmountNOK,
			refundAmountNOK,
			requiresEmergencyConfirmation: true,
		};
	}

	return {
		hoursUntilStart,
		tier: "under_24h_no_refund",
		feePercent: 100,
		refundPercent: 0,
		feeAmountNOK: total,
		refundAmountNOK: 0,
		requiresEmergencyConfirmation: false,
	};
}

export async function signCancellationToken(payload: {
	email: string;
	phone: string;
}): Promise<string> {
	const formattedPhone = formatNorwegianPhoneNumber(payload.phone);
	return await new SignJWT({
		purpose: "booking_cancel",
		email: payload.email.toLowerCase().trim(),
		phone: formattedPhone,
	})
		.setProtectedHeader({ alg: "HS256" })
		.setIssuedAt()
		.setExpirationTime("20m")
		.sign(getJwtSecret());
}

export async function verifyCancellationToken(token: string): Promise<{
	email: string;
	phone: string;
} | null> {
	try {
		const { payload } = await jwtVerify(token, getJwtSecret());
		if (payload.purpose !== "booking_cancel") return null;
		if (typeof payload.email !== "string" || typeof payload.phone !== "string") return null;
		return { email: payload.email, phone: payload.phone };
	} catch {
		return null;
	}
}
