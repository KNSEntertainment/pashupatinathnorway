import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import VideoGuide from "@/models/VideoGuide.Model";
import { requireWebContentAccess } from "@/lib/apiAuth";

export async function PATCH(request: NextRequest) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		const body = await request.json();
		const orderedIds: unknown = body?.orderedIds;

		if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
			return NextResponse.json(
				{ error: "orderedIds array is required" },
				{ status: 400 },
			);
		}

		const validIds = orderedIds.filter(
			(id): id is string => typeof id === "string" && mongoose.Types.ObjectId.isValid(id),
		);

		if (validIds.length !== orderedIds.length) {
			return NextResponse.json(
				{ error: "orderedIds contains invalid IDs" },
				{ status: 400 },
			);
		}

		await connectDB();

		await VideoGuide.bulkWrite(
			validIds.map((id, index) => ({
				updateOne: {
					filter: { _id: new mongoose.Types.ObjectId(id) },
					update: { $set: { order: index } },
				},
			})),
		);

		return NextResponse.json({ message: "Order updated successfully" });
	} catch (error) {
		console.error("Error reordering video guides:", error);
		return NextResponse.json(
			{ error: "Failed to reorder video guides" },
			{ status: 500 },
		);
	}
}
