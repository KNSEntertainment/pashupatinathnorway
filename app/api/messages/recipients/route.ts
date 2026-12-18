import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import Membership from "@/models/Membership.Model";
import connectDB from "@/lib/mongodb";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET available recipients for composing messages (strictly scoped to prevent directory scraping)
export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Find the user's membership record
    const membership = await Membership.findOne({ email: session.user.email }).select("_id");
    if (!membership) {
      return NextResponse.json({ error: "Membership not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const membershipType = searchParams.get("membershipType");

    // Require at least 2 characters to prevent full directory enumeration / scraping
    if (search.length < 2) {
      return NextResponse.json({ recipients: [] });
    }

    const escaped = escapeRegex(search);

    // Build query for approved members (excluding self)
    const query: Record<string, unknown> = { 
      membershipStatus: "approved",
      _id: { $ne: membership._id },
      $or: [
        { firstName: { $regex: escaped, $options: "i" } },
        { lastName: { $regex: escaped, $options: "i" } },
        { email: { $regex: `^${escaped}`, $options: "i" } }
      ]
    };

    if (membershipType && membershipType !== "all") {
      query.membershipType = membershipType;
    }

    const recipients = await Membership.find(query)
      .select("firstName lastName membershipType")
      .sort({ firstName: 1, lastName: 1 })
      .limit(15);

    return NextResponse.json({ recipients });
  } catch (error) {
    console.error("Error fetching recipients:", error);
    return NextResponse.json({ error: "Failed to fetch recipients" }, { status: 500 });
  }
}
