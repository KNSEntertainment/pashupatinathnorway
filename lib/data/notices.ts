import connectDB from "@/lib/mongodb";
import Notice from "@/models/Notice.Model";

export async function getNotices(limit?: number) {
	await connectDB();
	const query = Notice.find().sort({ noticedate: -1, createdAt: -1 });
	if (typeof limit === "number" && limit > 0) {
		query.limit(limit);
	}
	return query.lean();
}
