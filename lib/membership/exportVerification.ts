import crypto from "crypto";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import User from "@/models/User.Model";
import Membership from "@/models/Membership.Model";
import MembershipExportGrant from "@/models/MembershipExportGrant.Model";
import AuditLog from "@/models/AuditLog.Model";
import { extractNorwegianPhoneDigits, maskPhoneNumber } from "@/lib/phone";

export const MEMBERSHIP_EXPORT_TYPES = [
	"download_members_csv",
	"download_members_excel",
	"export_flagged_members",
	"download_voters_list_pdf",
] as const;

export type MembershipExportType = (typeof MEMBERSHIP_EXPORT_TYPES)[number];

export const MEMBERSHIP_EXPORT_OTP_PURPOSE = "membership_export";
export const EXPORT_VERIFICATION_HEADER = "x-export-verification-token";
export const MIN_EXPORT_REASON_LENGTH = 10;
export const MAX_EXPORT_REASON_LENGTH = 500;
export const EXPORT_GRANT_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const EXPORT_TYPE_LABELS: Record<MembershipExportType, string> = {
	download_members_csv: "Members CSV Export",
	download_members_excel: "Members Excel Export",
	export_flagged_members: "BRREG Flagged Members Export",
	download_voters_list_pdf: "Election Voters Roll PDF",
};

export interface AdminVerificationActor {
	id: string;
	name: string;
	email: string;
	role: string;
	phone: string | null;
	phoneSource: "user" | "membership" | null;
	maskedPhone: string | null;
}

export interface ConsumedExportGrant {
	_id: string;
	userId: string;
	userEmail: string;
	exportType: MembershipExportType;
	reason: string;
	verifiedPhoneMasked: string;
	otpVerifiedAt: Date;
}

export function isValidExportType(value: unknown): value is MembershipExportType {
	return (
		typeof value === "string" &&
		(MEMBERSHIP_EXPORT_TYPES as readonly string[]).includes(value)
	);
}

export function validateExportReason(
	value: unknown,
): { ok: true; reason: string } | { ok: false; error: string } {
	if (typeof value !== "string") {
		return { ok: false, error: "Please provide a reason for downloading membership data." };
	}
	const trimmed = value.trim().replace(/\s+/g, " ");
	if (trimmed.length < MIN_EXPORT_REASON_LENGTH) {
		return {
			ok: false,
			error: `Reason must be at least ${MIN_EXPORT_REASON_LENGTH} characters explaining why you need this data.`,
		};
	}
	if (trimmed.length > MAX_EXPORT_REASON_LENGTH) {
		return {
			ok: false,
			error: `Reason must be ${MAX_EXPORT_REASON_LENGTH} characters or fewer.`,
		};
	}
	return { ok: true, reason: trimmed };
}

export function hashExportToken(rawToken: string): string {
	return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function phonesMatchNorwegianDigits(
	registeredPhone: string | null | undefined,
	inputPhone: string | null | undefined,
): boolean {
	if (!registeredPhone || !inputPhone) return false;
	const a = extractNorwegianPhoneDigits(registeredPhone);
	const b = extractNorwegianPhoneDigits(inputPhone);
	return Boolean(a && b && a === b);
}

export function getRequestMetadata(request: Request): { ipAddress: string; userAgent: string } {
	const forwarded = request.headers.get("x-forwarded-for");
	const realIp = request.headers.get("x-real-ip");
	const ipAddress =
		(forwarded ? forwarded.split(",")[0]?.trim() : null) ||
		realIp?.trim() ||
		"Unknown";
	const userAgent = request.headers.get("user-agent") || "Unknown";
	return { ipAddress, userAgent };
}

/**
 * Resolves the authenticated admin's DB record and pre-registered Norwegian mobile number
 * (checking User.phone first, then their Membership.phone by email).
 */
export async function resolveAdminVerificationActor(sessionUser: {
	id?: string;
	email?: string | null;
	fullName?: string | null;
	name?: string | null;
	role?: string | null;
}): Promise<AdminVerificationActor | null> {
	await connectDB();

	type UserDoc = {
		_id: unknown;
		fullName?: string;
		email?: string;
		role?: string;
		phone?: string;
	};

	let dbUser: UserDoc | null = null;
	if (sessionUser.id && mongoose.Types.ObjectId.isValid(sessionUser.id)) {
		dbUser = await User.findById(sessionUser.id)
			.select("_id fullName email role phone")
			.lean<UserDoc | null>();
	}
	if (!dbUser && sessionUser.email) {
		dbUser = await User.findOne({ email: sessionUser.email.trim().toLowerCase() })
			.select("_id fullName email role phone")
			.lean<UserDoc | null>();
	}

	if (!dbUser || !dbUser.email) return null;

	let registeredPhone: string | null = null;
	let phoneSource: "user" | "membership" | null = null;

	const userPhoneDigits = dbUser.phone ? extractNorwegianPhoneDigits(dbUser.phone) : null;
	if (userPhoneDigits && dbUser.phone) {
		registeredPhone = dbUser.phone;
		phoneSource = "user";
	} else {
		const emailNormalized = dbUser.email.trim().toLowerCase();
		const memberDoc =
			(await Membership.findOne({
				email: emailNormalized,
				membershipType: { $ne: "Children" },
				membershipStatus: "approved",
			})
				.select("phone")
				.lean<{ phone?: string } | null>()) ||
			(await Membership.findOne({
				email: emailNormalized,
				phone: { $exists: true, $ne: "" },
			})
				.select("phone")
				.lean<{ phone?: string } | null>());

		if (memberDoc?.phone && extractNorwegianPhoneDigits(memberDoc.phone)) {
			registeredPhone = memberDoc.phone;
			phoneSource = "membership";
		}
	}

	return {
		id: String(dbUser._id),
		name: dbUser.fullName || sessionUser.fullName || sessionUser.name || "Admin",
		email: dbUser.email,
		role: dbUser.role || sessionUser.role || "admin",
		phone: registeredPhone,
		phoneSource,
		maskedPhone: registeredPhone ? maskPhoneNumber(registeredPhone) : null,
	};
}

/**
 * Creates a single-use, short-lived, admin-bound export verification token after OTP success.
 */
export async function issueExportGrant(params: {
	actor: AdminVerificationActor;
	exportType: MembershipExportType;
	reason: string;
	ipAddress: string;
	userAgent: string;
}): Promise<{
	token: string;
	grantId: string;
	expiresAt: Date;
	maskedPhone: string;
	otpVerifiedAt: Date;
}> {
	await connectDB();

	const token = crypto.randomBytes(32).toString("base64url");
	const tokenHash = hashExportToken(token);
	const otpVerifiedAt = new Date();
	const expiresAt = new Date(otpVerifiedAt.getTime() + EXPORT_GRANT_TTL_MS);
	const verifiedPhoneMasked = params.actor.maskedPhone || "****";

	const grant = await MembershipExportGrant.create({
		tokenHash,
		userId: params.actor.id,
		userEmail: params.actor.email,
		exportType: params.exportType,
		reason: params.reason,
		verifiedPhoneMasked,
		otpVerifiedAt,
		expiresAt,
		consumedAt: null,
		ipAddress: params.ipAddress,
		userAgent: params.userAgent,
	});

	return {
		token,
		grantId: String(grant._id),
		expiresAt,
		maskedPhone: verifiedPhoneMasked,
		otpVerifiedAt,
	};
}

/**
 * Atomically consumes a single-use export grant bound to the requesting admin and export type.
 */
export async function consumeExportGrant(params: {
	token: string | null | undefined;
	userId: string;
	allowedTypes: MembershipExportType[];
}): Promise<ConsumedExportGrant | null> {
	if (!params.token || typeof params.token !== "string" || params.token.trim().length < 20) {
		return null;
	}
	if (!mongoose.Types.ObjectId.isValid(params.userId)) {
		return null;
	}

	await connectDB();

	const tokenHash = hashExportToken(params.token.trim());
	const now = new Date();

	const doc = await MembershipExportGrant.findOneAndUpdate(
		{
			tokenHash,
			userId: params.userId,
			exportType: { $in: params.allowedTypes },
			consumedAt: null,
			expiresAt: { $gt: now },
		},
		{
			$set: { consumedAt: now },
		},
		{ new: true },
	).lean<{
		_id: unknown;
		userId: unknown;
		userEmail: string;
		exportType: MembershipExportType;
		reason: string;
		verifiedPhoneMasked: string;
		otpVerifiedAt: Date;
	} | null>();

	if (!doc) return null;

	return {
		_id: String(doc._id),
		userId: String(doc.userId),
		userEmail: doc.userEmail,
		exportType: doc.exportType,
		reason: doc.reason,
		verifiedPhoneMasked: doc.verifiedPhoneMasked,
		otpVerifiedAt: doc.otpVerifiedAt,
	};
}

export async function recordExportAuditEvent(params: {
	action: string;
	actor: AdminVerificationActor;
	status: "initiated" | "completed" | "failed";
	ipAddress: string;
	userAgent: string;
	details?: Record<string, unknown>;
	errorMessage?: string;
}) {
	try {
		await connectDB();
		await AuditLog.create({
			action: params.action,
			user: {
				id: params.actor.id,
				name: params.actor.name,
				email: params.actor.email,
				role: params.actor.role,
			},
			details: params.details || {},
			ipAddress: params.ipAddress,
			userAgent: params.userAgent,
			status: params.status,
			...(params.errorMessage ? { errorMessage: params.errorMessage } : {}),
		});
	} catch (err) {
		console.error("Failed to record export audit event:", err);
	}
}
