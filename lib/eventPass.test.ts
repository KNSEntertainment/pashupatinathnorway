import assert from "node:assert/strict";
import {
	buildEventPassQrPayload,
	buildOnlineJoinPath,
	generateCheckInToken,
	generateRegistrationCode,
	generateSelfCheckInCode,
	normalizeEmailKey,
	normalizePhoneKey,
	parseScannedQrPayload,
	verifyCheckInToken,
} from "./eventPass";

export function runEventPassUnitTests(): void {
	const registrationId = generateRegistrationCode();
	const token = generateCheckInToken();

	assert.ok(registrationId.startsWith("REG_"));
	assert.equal(token.length, 32);

	// 1. Safe QR payload contains no PII and parses cleanly
	const qr = buildEventPassQrPayload({
		registrationId,
		eventId: "67a1b2c3d4e5f60011223344",
		checkInToken: token,
	});
	const parsed = parseScannedQrPayload(qr);
	assert.deepEqual(parsed, {
		kind: "event_pass",
		registrationId,
		eventId: "67a1b2c3d4e5f60011223344",
		token,
	});

	// 2. Constant-time token verification
	const tamperedToken = `${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`;
	assert.equal(verifyCheckInToken(token, token), true);
	assert.equal(verifyCheckInToken(token, tamperedToken), false);
	assert.equal(verifyCheckInToken(token, "short"), false);
	assert.equal(verifyCheckInToken(null, token), false);

	// 3. Member ID card plain string (safe membershipId, no personalNumber)
	assert.deepEqual(parseScannedQrPayload("PNT-2026-0042"), {
		kind: "member_card",
		membershipId: "PNT-2026-0042",
	});

	// 4. Member ID card JSON
	assert.deepEqual(
		parseScannedQrPayload(JSON.stringify({ type: "member_card", membershipId: "PNT-2026-0042" })),
		{ kind: "member_card", membershipId: "PNT-2026-0042" }
	);

	// 5. Legacy registration code string & legacy JSON
	assert.deepEqual(parseScannedQrPayload("REG_1700000000_ABC123"), {
		kind: "event_pass_legacy",
		registrationId: "REG_1700000000_ABC123",
	});

	// 6. Rejects URLs and empty values
	assert.equal(parseScannedQrPayload("").kind, "invalid");
	assert.equal(parseScannedQrPayload("https://example.com").kind, "invalid");
	assert.equal(parseScannedQrPayload('{"type":"event_pass"}').kind, "invalid");

	// 7. Self check-in code & normalization helpers
	const selfCode = generateSelfCheckInCode();
	assert.equal(selfCode.length, 24);
	assert.equal(normalizeEmailKey("  Sita.Sharma@Example.NO "), "sita.sharma@example.no");
	assert.equal(normalizeEmailKey(""), undefined);
	assert.equal(normalizeEmailKey("not-an-email"), undefined);
	assert.equal(normalizePhoneKey("98765432"), "+4798765432");
	assert.equal(normalizePhoneKey("+47 987 65 432"), "+4798765432");
	assert.equal(normalizePhoneKey("004798765432"), "+4798765432");
	assert.equal(normalizePhoneKey(""), undefined);
	assert.equal(normalizePhoneKey("123"), undefined);

	// 8. Tracked online join path helper
	assert.equal(buildOnlineJoinPath("en", "evt123"), "/en/events/evt123/join");
	assert.equal(
		buildOnlineJoinPath("ne", "evt123", { registrationId: "REG_1", token: "abc" }),
		"/ne/events/evt123/join?reg=REG_1&t=abc"
	);
}
