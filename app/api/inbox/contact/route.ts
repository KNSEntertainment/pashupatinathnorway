import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireInboxAccess } from "@/lib/apiAuth";
import connectDB from "@/lib/mongodb";
import Message from "@/models/Message.Model";

function buildRecipientFilter(email: string) {
	const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	// Include legacy messages without recipientEmail only for post@nepalihindu.no
	if (email === "post@nepalihindu.no") {
		return {
			$or: [
				{ recipientEmail: { $regex: new RegExp(`^${escaped}$`, "i") } },
				{ recipientEmail: { $exists: false } },
				{ recipientEmail: null },
				{ recipientEmail: "" },
			],
		};
	}
	return { recipientEmail: { $regex: new RegExp(`^${escaped}$`, "i") } };
}

export async function GET(req: NextRequest) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const { searchParams } = new URL(req.url);
		const search = (searchParams.get("search") || "").trim();

		const baseFilter = buildRecipientFilter(auth.email);
		const queryFilter = search
			? {
					$and: [
						baseFilter,
						{
							$or: [
								{ name: { $regex: search, $options: "i" } },
								{ email: { $regex: search, $options: "i" } },
								{ message: { $regex: search, $options: "i" } },
							],
						},
					],
				}
			: baseFilter;

		const [messages, unreadCount] = await Promise.all([
			Message.find(queryFilter).sort({ createdAt: -1 }).lean(),
			Message.countDocuments({
				$and: [baseFilter, { isRead: { $ne: true } }],
			}),
		]);

		return NextResponse.json(
			{
				email: auth.email,
				messages,
				unreadCount,
			},
			{ status: 200 },
		);
	} catch (error) {
		console.error("Error fetching contact inbox messages:", error);
		return NextResponse.json({ error: "Failed to fetch contact form messages." }, { status: 500 });
	}
}

export async function PATCH(req: NextRequest) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const body = await req.json();
		const id = typeof body?.id === "string" ? body.id : "";
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid message ID is required." }, { status: 400 });
		}

		await connectDB();
		const baseFilter = buildRecipientFilter(auth.email);
		const isRead = Boolean(body?.isRead);

		const updated = await Message.findOneAndUpdate(
			{ $and: [{ _id: id }, baseFilter] },
			{ isRead },
			{ new: true },
		).lean();

		if (!updated) {
			return NextResponse.json({ error: "Message not found." }, { status: 404 });
		}

		return NextResponse.json({ success: true, message: updated }, { status: 200 });
	} catch (error) {
		console.error("Error updating contact message:", error);
		return NextResponse.json({ error: "Failed to update message." }, { status: 500 });
	}
}

export async function DELETE(req: NextRequest) {
	try {
		const auth = await requireInboxAccess();
		if (auth.response) return auth.response;

		const { searchParams } = new URL(req.url);
		const id = searchParams.get("id") || "";
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid message ID is required." }, { status: 400 });
		}

		await connectDB();
		const baseFilter = buildRecipientFilter(auth.email);
		const deleted = await Message.findOneAndDelete({
			$and: [{ _id: id }, baseFilter],
		});

		if (!deleted) {
			return NextResponse.json({ error: "Message not found." }, { status: 404 });
		}

		return NextResponse.json({ success: true }, { status: 200 });
	} catch (error) {
		console.error("Error deleting contact message:", error);
		return NextResponse.json({ error: "Failed to delete message." }, { status: 500 });
	}
}
