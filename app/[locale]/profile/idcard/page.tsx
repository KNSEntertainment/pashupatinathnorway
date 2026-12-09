"use client";

import { useSession } from "next-auth/react";
import { useState, useEffect, useCallback, useRef } from "react";
import { Shield, CreditCard, Printer } from "lucide-react";
import UniversalLoader from "@/components/ui/UniversalLoader";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Membership } from "@/types";
import MemberIDCard from "@/components/MemberIDCard";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePwa } from "@/components/pwa/PwaProvider";
import {
	CachedMemberCardSnapshot,
	clearCachedMemberCard,
	getCachedMemberCard,
	saveCachedMemberCard,
} from "@/lib/pwaMemberCardCache";

interface Settings {
	_id?: string;
	name: string;
	address: string;
	email: string;
	phone?: string;
	mobile?: string;
	facebook?: string;
	youtube?: string;
	instagram?: string;
	linkedin?: string;
	businessHoursMF?: string;
	companyLogo?: string;
	organizationNumber?: string;
	dateOfEstablishment?: string;
}

export default function IDCardPage() {
    const { data: session, status } = useSession();
    const { isOnline } = usePwa();
    const tPwa = useTranslations("pwa");
    const params = useParams();
    const locale = params.locale as string;
    
    const [membershipData, setMembershipData] = useState<Membership | null>(null);
    const [profilePhoto, setProfilePhoto] = useState<string>("");
    const [logo, setLogo] = useState<string>("");
    const [settings, setSettings] = useState<Settings[]>([]);
    const [cachedSnapshot, setCachedSnapshot] = useState<CachedMemberCardSnapshot | null>(null);
    const lastEmailRef = useRef<string | null>(null);
    const hasFetchedRef = useRef<boolean>(false);

    useEffect(() => {
        setCachedSnapshot(getCachedMemberCard());
    }, []);

    useEffect(() => {
        if (status === "unauthenticated" && isOnline) {
            clearCachedMemberCard();
            setCachedSnapshot(null);
        }
    }, [status, isOnline]);

    const handlePrint = () => {
        window.print();
    };

    const fetchMembershipData = useCallback(async () => {
        if (!session?.user?.email) return;
        
        try {
            const response = await fetch(`/api/membership?email=${session.user.email}`);
            if (!response.ok) {
                throw new Error("Failed to fetch membership data");
            }
            const data = await response.json();
           
            
            // Handle case where API returns an array
            let membershipData = data;
            if (Array.isArray(data) && data.length > 0) {
                membershipData = data[0];
            }
            
           
            setMembershipData(membershipData);
        } catch (error) {
            console.error("Error fetching membership data:", error);
        }
    }, [session?.user?.email]);

    const fetchProfilePhoto = useCallback(async () => {
        if (!session?.user?.email) return;
        
        try {
            const response = await fetch(`/api/users/profile-photo?email=${session.user.email}`);
            if (response.ok) {
                const data = await response.json();
                if (data.profilePhoto) {
                    setProfilePhoto(data.profilePhoto);
                }
            }
        } catch (error) {
            console.error("Error fetching profile photo:", error);
        }
    }, [session?.user?.email]);

    const fetchSettings = useCallback(async () => {
        try {
            const response = await fetch(`/api/settings`);
            if (response.ok) {
                const data = await response.json();
                setSettings(data);
                if (data[0]?.companyLogo) {
                    setLogo(data[0].companyLogo);
                }
            }
        } catch (error) {
            console.error("Error fetching settings:", error);
        }
    }, []);

    // Fetch membership data and profile photo when authenticated
    useEffect(() => {
        if (status === "authenticated" && session?.user?.email) {
            const currentEmail = session.user.email;
            
            // Only fetch if email has changed or we haven't fetched yet
            if (lastEmailRef.current === currentEmail && hasFetchedRef.current) {
                return;
            }
            
            const fetchData = async () => {
                await Promise.all([
                    fetchMembershipData(),
                    fetchProfilePhoto(),
                    fetchSettings()
                ]);
                lastEmailRef.current = currentEmail;
                hasFetchedRef.current = true;
            };
            fetchData();
        }
    }, [status, session?.user?.email, fetchMembershipData, fetchProfilePhoto, fetchSettings]);

    useEffect(() => {
        if (status !== "authenticated" || !session?.user?.email) return;
        if (!membershipData || membershipData.membershipStatus !== "approved" || !membershipData._id) return;

        const fallbackFullName = [membershipData.firstName, membershipData.middleName, membershipData.lastName]
            .filter(Boolean)
            .join(" ");

        const snapshotData = {
            _id: membershipData._id,
            fullName: session.user.fullName || fallbackFullName || "",
            email: session.user.email,
            phone: membershipData.phone,
            profilePhoto: profilePhoto || undefined,
            membershipType: membershipData.membershipType,
            city: membershipData.city,
            membershipId: membershipData.membershipId,
            createdAt: membershipData.createdAt,
        };
        saveCachedMemberCard(snapshotData, settings);
        setCachedSnapshot({
            memberData: snapshotData,
            settings,
            cachedAt: new Date().toISOString(),
        });
    }, [status, session?.user?.email, session?.user?.fullName, membershipData, profilePhoto, settings]);

    if (status === "loading" && !(!isOnline && cachedSnapshot)) {
        return (
            <div className="max-w-4xl mx-auto">
                <div className="flex items-center justify-center min-h-64">
                    <UniversalLoader />
                </div>
            </div>
        );
    }

    if (!session) {
        if (!isOnline && cachedSnapshot) {
            return (
                <div className="px-4 md:px-0 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h1 className="text-3xl font-bold text-stone-900">My ID Card</h1>
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-amber-50 border border-amber-200/80 text-amber-900">
                            {tPwa("id_card_offline_badge")}
                        </span>
                    </div>
                    <p className="text-sm text-stone-600 tabular-nums">
                        {tPwa("id_card_last_synced")}: {new Date(cachedSnapshot.cachedAt).toLocaleString()}
                    </p>
                    <Card className="border-0 shadow-none">
                        <CardContent>
                            <MemberIDCard memberData={cachedSnapshot.memberData} locale={locale} settings={cachedSnapshot.settings} />
                        </CardContent>
                    </Card>
                </div>
            );
        }

        return (
            <div className="max-w-4xl mx-auto">
                <Alert>
                    <Shield className="h-4 w-4" />
                    <AlertDescription>
                        Please log in to view your ID card.
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    return (
        <div className="px-4 md:px-0 space-y-6">
            <div className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">My ID Card</h1>
                <Button onClick={handlePrint} variant="outline" className="border-brand text-brand_secondary hover:bg-brand_secondary/10">
					<Printer className="w-4 h-4" />
					Print
				</Button>
                {/* <p className="text-gray-600">
                </p> */}
            </div>

        

				{/* Member ID Card Section */}
				{membershipData && membershipData.membershipStatus === "approved" && (
					<Card className="border-0 shadow-none">
				
						
							<CardContent>
								<MemberIDCard
									memberData={{
										_id: membershipData._id || "",
										fullName: session.user.fullName || "",
										email: session.user.email || "",
										phone: membershipData.phone,
										profilePhoto: profilePhoto || undefined,
										membershipType: membershipData.membershipType,
										city: membershipData.city,
										personalNumber: membershipData.personalNumber,
										membershipId: membershipData.membershipId,
										createdAt: membershipData.createdAt,
									}}
									logo={logo}
									locale={locale}
									settings={settings}
								/>
							</CardContent>
						
					</Card>
				)}

            {/* Show message if membership is not approved */}
            {membershipData && membershipData.membershipStatus !== "approved" && (
                <Card className="border-orange-200 bg-orange-50">
                    <CardContent className="p-4 md:p-6 text-center">
                        <CreditCard className="w-12 h-12 mx-auto mb-4 text-orange-600" />
                        <h3 className="text-lg font-semibold text-orange-900 mb-2">Membership Not Approved</h3>
                        <p className="text-orange-700">
                            Your membership status is currently: <strong>{membershipData.membershipStatus}</strong>
                        </p>
                        <p className="text-orange-600 text-sm mt-2">
                            ID cards are only available for approved members. Please contact support if you believe this is an error.
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* Offline fallback when session exists in memory but fetch cannot reach API */}
            {!membershipData && !isOnline && cachedSnapshot && (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-amber-50 border border-amber-200/80 text-amber-900">
                            {tPwa("id_card_offline_badge")}
                        </span>
                        <span className="text-sm text-stone-600 tabular-nums">
                            {tPwa("id_card_last_synced")}: {new Date(cachedSnapshot.cachedAt).toLocaleString()}
                        </span>
                    </div>
                    <Card className="border-0 shadow-none">
                        <CardContent>
                            <MemberIDCard memberData={cachedSnapshot.memberData} locale={locale} settings={cachedSnapshot.settings} />
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Show message if no membership data */}
            {!membershipData && (isOnline || !cachedSnapshot) && (
                <Card className="border-gray-200 bg-gray-50">
                    <CardContent className="p-4 md:p-6 text-center">
                        <CreditCard className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                        <h3 className="text-lg font-semibold text-gray-700 mb-2">No Membership Data Found</h3>
                        <p className="text-gray-600">
                            Unable to load your membership information. Please try refreshing the page or contact support.
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
