import { getSettings } from "@/lib/data/settings";
import FooterClient from "./FooterClient";
import { normalizeDocs } from "@/lib/utils";

/**
 * @param {{ initialSettings?: Record<string, unknown>[] }} [props]
 */
export default async function Footer({ initialSettings } = {}) {
	const settingsNorm = initialSettings ?? normalizeDocs(await getSettings());

	return <FooterClient settings={settingsNorm} />;
}
