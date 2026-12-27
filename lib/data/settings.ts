import { cache } from "react";
import connectDB from "@/lib/mongodb";
import Settings from "@/models/Setting.Model";

export const getSettings = cache(async () => {
	try {
		await connectDB();
		return await Settings.find().lean();
	} catch (error) {
		console.error("Error fetching settings:", error);
		// Return empty array as fallback to prevent page crashes
		return [];
	}
});
