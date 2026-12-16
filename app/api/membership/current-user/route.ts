import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();

    // Find the logged-in adult membership by email (exclude Children sharing parent email)
    const membership =
      (await Membership.findOne({
        email: session.user.email,
        membershipType: { $ne: "Children" },
        membershipStatus: "approved",
      })) ||
      (await Membership.findOne({
        email: session.user.email,
        membershipType: { $ne: "Children" },
      }));
    
    if (!membership) {
      return NextResponse.json({ membership: null }, { status: 200 });
    }

    // Return the membership profile fields needed for auto-fill and registration
    return NextResponse.json({ 
      membership: {
        firstName: membership.firstName,
        middleName: membership.middleName || "",
        lastName: membership.lastName,
        email: membership.email,
        phone: membership.phone,
        address: membership.address,
        city: membership.city,
        postalCode: membership.postalCode,
        membershipId: membership.membershipId,
        personalNumber: membership.personalNumber,
        membershipStatus: membership.membershipStatus,
        membershipType: membership.membershipType,
        familyMembers: Array.isArray(membership.familyMembers)
          ? membership.familyMembers.map((fm: { firstName?: string; middleName?: string; lastName?: string; relationship?: string }) => ({
              firstName: fm.firstName || "",
              middleName: fm.middleName || "",
              lastName: fm.lastName || "",
              relationship: fm.relationship || "Family Member",
            }))
          : [],
      }
    }, { status: 200 });

  } catch (error) {
    console.error("Error fetching current user membership:", error);
    return NextResponse.json({ error: "Failed to fetch membership data" }, { status: 500 });
  }
}
