import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import { attachFestivalsToEvents } from "@/lib/attachEventFestivals";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { isDashboardStaff } from "@/lib/roles";
import { sanitizeEventForViewer } from "@/lib/eventFormat";

export const dynamic = "force-dynamic";

// OPTIONS handler for CORS preflight requests
export async function OPTIONS() {
	const headers = {
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization',
	};
	
	return NextResponse.json({}, { headers });
}

export async function GET() {
	try {
		await connectDB();
		const query = {};
		
		const [rawEvents, session] = await Promise.all([
			Event.find(query).sort({ eventdate: -1 }).lean(),
			getServerSession(authOptions),
		]);
		const eventsWithFestivals = await attachFestivalsToEvents(rawEvents);

		const isStaff = isDashboardStaff(session?.user?.role);
		const registeredEventIds = new Set();

		if (!isStaff && (session?.user?.email || session?.user?.id)) {
			const matchConditions = [];
			if (session.user.email) {
				const email = String(session.user.email).trim();
				const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
				matchConditions.push({ email: new RegExp(`^${escaped}$`, "i") });
			}
			if (session.user.id && mongoose.Types.ObjectId.isValid(session.user.id)) {
				matchConditions.push({ userId: new mongoose.Types.ObjectId(session.user.id) });
			}
			if (matchConditions.length > 0) {
				const regs = await EventRegistration.find({
					registrationStatus: "registered",
					$or: matchConditions,
				})
					.select("eventId")
					.lean();
				for (const reg of regs) {
					if (reg.eventId) registeredEventIds.add(String(reg.eventId));
				}
			}
		}

		const events = eventsWithFestivals.map((event) =>
			sanitizeEventForViewer(event, {
				canViewPaidLink: isStaff || registeredEventIds.has(String(event._id)),
			}),
		);
		
		// Add CORS headers
		const headers = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization',
		};
		
		return NextResponse.json({ success: true, events }, { 
			status: 200,
			headers 
		});
	} catch (error) {
		console.error("Error fetching events:", error);
		
		// Add CORS headers to error response
		const headers = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization',
		};
		
		return NextResponse.json({ success: false, error: error.message }, { 
			status: 500,
			headers 
		});
	}
}
