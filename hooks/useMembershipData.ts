"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Membership } from "@/types";

export function useMembershipData() {
  const { data: session, status } = useSession();
  const [membershipData, setMembershipData] = useState<Membership | null>(null);
  const [isPujari, setIsPujari] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      setLoading(false);
      return;
    }

    if (session?.user?.email) {
      Promise.all([
        fetch(`/api/membership?email=${encodeURIComponent(session.user.email)}`)
          .then((res) => res.json())
          .catch(() => []),
        fetch("/api/pujari/me")
          .then((res) => res.json())
          .catch(() => ({ isPujari: false })),
      ])
        .then(([memberResult, pujariResult]) => {
          if (Array.isArray(memberResult) && memberResult.length > 0) {
            setMembershipData(memberResult[0]);
          }
          setIsPujari(Boolean(pujariResult?.isPujari || session?.user?.isPujari));
          setLoading(false);
        })
        .catch(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [status, session?.user?.email, session?.user?.isPujari]);

  return {
    membershipData,
    loading,
    isExecutive: membershipData?.membershipType === "Executive",
    isPujari,
  };
}
