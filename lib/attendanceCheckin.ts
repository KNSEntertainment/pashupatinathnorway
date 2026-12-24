import mongoose from "mongoose";
import Attendance from "@/models/Attendance.Model";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import Membership from "@/models/Membership.Model";
import {
	normalizeEmailKey,
	normalizePhoneKey,
	parseScannedQrPayload,
	verifyCheckInToken,
} from "@/lib/eventPass";

let indexesEnsured = false;

export type AttendanceMode = "in_person" | "online";
export type CheckInSource =
	| "event_pass_qr"
	| "member_card_qr"
	| "manual_search"
	| "registration_manual"
	| "walk_in_guest"
	| "self_qr_checkin"
	| "online_join";

/**
 * Ensures legacy non-partial { eventId, memberId } unique index is replaced by
 * the partial unique indexes on Attendance so multiple guest check-ins succeed.
 */
export async function ensureAttendanceIndexes(): Promise<void> {
	if (indexesEnsured) return;
	try {
		const existingIndexes = await Attendance.collection.indexes();
		const legacyMemberIdx = existingIndexes.find(
			(idx) => idx.name === "eventId_1_memberId_1" && !idx.partialFilterExpression
		);
		if (legacyMemberIdx) {
			await Attendance.collection.dropIndex("eventId_1_memberId_1");
		}
		await Attendance.syncIndexes();
		indexesEnsured = true;
	} catch (err) {
		console.warn("ensureAttendanceIndexes warning:", err);
	}
}

export interface CheckInActor {
	markedBy: string;
	scannerName?: string;
	scannerRole?: string;
	notes?: string;
}

export interface CheckInResult {
	ok: boolean;
	status: number;
	payload: Record<string, unknown>;
}

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPhoneRegex(phoneKey: string): RegExp {
	const coreDigits = phoneKey.startsWith("+47") ? phoneKey.slice(3) : phoneKey;
	const flexible = coreDigits.split("").map(escapeRegex).join("[\\s\\-\\(\\)]*");
	return new RegExp(`(?:\\+?47[\\s\\-\\(\\)]*|0047[\\s\\-\\(\\)]*)?${flexible}$`);
}

function getMemberFullName(member: {
	firstName?: string;
	middleName?: string;
	lastName?: string;
	fullName?: string;
}): string {
	if (member.fullName && member.fullName.trim()) return member.fullName.trim();
	return [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ").trim();
}

function duplicateConflictResult(existing: {
	memberName?: string;
	memberEmail?: string;
	memberPhone?: string;
	checkInTime?: Date;
	attendanceMode?: string;
	attendeeCount?: number;
}): CheckInResult {
	return {
		ok: false,
		status: 409,
		payload: {
			error: "Attendance already marked",
			alreadyMarked: true,
			checkInTime: existing.checkInTime,
			attendanceMode: existing.attendanceMode || "in_person",
			member: {
				fullName: existing.memberName,
				email: existing.memberEmail,
				phone: existing.memberPhone,
				attendeeCount: existing.attendeeCount || 1,
			},
		},
	};
}

function isDuplicateKeyError(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		(error as { code?: number }).code === 11000
	);
}

/**
 * Checks if an attendee is already checked in for an event using any unique key:
 * registrationRef, memberId, normalizedEmail, or normalizedPhone.
 */
export async function findExistingAttendance(
	eventObjectId: mongoose.Types.ObjectId,
	identifiers: {
		registrationRef?: mongoose.Types.ObjectId | string | null;
		memberId?: mongoose.Types.ObjectId | string | null;
		email?: string | null;
		phone?: string | null;
	}
) {
	const orClauses: Record<string, unknown>[] = [];

	if (identifiers.registrationRef && mongoose.Types.ObjectId.isValid(String(identifiers.registrationRef))) {
		orClauses.push({ registrationRef: new mongoose.Types.ObjectId(String(identifiers.registrationRef)) });
	}
	if (identifiers.memberId && mongoose.Types.ObjectId.isValid(String(identifiers.memberId))) {
		orClauses.push({ memberId: new mongoose.Types.ObjectId(String(identifiers.memberId)) });
	}

	const normEmail = normalizeEmailKey(identifiers.email);
	if (normEmail) {
		orClauses.push({ normalizedEmail: normEmail });
		orClauses.push({ memberEmail: new RegExp(`^${escapeRegex(normEmail)}$`, "i") });
	}

	const normPhone = normalizePhoneKey(identifiers.phone);
	if (normPhone) {
		orClauses.push({ normalizedPhone: normPhone });
	}

	if (orClauses.length === 0) return null;

	return Attendance.findOne({
		eventId: eventObjectId,
		$or: orClauses,
	});
}

async function findMatchingMemberByContact(input: { email?: string | null; phone?: string | null }) {
	const normEmail = normalizeEmailKey(input.email);
	const normPhone = normalizePhoneKey(input.phone);
	const orClauses: Record<string, unknown>[] = [];

	if (normEmail) {
		orClauses.push({ email: new RegExp(`^${escapeRegex(normEmail)}$`, "i") });
	}
	if (normPhone) {
		orClauses.push({ phone: buildPhoneRegex(normPhone) });
	}

	if (orClauses.length === 0) return null;

	return Membership.findOne({
		membershipStatus: "approved",
		$or: orClauses,
	}).select("_id firstName middleName lastName fullName email phone city membershipId membershipStatus createdAt");
}

async function findMatchingRegistrationForContact(
	eventObjectId: mongoose.Types.ObjectId,
	input: {
		memberId?: mongoose.Types.ObjectId | string | null;
		membershipId?: string | null;
		email?: string | null;
		phone?: string | null;
	}
) {
	const orClauses: Record<string, unknown>[] = [];

	if (input.memberId && mongoose.Types.ObjectId.isValid(String(input.memberId))) {
		orClauses.push({ membershipRef: new mongoose.Types.ObjectId(String(input.memberId)) });
	}
	if (input.membershipId && !input.membershipId.startsWith("GUEST_")) {
		orClauses.push({ membershipId: input.membershipId });
	}
	const normEmail = normalizeEmailKey(input.email);
	if (normEmail) {
		orClauses.push({ email: new RegExp(`^${escapeRegex(normEmail)}$`, "i") });
	}
	const normPhone = normalizePhoneKey(input.phone);
	if (normPhone) {
		orClauses.push({ phone: buildPhoneRegex(normPhone) });
	}

	if (orClauses.length === 0) return null;

	return EventRegistration.findOne({
		eventId: eventObjectId,
		registrationStatus: "registered",
		$or: orClauses,
	})
		.populate("eventId", "eventname")
		.populate("membershipRef", "firstName middleName lastName fullName email phone city membershipId membershipStatus createdAt");
}

async function resolveMemberSafe(identifier: {
	memberObjectId?: string;
	membershipId?: string;
	personalNumber?: string;
}) {
	if (identifier.memberObjectId && mongoose.Types.ObjectId.isValid(identifier.memberObjectId)) {
		const byId = await Membership.findById(identifier.memberObjectId);
		if (byId) return byId;
	}

	if (identifier.membershipId) {
		const byMembershipId = await Membership.findOne({ membershipId: identifier.membershipId });
		if (byMembershipId) return byMembershipId;

		// Support legacy 6-char _id suffix fallback generated by MemberIDCard when membershipId was absent
		if (/^[0-9a-fA-F]{6}$/.test(identifier.membershipId)) {
			const suffix = identifier.membershipId.toLowerCase();
			const candidates = await Membership.find({ membershipStatus: "approved" }).select(
				"_id firstName middleName lastName email phone city membershipId membershipStatus createdAt"
			);
			const match = candidates.find((m) => m._id.toString().slice(-6).toLowerCase() === suffix);
			if (match) return match;
		}
	}

	if (identifier.personalNumber) {
		const byPersonalNumber = await Membership.findOne({ personalNumber: identifier.personalNumber });
		if (byPersonalNumber) return byPersonalNumber;
	}

	return null;
}

async function getCurrentHeadcount(
	eventObjectId: mongoose.Types.ObjectId,
	mode?: AttendanceMode
): Promise<number> {
	const match: Record<string, unknown> = { eventId: eventObjectId };
	if (mode === "in_person") {
		match.attendanceMode = { $ne: "online" };
	} else if (mode === "online") {
		match.attendanceMode = "online";
	}
	const agg = await Attendance.aggregate([
		{ $match: match },
		{ $group: { _id: null, total: { $sum: { $ifNull: ["$attendeeCount", 1] } } } },
	]);
	return agg[0]?.total || 0;
}

export async function performEventCheckIn(
	input: {
		eventId: string;
		qrData?: string;
		registrationId?: string;
		memberId?: string;
		membershipId?: string;
		personalNumber?: string;
		attendanceMode?: AttendanceMode;
		checkInSourceOverride?: CheckInSource;
		allowAlreadyCheckedInForOnline?: boolean;
	},
	actor: CheckInActor
): Promise<CheckInResult> {
	if (!input.eventId || !mongoose.Types.ObjectId.isValid(input.eventId)) {
		return { ok: false, status: 400, payload: { error: "Valid Event ID is required." } };
	}

	const eventObjectId = new mongoose.Types.ObjectId(input.eventId);
	const event = await Event.findById(eventObjectId);
	if (!event) {
		return { ok: false, status: 404, payload: { error: "Event not found." } };
	}

	const attendanceMode: AttendanceMode = input.attendanceMode === "online" ? "online" : "in_person";

	// For in-person check-ins, require attendance tracking to be enabled and active.
	// Online joins can proceed even if door check-in isn't toggled on yet.
	if (attendanceMode === "in_person") {
		if (!event.enableAttendance) {
			return { ok: false, status: 400, payload: { error: "Attendance tracking is not enabled for this event." } };
		}
		if (event.attendanceStatus !== "active") {
			return { ok: false, status: 400, payload: { error: "Attendance is not currently active for this event." } };
		}
	}

	await ensureAttendanceIndexes();

	// Determine check-in mode
	let mode: "registration" | "member" = "member";
	let checkInSource: CheckInSource = input.checkInSourceOverride || "manual_search";
	let registrationDoc = null;
	let memberDoc = null;

	if (input.qrData) {
		const parsed = parseScannedQrPayload(input.qrData);
		if (parsed.kind === "invalid") {
			return { ok: false, status: 400, payload: { error: parsed.reason } };
		}

		if (parsed.kind === "event_pass" || parsed.kind === "event_pass_legacy") {
			mode = "registration";
			checkInSource = input.checkInSourceOverride || "event_pass_qr";

			if (parsed.eventId && parsed.eventId !== event._id.toString()) {
				return {
					ok: false,
					status: 400,
					payload: { error: "This QR pass belongs to a different event." },
				};
			}

			registrationDoc = await EventRegistration.findOne({ registrationId: parsed.registrationId })
				.populate("eventId", "eventname")
				.populate(
					"membershipRef",
					"firstName middleName lastName fullName email phone city membershipId membershipStatus createdAt"
				);

			if (!registrationDoc) {
				return { ok: false, status: 404, payload: { error: "Event registration not found for this QR pass." } };
			}

			if (parsed.kind === "event_pass" && registrationDoc.checkInToken) {
				if (!verifyCheckInToken(registrationDoc.checkInToken, parsed.token)) {
					return { ok: false, status: 403, payload: { error: "Invalid or tampered QR pass token." } };
				}
			}
		} else if (parsed.kind === "member_card") {
			mode = "member";
			checkInSource = input.checkInSourceOverride || "member_card_qr";
			memberDoc = await resolveMemberSafe({ membershipId: parsed.membershipId });
		} else if (parsed.kind === "member_card_legacy") {
			mode = "member";
			checkInSource = input.checkInSourceOverride || "member_card_qr";
			memberDoc = await resolveMemberSafe({ personalNumber: parsed.personalNumber });
		}
	} else if (input.registrationId) {
		mode = "registration";
		checkInSource = input.checkInSourceOverride || "registration_manual";
		const regQuery = mongoose.Types.ObjectId.isValid(input.registrationId)
			? { _id: new mongoose.Types.ObjectId(input.registrationId) }
			: { registrationId: input.registrationId };

		registrationDoc = await EventRegistration.findOne(regQuery)
			.populate("eventId", "eventname")
			.populate(
				"membershipRef",
				"firstName middleName lastName fullName email phone city membershipId membershipStatus createdAt"
			);

		if (!registrationDoc) {
			return { ok: false, status: 404, payload: { error: "Registration record not found." } };
		}
	} else {
		mode = "member";
		checkInSource = input.checkInSourceOverride || "manual_search";
		memberDoc = await resolveMemberSafe({
			memberObjectId: input.memberId,
			membershipId: input.membershipId,
			personalNumber: input.personalNumber,
		});
	}

	// Execute Registration Check-In (Members + Guests + Family count)
	if (mode === "registration" && registrationDoc) {
		const regEventId =
			typeof registrationDoc.eventId === "object" && registrationDoc.eventId !== null
				? registrationDoc.eventId._id.toString()
				: String(registrationDoc.eventId);

		if (regEventId !== event._id.toString()) {
			const otherName =
				typeof registrationDoc.eventId === "object" && registrationDoc.eventId?.eventname
					? ` (${registrationDoc.eventId.eventname})`
					: "";
			return {
				ok: false,
				status: 400,
				payload: { error: `This registration belongs to a different event${otherName}.` },
			};
		}

		if (registrationDoc.registrationStatus === "cancelled") {
			return {
				ok: false,
				status: 400,
				payload: { error: "This registration was cancelled and cannot be checked in." },
			};
		}

		// Auto-resolve member even if an approved member accidentally registered as "guest"
		let linkedMember =
			registrationDoc.membershipRef && typeof registrationDoc.membershipRef === "object"
				? registrationDoc.membershipRef
				: null;

		if (!linkedMember && registrationDoc.membershipRef) {
			linkedMember = await Membership.findById(registrationDoc.membershipRef).select(
				"_id firstName middleName lastName fullName email phone membershipId membershipStatus"
			);
		}
		if (!linkedMember) {
			linkedMember = await findMatchingMemberByContact({
				email: registrationDoc.email,
				phone: registrationDoc.phone,
			});
		}

		const linkedMemberId = linkedMember?._id || undefined;
		const resolvedEmail = registrationDoc.email || linkedMember?.email || undefined;
		const resolvedPhone = registrationDoc.phone || linkedMember?.phone || undefined;
		const normalizedEmail = normalizeEmailKey(resolvedEmail);
		const normalizedPhone = normalizePhoneKey(resolvedPhone);

		const existing = await findExistingAttendance(eventObjectId, {
			registrationRef: registrationDoc._id,
			memberId: linkedMemberId,
			email: normalizedEmail,
			phone: normalizedPhone,
		});

		if (existing) {
			if (input.allowAlreadyCheckedInForOnline && attendanceMode === "online") {
				return {
					ok: true,
					status: 200,
					payload: {
						success: true,
						alreadyCheckedIn: true,
						message: "Attendance already marked",
						attendance: {
							id: existing._id,
							memberName: existing.memberName,
							attendeeType: existing.attendeeType,
							attendeeCount: existing.attendeeCount,
							attendanceMode: existing.attendanceMode || "in_person",
							checkInTime: existing.checkInTime,
							eventName: event.eventname,
						},
						member: {
							fullName: existing.memberName,
							email: existing.memberEmail,
							phone: existing.memberPhone,
							attendeeCount: existing.attendeeCount || 1,
						},
					},
				};
			}
			return duplicateConflictResult(existing);
		}

		const partyCount = Math.max(1, Number(registrationDoc.attendeeCount) || 1);
		if (event.maxAttendees && attendanceMode === "in_person") {
			const currentHeadcount = await getCurrentHeadcount(eventObjectId, "in_person");
			if (currentHeadcount + partyCount > event.maxAttendees) {
				return {
					ok: false,
					status: 400,
					payload: { error: "Event has reached maximum in-person capacity." },
				};
			}
		}

		const resolvedType: "member" | "guest" =
			registrationDoc.registrationType === "member" || Boolean(linkedMemberId) ? "member" : "guest";
		const resolvedMembershipId =
			resolvedType === "member"
				? linkedMember?.membershipId ||
					(registrationDoc.membershipId && !String(registrationDoc.membershipId).startsWith("GUEST_")
						? registrationDoc.membershipId
						: undefined)
				: undefined;

		try {
			const attendance = await Attendance.create({
				eventId: eventObjectId,
				memberId: linkedMemberId || undefined,
				registrationRef: registrationDoc._id,
				registrationCode: registrationDoc.registrationId || undefined,
				membershipId: resolvedMembershipId,
				attendeeType: resolvedType,
				attendeeCount: partyCount,
				attendanceMode,
				familyMembersCheckedIn: registrationDoc.selectedFamilyMembers || [],
				checkInSource,
				memberName: registrationDoc.name,
				memberEmail: resolvedEmail,
				memberPhone: resolvedPhone,
				...(normalizedEmail ? { normalizedEmail } : {}),
				...(normalizedPhone ? { normalizedPhone } : {}),
				markedBy: actor.markedBy,
				scannerName: actor.scannerName,
				scannerRole: actor.scannerRole,
				notes:
					actor.notes ||
					`${checkInSource === "event_pass_qr" ? "QR pass" : checkInSource === "online_join" ? "Online join" : "Registration"} check-in`,
			});

			await EventRegistration.findByIdAndUpdate(registrationDoc._id, {
				checkedIn: true,
				checkedInAt: attendance.checkInTime,
				checkedInBy: actor.scannerName || actor.markedBy,
			});

			return {
				ok: true,
				status: 200,
				payload: {
					success: true,
					message: "Attendance marked successfully",
					attendance: {
						id: attendance._id,
						memberName: attendance.memberName,
						attendeeType: attendance.attendeeType,
						attendeeCount: attendance.attendeeCount,
						attendanceMode: attendance.attendanceMode,
						checkInTime: attendance.checkInTime,
						eventName: event.eventname,
					},
					member: {
						memberId: linkedMemberId || registrationDoc._id,
						membershipNumber: resolvedMembershipId || registrationDoc.registrationId,
						fullName: registrationDoc.name,
						email: resolvedEmail,
						phone: resolvedPhone,
						attendeeCount: partyCount,
						registrationType: resolvedType,
					},
					event: {
						id: event._id,
						name: event.eventname,
						date: event.eventdate,
						venue: event.eventvenue,
					},
				},
			};
		} catch (err) {
			if (isDuplicateKeyError(err)) {
				const existingNow = await findExistingAttendance(eventObjectId, {
					registrationRef: registrationDoc._id,
					memberId: linkedMemberId,
					email: normalizedEmail,
					phone: normalizedPhone,
				});
				if (existingNow) {
					return duplicateConflictResult(existingNow);
				}
			}
			throw err;
		}
	}

	// Execute Member ID Card / Manual Search Check-In
	if (!memberDoc) {
		return { ok: false, status: 404, payload: { error: "Member not found." } };
	}

	if (memberDoc.membershipStatus !== "approved") {
		return { ok: false, status: 403, payload: { error: "Membership is not active." } };
	}

	// Match pre-registration by membershipRef, membershipId, email, OR phone
	const matchingReg = await findMatchingRegistrationForContact(eventObjectId, {
		memberId: memberDoc._id,
		membershipId: memberDoc.membershipId,
		email: memberDoc.email,
		phone: memberDoc.phone,
	});

	const normalizedEmail = normalizeEmailKey(memberDoc.email || matchingReg?.email);
	const normalizedPhone = normalizePhoneKey(memberDoc.phone || matchingReg?.phone);

	const existingAttendance = await findExistingAttendance(eventObjectId, {
		memberId: memberDoc._id,
		registrationRef: matchingReg?._id,
		email: normalizedEmail,
		phone: normalizedPhone,
	});

	if (existingAttendance) {
		if (input.allowAlreadyCheckedInForOnline && attendanceMode === "online") {
			return {
				ok: true,
				status: 200,
				payload: {
					success: true,
					alreadyCheckedIn: true,
					message: "Attendance already marked",
					attendance: {
						id: existingAttendance._id,
						memberName: existingAttendance.memberName,
						attendeeType: existingAttendance.attendeeType,
						attendeeCount: existingAttendance.attendeeCount,
						attendanceMode: existingAttendance.attendanceMode || "in_person",
						checkInTime: existingAttendance.checkInTime,
						eventName: event.eventname,
					},
					member: {
						fullName: existingAttendance.memberName,
						email: existingAttendance.memberEmail,
						phone: existingAttendance.memberPhone,
						attendeeCount: existingAttendance.attendeeCount || 1,
					},
				},
			};
		}
		return duplicateConflictResult(existingAttendance);
	}

	const partyCount = matchingReg ? Math.max(1, Number(matchingReg.attendeeCount) || 1) : 1;

	if (event.maxAttendees && attendanceMode === "in_person") {
		const currentHeadcount = await getCurrentHeadcount(eventObjectId, "in_person");
		if (currentHeadcount + partyCount > event.maxAttendees) {
			return { ok: false, status: 400, payload: { error: "Event has reached maximum in-person capacity." } };
		}
	}

	const fullName = getMemberFullName(memberDoc);

	try {
		const attendance = await Attendance.create({
			eventId: eventObjectId,
			memberId: memberDoc._id,
			registrationRef: matchingReg?._id || undefined,
			registrationCode: matchingReg?.registrationId || undefined,
			membershipId: memberDoc.membershipId || undefined,
			attendeeType: "member",
			attendeeCount: partyCount,
			attendanceMode,
			familyMembersCheckedIn: matchingReg?.selectedFamilyMembers || [],
			checkInSource,
			memberName: fullName,
			memberEmail: memberDoc.email || undefined,
			memberPhone: memberDoc.phone || undefined,
			...(normalizedEmail ? { normalizedEmail } : {}),
			...(normalizedPhone ? { normalizedPhone } : {}),
			markedBy: actor.markedBy,
			scannerName: actor.scannerName,
			scannerRole: actor.scannerRole,
			notes: actor.notes || "",
		});

		if (matchingReg) {
			await EventRegistration.findByIdAndUpdate(matchingReg._id, {
				checkedIn: true,
				checkedInAt: attendance.checkInTime,
				checkedInBy: actor.scannerName || actor.markedBy,
			});
		}

		const issuedDate = new Date(memberDoc.createdAt);

		return {
			ok: true,
			status: 200,
			payload: {
				success: true,
				message: "Attendance marked successfully",
				attendance: {
					id: attendance._id,
					memberName: attendance.memberName,
					attendeeType: "member",
					attendeeCount: partyCount,
					attendanceMode,
					checkInTime: attendance.checkInTime,
					eventName: event.eventname,
				},
				member: {
					memberId: memberDoc._id,
					membershipNumber: memberDoc.membershipId || memberDoc._id.toString().slice(-6).toUpperCase(),
					fullName,
					email: memberDoc.email,
					phone: memberDoc.phone,
					city: memberDoc.city,
					membershipStatus: memberDoc.membershipStatus,
					issuedDate: issuedDate.toISOString().split("T")[0],
					photoUrl: memberDoc.profilePhoto || null,
					attendeeCount: partyCount,
				},
				event: {
					id: event._id,
					name: event.eventname,
					date: event.eventdate,
					venue: event.eventvenue,
				},
			},
		};
	} catch (err) {
		if (isDuplicateKeyError(err)) {
			const existingNow = await findExistingAttendance(eventObjectId, {
				memberId: memberDoc._id,
				registrationRef: matchingReg?._id,
				email: normalizedEmail,
				phone: normalizedPhone,
			});
			if (existingNow) {
				return duplicateConflictResult(existingNow);
			}
		}
		throw err;
	}
}

/**
 * Checks in a walk-in guest, venue self-check-in attendee, or unregistered online attendee.
 * Automatically links existing pre-registrations or approved memberships matching email/phone
 * and guarantees uniqueness per event.
 */
export async function performWalkInGuestCheckIn(
	input: {
		eventId: string;
		name: string;
		phone?: string;
		email?: string;
		attendeeCount?: number;
		attendanceMode?: AttendanceMode;
		checkInSource: "walk_in_guest" | "self_qr_checkin" | "online_join";
		allowAlreadyCheckedInForOnline?: boolean;
		bypassActiveCheck?: boolean;
	},
	actor: CheckInActor
): Promise<CheckInResult> {
	if (!input.eventId || !mongoose.Types.ObjectId.isValid(input.eventId)) {
		return { ok: false, status: 400, payload: { error: "Valid Event ID is required." } };
	}

	const cleanName = (input.name || "").trim();
	if (!cleanName || cleanName.length < 2) {
		return { ok: false, status: 400, payload: { error: "Please enter a valid full name." } };
	}

	const rawPhone = (input.phone || "").trim();
	const rawEmail = (input.email || "").trim();
	const normalizedPhone = normalizePhoneKey(rawPhone);
	const normalizedEmail = normalizeEmailKey(rawEmail);

	if (input.checkInSource === "online_join") {
		if (!normalizedEmail && !normalizedPhone) {
			return {
				ok: false,
				status: 400,
				payload: { error: "Please enter a valid phone number or email address." },
			};
		}
	} else if (!normalizedPhone) {
		return { ok: false, status: 400, payload: { error: "Please enter a valid phone number." } };
	}

	if (rawEmail && !normalizedEmail) {
		return { ok: false, status: 400, payload: { error: "Please enter a valid email address." } };
	}

	const eventObjectId = new mongoose.Types.ObjectId(input.eventId);
	const event = await Event.findById(eventObjectId);
	if (!event) {
		return { ok: false, status: 404, payload: { error: "Event not found." } };
	}

	const attendanceMode: AttendanceMode = input.attendanceMode === "online" ? "online" : "in_person";

	if (attendanceMode === "in_person" && !input.bypassActiveCheck) {
		if (!event.enableAttendance) {
			return { ok: false, status: 400, payload: { error: "Attendance tracking is not enabled for this event." } };
		}
		if (event.attendanceStatus !== "active") {
			return { ok: false, status: 400, payload: { error: "Attendance is not currently active for this event." } };
		}
	}

	await ensureAttendanceIndexes();

	// Priority 1: Check if they already have a pre-registration matching email or phone
	const matchingReg = await findMatchingRegistrationForContact(eventObjectId, {
		email: normalizedEmail,
		phone: normalizedPhone,
	});
	if (matchingReg) {
		return performEventCheckIn(
			{
				eventId: input.eventId,
				registrationId: matchingReg._id.toString(),
				attendanceMode,
				checkInSourceOverride: input.checkInSource,
				allowAlreadyCheckedInForOnline: input.allowAlreadyCheckedInForOnline,
			},
			actor
		);
	}

	// Priority 2: Check if they are an approved member matching email or phone
	const matchingMember = await findMatchingMemberByContact({
		email: normalizedEmail,
		phone: normalizedPhone,
	});
	if (matchingMember) {
		return performEventCheckIn(
			{
				eventId: input.eventId,
				memberId: matchingMember._id.toString(),
				attendanceMode,
				checkInSourceOverride: input.checkInSource,
				allowAlreadyCheckedInForOnline: input.allowAlreadyCheckedInForOnline,
			},
			actor
		);
	}

	// Priority 3: Check existing attendance by email or phone
	const existing = await findExistingAttendance(eventObjectId, {
		email: normalizedEmail,
		phone: normalizedPhone,
	});

	if (existing) {
		if (input.allowAlreadyCheckedInForOnline && attendanceMode === "online") {
			return {
				ok: true,
				status: 200,
				payload: {
					success: true,
					alreadyCheckedIn: true,
					message: "Attendance already marked",
					attendance: {
						id: existing._id,
						memberName: existing.memberName,
						attendeeType: existing.attendeeType,
						attendeeCount: existing.attendeeCount,
						attendanceMode: existing.attendanceMode || "in_person",
						checkInTime: existing.checkInTime,
						eventName: event.eventname,
					},
					member: {
						fullName: existing.memberName,
						email: existing.memberEmail,
						phone: existing.memberPhone,
						attendeeCount: existing.attendeeCount || 1,
					},
				},
			};
		}
		return duplicateConflictResult(existing);
	}

	const partyCount = Math.min(20, Math.max(1, Math.floor(Number(input.attendeeCount) || 1)));
	if (event.maxAttendees && attendanceMode === "in_person") {
		const currentHeadcount = await getCurrentHeadcount(eventObjectId, "in_person");
		if (currentHeadcount + partyCount > event.maxAttendees) {
			return { ok: false, status: 400, payload: { error: "Event has reached maximum in-person capacity." } };
		}
	}

	try {
		const attendance = await Attendance.create({
			eventId: eventObjectId,
			attendeeType: "guest",
			attendeeCount: partyCount,
			attendanceMode,
			checkInSource: input.checkInSource,
			memberName: cleanName,
			memberEmail: normalizedEmail || undefined,
			memberPhone: rawPhone || undefined,
			...(normalizedEmail ? { normalizedEmail } : {}),
			...(normalizedPhone ? { normalizedPhone } : {}),
			markedBy: actor.markedBy,
			scannerName: actor.scannerName,
			scannerRole: actor.scannerRole,
			notes:
				actor.notes ||
				(input.checkInSource === "self_qr_checkin"
					? "Self check-in via venue QR"
					: input.checkInSource === "online_join"
						? "Checked in via online join link"
						: "Walk-in guest check-in"),
		});

		return {
			ok: true,
			status: 200,
			payload: {
				success: true,
				message: "Attendance marked successfully",
				attendance: {
					id: attendance._id,
					memberName: attendance.memberName,
					attendeeType: "guest",
					attendeeCount: partyCount,
					attendanceMode,
					checkInTime: attendance.checkInTime,
					eventName: event.eventname,
				},
				member: {
					fullName: cleanName,
					email: normalizedEmail || undefined,
					phone: rawPhone || undefined,
					attendeeCount: partyCount,
					registrationType: "guest",
				},
				event: {
					id: event._id,
					name: event.eventname,
					date: event.eventdate,
					venue: event.eventvenue,
				},
			},
		};
	} catch (err) {
		if (isDuplicateKeyError(err)) {
			const existingNow = await findExistingAttendance(eventObjectId, {
				email: normalizedEmail,
				phone: normalizedPhone,
			});
			if (existingNow) {
				if (input.allowAlreadyCheckedInForOnline && attendanceMode === "online") {
					return {
						ok: true,
						status: 200,
						payload: {
							success: true,
							alreadyCheckedIn: true,
							message: "Attendance already marked",
							attendance: {
								id: existingNow._id,
								memberName: existingNow.memberName,
								attendeeType: existingNow.attendeeType,
								attendeeCount: existingNow.attendeeCount,
								attendanceMode: existingNow.attendanceMode || "in_person",
								checkInTime: existingNow.checkInTime,
								eventName: event.eventname,
							},
						},
					};
				}
				return duplicateConflictResult(existingNow);
			}
		}
		throw err;
	}
}
