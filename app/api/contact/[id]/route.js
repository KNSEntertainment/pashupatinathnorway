import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Message from "@/models/Message.Model";
import { requireCommunicationAccess } from "@/lib/apiAuth";

export async function DELETE(request, context) {
	try {
		const auth = await requireCommunicationAccess();
		if (auth.response) return auth.response;

		const { id } = await context.params;
		if (!id || !mongoose.Types.ObjectId.isValid(id)) {
			return NextResponse.json({ error: "Valid message ID is required." }, { status: 400 });
		}

		await connectDB();
		const deleted = await Message.findByIdAndDelete(id);
		if (!deleted) {
			return NextResponse.json({ error: "Message not found." }, { status: 404 });
		}

		return NextResponse.json({ success: true, message: "Message deleted successfully." }, { status: 200 });
	} catch (error) {
		console.error("Error deleting contact message:", error);
		return NextResponse.json({ error: "Failed to delete contact message." }, { status: 500 });
	}
}
