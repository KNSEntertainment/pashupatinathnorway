import { getNotices } from "@/lib/data/notices";
import { normalizeDocs } from "@/lib/utils";
import type { NoticeItem } from "@/lib/noticeUtils";
import NoticesClient from "./NoticesClient";

export const dynamic = "force-dynamic";

export const metadata = {
	title: "Notices | Pashupatinath Norway Temple",
	description: "Stay informed with the latest notices and announcements from Pashupatinath Norway Temple. Important information and updates for our community.",
	openGraph: {
		title: "Notices | Pashupatinath Norway Temple",
		description: "Stay informed with the latest notices and announcements from Pashupatinath Norway Temple. Important information and updates for our community.",
		url: "/notices",
		siteName: "Pashupatinath Norway Temple",
		type: "website",
	},
};

function serializeNotices(docs: Record<string, unknown>[]): NoticeItem[] {
	const normalized = normalizeDocs(docs as Array<{ _id: unknown } & Record<string, unknown>>);
	return normalized.map((doc) => ({
		...doc,
		noticetitle: String(doc.noticetitle ?? ""),
		notice: String(doc.notice ?? ""),
		noticedate: doc.noticedate instanceof Date ? doc.noticedate.toISOString() : String(doc.noticedate ?? ""),
		noticetime: doc.noticetime ? String(doc.noticetime) : undefined,
		noticeimage: doc.noticeimage ? String(doc.noticeimage) : undefined,
		createdBy: doc.createdBy ? String(doc.createdBy) : undefined,
		createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt ? String(doc.createdAt) : undefined,
		updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt ? String(doc.updatedAt) : undefined,
	})) as NoticeItem[];
}

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ noticeId?: string }> }) {
	const { noticeId } = await searchParams;
	const notices = await getNotices();
	const serializedNotices = serializeNotices(notices as Record<string, unknown>[]);

	return <NoticesClient notices={serializedNotices} initialNoticeId={noticeId} />;
}
