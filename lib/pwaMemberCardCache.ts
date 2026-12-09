export interface CachedMemberCardData {
	_id: string;
	fullName: string;
	email: string;
	phone?: string;
	profilePhoto?: string;
	membershipType: string;
	city?: string;
	membershipId?: string;
	createdAt: string;
}

export interface CachedTempleSettings {
	_id?: string;
	name: string;
	address: string;
	email: string;
	phone?: string;
	mobile?: string;
	companyLogo?: string;
	organizationNumber?: string;
	website?: string;
}

export interface CachedMemberCardSnapshot {
	memberData: CachedMemberCardData;
	settings?: CachedTempleSettings[];
	cachedAt: string;
}

const STORAGE_KEY = "pn_cached_member_card_v1";

export function saveCachedMemberCard(
	memberData: CachedMemberCardData,
	settings?: CachedTempleSettings[],
): void {
	if (typeof window === "undefined") return;

	try {
		const sanitizedMember: CachedMemberCardData = {
			_id: String(memberData._id || ""),
			fullName: String(memberData.fullName || ""),
			email: String(memberData.email || ""),
			phone: memberData.phone ? String(memberData.phone) : undefined,
			profilePhoto: memberData.profilePhoto ? String(memberData.profilePhoto) : undefined,
			membershipType: String(memberData.membershipType || "General"),
			city: memberData.city ? String(memberData.city) : undefined,
			membershipId: memberData.membershipId ? String(memberData.membershipId) : undefined,
			createdAt: String(memberData.createdAt || ""),
		};

		const sanitizedSettings = Array.isArray(settings)
			? settings.slice(0, 1).map((item) => ({
					_id: item._id,
					name: item.name,
					address: item.address,
					email: item.email,
					phone: item.phone,
					mobile: item.mobile,
					companyLogo: item.companyLogo,
					organizationNumber: item.organizationNumber,
					website: item.website,
				}))
			: undefined;

		const snapshot: CachedMemberCardSnapshot = {
			memberData: sanitizedMember,
			settings: sanitizedSettings,
			cachedAt: new Date().toISOString(),
		};

		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
	} catch {
		// Ignore storage quota or private browsing errors
	}
}

export function getCachedMemberCard(): CachedMemberCardSnapshot | null {
	if (typeof window === "undefined") return null;

	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CachedMemberCardSnapshot;
		if (!parsed?.memberData?._id || !parsed?.memberData?.fullName) {
			return null;
		}
		return parsed;
	} catch {
		return null;
	}
}

export function clearCachedMemberCard(): void {
	if (typeof window === "undefined") return;

	try {
		window.localStorage.removeItem(STORAGE_KEY);
	} catch {
		// Ignore storage access errors
	}
}
