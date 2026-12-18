import crypto from "crypto";
import type mongoose from "mongoose";
import ElectionRateLimit from "@/models/ElectionRateLimit.Model";
import ConsumedElectionToken from "@/models/ConsumedElectionToken.Model";
import type { SignedElectionTokenPayload } from "@/lib/election";

function hashRateLimitKey(rawKey: string): string {
	return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Atomically increments a rate-limit counter in MongoDB and checks whether it exceeds maxAttempts.
 * Returns { allowed: true } when within budget, or { allowed: false, retryAfterSeconds } when exceeded.
 */
export async function checkAndConsumeRateLimit(params: {
	namespace: string;
	identifier: string;
	maxAttempts: number;
	windowSeconds: number;
}): Promise<{ allowed: boolean; count: number; retryAfterSeconds: number }> {
	const key = `${params.namespace}:${hashRateLimitKey(params.identifier)}`;
	const now = new Date();
	const expiresAt = new Date(now.getTime() + params.windowSeconds * 1000);

	await ElectionRateLimit.init();

	// Delete expired entry if TTL cleanup hasn't purged it yet, then increment atomically
	await ElectionRateLimit.deleteOne({ key, expiresAt: { $lte: now } });

	let doc: { count: number; expiresAt: Date } | null = null;
	try {
		doc = await ElectionRateLimit.findOneAndUpdate(
			{ key },
			{
				$inc: { count: 1 },
				$setOnInsert: { expiresAt },
			},
			{ upsert: true, new: true }
		).lean<{ count: number; expiresAt: Date } | null>();
	} catch (err: unknown) {
		const mongoErr = err as { code?: number } | null;
		if (mongoErr?.code === 11000) {
			doc = await ElectionRateLimit.findOneAndUpdate(
				{ key },
				{ $inc: { count: 1 } },
				{ new: true }
			).lean<{ count: number; expiresAt: Date } | null>();
		} else {
			throw err;
		}
	}

	const count = doc?.count ?? 1;
	const remainingMs = doc?.expiresAt ? new Date(doc.expiresAt).getTime() - Date.now() : params.windowSeconds * 1000;
	const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));

	return {
		allowed: count <= params.maxAttempts,
		count,
		retryAfterSeconds,
	};
}

/**
 * Reads current rate-limit count without incrementing (for pre-flight lockout checks).
 */
export async function isRateLimited(params: {
	namespace: string;
	identifier: string;
	maxAttempts: number;
}): Promise<{ limited: boolean; retryAfterSeconds: number }> {
	const key = `${params.namespace}:${hashRateLimitKey(params.identifier)}`;
	const now = new Date();
	const doc = await ElectionRateLimit.findOne({ key, expiresAt: { $gt: now } }).lean<{
		count: number;
		expiresAt: Date;
	} | null>();
	if (!doc || doc.count < params.maxAttempts) {
		return { limited: false, retryAfterSeconds: 0 };
	}
	const retryAfterSeconds = Math.max(
		1,
		Math.ceil((new Date(doc.expiresAt).getTime() - Date.now()) / 1000)
	);
	return { limited: true, retryAfterSeconds };
}

/**
 * Resets a rate-limit bucket (e.g. after a successful verification).
 */
export async function clearRateLimit(namespace: string, identifier: string): Promise<void> {
	const key = `${namespace}:${hashRateLimitKey(identifier)}`;
	await ElectionRateLimit.deleteOne({ key }).catch(() => {});
}

/**
 * Atomically marks a signed verification token as consumed so it cannot be replayed.
 */
export async function consumeVerificationTokenOnce(
	verified: SignedElectionTokenPayload,
	dbSession?: mongoose.ClientSession
): Promise<boolean> {
	await ConsumedElectionToken.init();
	try {
		await ConsumedElectionToken.create(
			[
				{
					jti: verified.jti,
					electionId: verified.electionId,
					purpose: verified.purpose,
					expiresAt: new Date(verified.exp),
					consumedAt: new Date(),
				},
			],
			dbSession ? { session: dbSession } : undefined
		);
		return true;
	} catch (err: unknown) {
		const mongoErr = err as { code?: number } | null;
		if (mongoErr?.code === 11000) {
			return false;
		}
		throw err;
	}
}
