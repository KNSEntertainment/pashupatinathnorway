import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Income from "@/models/Income.Model";
import mongoose from "mongoose";
import { requireFinancialsAccess } from "@/lib/apiAuth";

export async function GET(request: Request) {
	try {
		const auth = await requireFinancialsAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const { searchParams } = new URL(request.url);
		const filter = searchParams.get('filter');
		const eventId = searchParams.get('eventId');
		
		const query: Record<string, unknown> = {};
		
		if (eventId) {
			query.eventId = new mongoose.Types.ObjectId(eventId);
		}
		
		if (filter && filter !== 'all') {
			const now = new Date();
			switch (filter) {
				case '1week':
					query.date = { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) };
					break;
				case '1month':
					query.date = { $gte: new Date(now.getFullYear(), now.getMonth(), 1) };
					break;
				case '3months':
					query.date = { $gte: new Date(now.getFullYear(), now.getMonth() - 3, 1) };
					break;
				case '6months':
					query.date = { $gte: new Date(now.getFullYear(), now.getMonth() - 6, 1) };
					break;
				case '1year':
					query.date = { $gte: new Date(now.getFullYear(), 0, 1) };
					break;
			}
		}
		
		const income = await Income.find(query)
			.populate('eventId', 'eventname eventdate')
			.populate('budgetId', 'name')
			.populate('createdBy', 'name email')
			.sort({ date: -1 });
			
		return NextResponse.json(income, { status: 200 });
	} catch (error) {
		console.error("Error fetching income:", error);
		return NextResponse.json({ error: "Failed to fetch income" }, { status: 500 });
	}
}

export async function POST(request: Request) {
	try {
		const auth = await requireFinancialsAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		
		// Convert eventId to ObjectId if present
		if (body.eventId && typeof body.eventId === 'string') {
			try {
				body.eventId = new mongoose.Types.ObjectId(body.eventId);
			} catch {
				console.error("Invalid eventId ObjectId:", body.eventId);
				return NextResponse.json({ error: "Invalid eventId format" }, { status: 400 });
			}
		}
		
		// Convert budgetId string to ObjectId if present
		if (body.budgetId && typeof body.budgetId === 'string') {
			try {
				body.budgetId = new mongoose.Types.ObjectId(body.budgetId);
			} catch {
				console.error("Invalid budgetId ObjectId:", body.budgetId);
				return NextResponse.json({ error: "Invalid budgetId format" }, { status: 400 });
			}
		}
		
		// Convert createdBy to ObjectId if present
		if (body.createdBy && typeof body.createdBy === 'string') {
			try {
				body.createdBy = new mongoose.Types.ObjectId(body.createdBy);
			} catch {
				console.error("Invalid createdBy ObjectId:", body.createdBy);
				return NextResponse.json({ error: "Invalid createdBy format" }, { status: 400 });
			}
		}
		
		const income = await Income.create(body);
		const populatedIncome = await Income.findById(income._id)
			.populate('eventId', 'eventname eventdate')
			.populate('budgetId', 'name')
			.populate('createdBy', 'name email');
			
		return NextResponse.json(populatedIncome, { status: 201 });
	} catch (error) {
		console.error("Error creating income:", error);
		if (error instanceof mongoose.Error.ValidationError) {
			return NextResponse.json({ error: error.message }, { status: 400 });
		}
		return NextResponse.json({ error: "Failed to create income" }, { status: 500 });
	}
}

export async function PUT(request: Request) {
	try {
		const auth = await requireFinancialsAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const body = await request.json();
		const { id, ...updateData } = body;
		
		if (!id) {
			return NextResponse.json({ error: "Income ID is required" }, { status: 400 });
		}
		
		// Convert eventId to ObjectId if present
		if (updateData.eventId && typeof updateData.eventId === 'string') {
			try {
				updateData.eventId = new mongoose.Types.ObjectId(updateData.eventId);
			} catch {
				console.error("Invalid eventId ObjectId:", updateData.eventId);
				return NextResponse.json({ error: "Invalid eventId format" }, { status: 400 });
			}
		}
		
		// Convert budgetId string to ObjectId if present
		if (updateData.budgetId && typeof updateData.budgetId === 'string') {
			try {
				updateData.budgetId = new mongoose.Types.ObjectId(updateData.budgetId);
			} catch {
				console.error("Invalid budgetId ObjectId:", updateData.budgetId);
				return NextResponse.json({ error: "Invalid budgetId format" }, { status: 400 });
			}
		}
		
		// Convert createdBy to ObjectId if present
		if (updateData.createdBy && typeof updateData.createdBy === 'string') {
			try {
				updateData.createdBy = new mongoose.Types.ObjectId(updateData.createdBy);
			} catch {
				console.error("Invalid createdBy ObjectId:", updateData.createdBy);
				return NextResponse.json({ error: "Invalid createdBy format" }, { status: 400 });
			}
		}
		
		const income = await Income.findByIdAndUpdate(
			id,
			updateData,
			{ new: true, runValidators: true }
		).populate('eventId', 'eventname eventdate')
		 .populate('budgetId', 'name')
		 .populate('createdBy', 'name email');
		
		if (!income) {
			return NextResponse.json({ error: "Income not found" }, { status: 404 });
		}
		
		return NextResponse.json(income, { status: 200 });
	} catch (error) {
		console.error("Error updating income:", error);
		if (error instanceof mongoose.Error.ValidationError) {
			return NextResponse.json({ error: error.message }, { status: 400 });
		}
		return NextResponse.json({ error: "Failed to update income" }, { status: 500 });
	}
}

export async function DELETE(request: Request) {
	try {
		const auth = await requireFinancialsAccess();
		if (auth.response) return auth.response;

		await connectDB();
		const { searchParams } = new URL(request.url);
		const id = searchParams.get('id');
		
		if (!id) {
			return NextResponse.json({ error: "Income ID is required" }, { status: 400 });
		}
		
		const income = await Income.findByIdAndDelete(id);
		
		if (!income) {
			return NextResponse.json({ error: "Income not found" }, { status: 404 });
		}
		
		return NextResponse.json({ message: "Income deleted successfully" }, { status: 200 });
	} catch (error) {
		console.error("Error deleting income:", error);
		return NextResponse.json({ error: "Failed to delete income" }, { status: 500 });
	}
}
