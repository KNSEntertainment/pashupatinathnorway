import { NextResponse } from "next/server";
import { sendContactEmail } from "@/lib/email";
import connectDB from "@/lib/mongodb";
import Message from "@/models/Message.Model";
import { requireCommunicationAccess } from "@/lib/apiAuth";
import {
	DEFAULT_CONTACT_RECIPIENT_EMAIL,
	getContactRecipientByEmail,
} from "@/lib/contactRecipients";

export async function GET() {
	try {
		const auth = await requireCommunicationAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const messages = await Message.find({}).sort({ createdAt: -1 }).lean();

		return NextResponse.json({ messages }, { status: 200 });
	} catch (error) {
		console.error("Error fetching contact messages:", error);
		return NextResponse.json({ error: "Failed to fetch contact messages." }, { status: 500 });
	}
}

export async function POST(req) {
	let messageSaved = false;
	let emailSent = false;
	let savedMessage = null;

	try {
		await connectDB();
		const { name, email, message, recipientEmail } = await req.json();

		if (!name || !email || !message) {
			return NextResponse.json({ error: "All fields are required." }, { status: 400 });
		}

		const trimmedName = String(name).trim();
		const trimmedEmail = String(email).trim();
		const trimmedMessage = String(message).trim();
		const requestedRecipient =
			recipientEmail === undefined || recipientEmail === null || String(recipientEmail).trim() === ""
				? DEFAULT_CONTACT_RECIPIENT_EMAIL
				: String(recipientEmail).trim();

		const recipient = getContactRecipientByEmail(requestedRecipient);
		if (!recipient) {
			return NextResponse.json({ error: "Please select a valid recipient email." }, { status: 400 });
		}

		// Validate message length
		if (trimmedMessage.length < 10) {
			return NextResponse.json({ error: "Message must be at least 10 characters long." }, { status: 400 });
		}

		// Validate name length
		if (trimmedName.length < 2) {
			return NextResponse.json({ error: "Name must be at least 2 characters long." }, { status: 400 });
		}

		// Validate email format
		const emailRegex = /^\S+@\S+\.\S+$/;
		if (!emailRegex.test(trimmedEmail)) {
			return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
		}

		// Step 1: Save message to database
		try {
			savedMessage = await Message.create({
				name: trimmedName,
				email: trimmedEmail,
				recipientEmail: recipient.email,
				message: trimmedMessage,
			});
			messageSaved = true;
		} catch (dbError) {
			console.error("Database error:", dbError);
			return NextResponse.json(
				{
					error: "Failed to save message to database.",
					messageSaved: false,
					emailSent: false,
				},
				{ status: 500 },
			);
		}

		// Step 2: Send email
		try {
			await sendContactEmail({
				name: trimmedName,
				email: trimmedEmail,
				recipientEmail: recipient.email,
				message: trimmedMessage,
			});
			emailSent = true;
		} catch (emailError) {
			console.error("Email error:", emailError);
			return NextResponse.json(
				{
					warning: "Message saved but failed to send email notification.",
					messageSaved: true,
					emailSent: false,
					messageId: savedMessage._id,
				},
				{ status: 207 }, // 207 Multi-Status
			);
		}

		// Both operations succeeded
		return NextResponse.json(
			{
				success: true,
				message: "Message sent and saved successfully.",
				messageSaved: true,
				emailSent: true,
				messageId: savedMessage._id,
			},
			{ status: 200 },
		);
	} catch (error) {
		console.error("Unexpected error:", error);
		return NextResponse.json(
			{
				error: "An unexpected error occurred.",
				messageSaved,
				emailSent,
			},
			{ status: 500 },
		);
	}
}
