import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessCommunication } from "@/lib/roles";
import { Broadcast, BroadcastTracking } from "@/models/Broadcast.Model";
import connectDB from "@/lib/mongodb";
import { processBroadcastEmailChunk, getBroadcastEmailsSentToday, getNextDailyResetUTC, syncBroadcastProgress, DAILY_BROADCAST_EMAIL_LIMIT } from "@/lib/broadcastQueue";
import { getChildCategoryFromPersonalNumber } from "@/lib/membership/age";

export const maxDuration = 60;

// GET single broadcast with tracking and live quota stats
export async function GET(request, { params }) {
	try {
		await connectDB();
		const session = await getServerSession(authOptions);

		if (!session || !canAccessCommunication(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await Promise.resolve(params);

		// Sync latest progress
		await syncBroadcastProgress(id);

		const broadcast = await Broadcast.findById(id).populate("sender", "fullName email").populate("individualRecipients", "firstName lastName email");

		if (!broadcast) {
			return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
		}

		// Get tracking information (compute childCategory server-side and never expose raw personalNumber)
		const rawTracking = await BroadcastTracking.find({ broadcast: id })
			.populate("recipient", "firstName lastName email membershipType osloVerificationStatus personalNumber")
			.sort({ createdAt: -1 })
			.lean();

		const tracking = rawTracking.map((t) => {
			if (!t.recipient) return t;
			const { personalNumber, ...safeRecipient } = t.recipient;
			return {
				...t,
				recipient: {
					...safeRecipient,
					childCategory: getChildCategoryFromPersonalNumber(personalNumber),
				},
			};
		});

		// Calculate statistics
		const stats = {
			total: tracking.length,
			pending: tracking.filter((t) => t.status === "pending").length,
			sent: tracking.filter((t) => t.status === "sent").length,
			delivered: tracking.filter((t) => t.status === "delivered").length,
			read: tracking.filter((t) => t.status === "read").length,
			failed: tracking.filter((t) => t.status === "failed").length,
		};

		const sentToday = await getBroadcastEmailsSentToday();
		const remainingToday = Math.max(0, DAILY_BROADCAST_EMAIL_LIMIT - sentToday);

		return NextResponse.json({
			broadcast,
			tracking,
			stats,
			dailyQuota: {
				sentToday,
				dailyLimit: DAILY_BROADCAST_EMAIL_LIMIT,
				remainingToday,
				nextReset: getNextDailyResetUTC().toISOString(),
			},
		});
	} catch (error) {
		console.error("Error fetching broadcast:", error);
		return NextResponse.json({ error: "Failed to fetch broadcast" }, { status: 500 });
	}
}

// POST trigger next batch manually for this broadcast
export async function POST(request, { params }) {
	try {
		await connectDB();
		const session = await getServerSession(authOptions);

		if (!session || !canAccessCommunication(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await Promise.resolve(params);
		const body = await request.json().catch(() => ({}));
		const maxEmails = body.maxEmails || 20;

		const result = await processBroadcastEmailChunk({
			maxEmails,
			broadcastId: id,
		});

		await syncBroadcastProgress(id);
		const updatedBroadcast = await Broadcast.findById(id);

		return NextResponse.json({
			success: true,
			message: result.message,
			result,
			broadcast: updatedBroadcast,
		});
	} catch (error) {
		console.error("Error processing manual batch:", error);
		return NextResponse.json({ error: "Failed to process batch", details: error.message }, { status: 500 });
	}
}

// PUT update broadcast
export async function PUT(request, { params }) {
	try {
		await connectDB();
		const session = await getServerSession(authOptions);

		if (!session || !canAccessCommunication(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await Promise.resolve(params);
		const body = await request.json();
		const broadcast = await Broadcast.findById(id);

		if (!broadcast) {
			return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
		}

		// Only allow updating draft broadcasts
		if (broadcast.status !== "draft") {
			return NextResponse.json({ error: "Cannot update sent or active broadcast" }, { status: 400 });
		}

		const updatedBroadcast = await Broadcast.findByIdAndUpdate(id, { ...body, updatedAt: new Date() }, { new: true });

		return NextResponse.json({ message: "Broadcast updated successfully", broadcast: updatedBroadcast });
	} catch (error) {
		console.error("Error updating broadcast:", error);
		return NextResponse.json({ error: "Failed to update broadcast" }, { status: 500 });
	}
}

// DELETE broadcast
export async function DELETE(request, { params }) {
	try {
		await connectDB();
		const session = await getServerSession(authOptions);

		if (!session || !canAccessCommunication(session.user.role)) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await Promise.resolve(params);
		const broadcast = await Broadcast.findById(id);

		if (!broadcast) {
			return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
		}

		// Only allow deleting draft or failed broadcasts
		if (broadcast.status === "sending") {
			return NextResponse.json({ error: "Cannot delete broadcast that is currently sending" }, { status: 400 });
		}

		// Delete tracking records
		await BroadcastTracking.deleteMany({ broadcast: id });

		// Delete broadcast
		await Broadcast.findByIdAndDelete(id);

		return NextResponse.json({ message: "Broadcast deleted successfully" });
	} catch (error) {
		console.error("Error deleting broadcast:", error);
		return NextResponse.json({ error: "Failed to delete broadcast" }, { status: 500 });
	}
}
