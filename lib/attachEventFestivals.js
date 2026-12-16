import mongoose from "mongoose";
import Festivals from "@/models/Festivals.Model";

/**
 * Attach `{ _id, title }` festival objects to event documents.
 * Uses the native collection driver with both string and ObjectId lookup keys
 * because legacy festival documents store `_id` as strings while newer ones use ObjectId.
 */
export async function attachFestivalsToEvents(events) {
	if (!Array.isArray(events) || events.length === 0) return events;

	const rawIds = [
		...new Set(
			events
				.map((event) => {
					const val = event?.festivalId;
					if (!val) return null;
					return typeof val === "object" && val._id ? String(val._id) : String(val);
				})
				.filter(Boolean)
		),
	];

	if (rawIds.length === 0) {
		return events.map((event) => {
			const obj = event.toObject ? event.toObject() : { ...event };
			obj.festivalId = null;
			return obj;
		});
	}

	const lookupIds = [];
	for (const id of rawIds) {
		lookupIds.push(id);
		if (mongoose.Types.ObjectId.isValid(id)) {
			lookupIds.push(new mongoose.Types.ObjectId(id));
		}
	}

	const festivals = await Festivals.collection
		.find({ _id: { $in: lookupIds } }, { projection: { title: 1 } })
		.toArray();

	const festivalMap = new Map(
		festivals.map((festival) => [
			String(festival._id),
			{ _id: String(festival._id), title: festival.title },
		])
	);

	return events.map((event) => {
		const obj = event.toObject ? event.toObject() : { ...event };
		if (!obj.festivalId) {
			obj.festivalId = null;
			return obj;
		}
		const idStr =
			typeof obj.festivalId === "object" && obj.festivalId._id
				? String(obj.festivalId._id)
				: String(obj.festivalId);
		obj.festivalId = festivalMap.get(idStr) || null;
		return obj;
	});
}

export async function attachFestivalToEvent(event) {
	if (!event) return event;
	const [populated] = await attachFestivalsToEvents([event]);
	return populated;
}
