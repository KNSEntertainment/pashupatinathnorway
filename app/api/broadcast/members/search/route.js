import { NextResponse } from "next/server";
import { requireCommunicationAccess } from "@/lib/apiAuth";
import Membership from "@/models/Membership.Model";
import connectDB from "@/lib/mongodb";
import { getChildCategoryFromPersonalNumber } from "@/lib/membership/age";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET search members for broadcast recipients
export async function GET(request) {
  try {
    const auth = await requireCommunicationAccess();
    if (auth.response) return auth.response;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("query") || "").trim();
    const membershipType = searchParams.get("membershipType");
    const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const parsedLimit = Number.parseInt(searchParams.get("limit") || "20", 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;

    // Build search query
    const searchQuery = { membershipStatus: "approved" };
    
    if (query) {
      // Split query into keywords and escape regex characters to prevent wildcard scraping & ReDoS
      const keywords = query.split(/\s+/).filter(Boolean).slice(0, 6);
      const searchConditions = [];
      
      keywords.forEach(keyword => {
        const escaped = escapeRegex(keyword);
        searchConditions.push(
          { firstName: { $regex: escaped, $options: "i" } },
          { middleName: { $regex: escaped, $options: "i" } },
          { lastName: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
          { membershipId: { $regex: escaped, $options: "i" } },
          { phone: { $regex: escaped, $options: "i" } }
        );
      });
      
      if (keywords.length > 1) {
        searchQuery.$and = keywords.map(keyword => {
          const escaped = escapeRegex(keyword);
          return {
            $or: [
              { firstName: { $regex: escaped, $options: "i" } },
              { middleName: { $regex: escaped, $options: "i" } },
              { lastName: { $regex: escaped, $options: "i" } },
              { email: { $regex: escaped, $options: "i" } },
              { membershipId: { $regex: escaped, $options: "i" } },
              { phone: { $regex: escaped, $options: "i" } }
            ]
          };
        });
      } else if (searchConditions.length > 0) {
        searchQuery.$or = searchConditions;
      }
    }

    if (membershipType && membershipType !== "all") {
      searchQuery.membershipType = membershipType;
    }

    const rawMembers = await Membership.find(searchQuery)
      .select("firstName middleName lastName email membershipType membershipId phone personalNumber")
      .sort({ lastName: 1, firstName: 1 })
      .limit(limit)
      .skip((page - 1) * limit)
      .lean();

    // Compute childCategory server-side and never return raw personalNumber to broadcast users
    const members = rawMembers.map(({ personalNumber, ...safeMember }) => ({
      ...safeMember,
      childCategory: getChildCategoryFromPersonalNumber(personalNumber),
    }));

    const total = await Membership.countDocuments(searchQuery);

    return NextResponse.json({
      members,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    console.error("Error searching members:", error);
    return NextResponse.json({ error: "Failed to search members" }, { status: 500 });
  }
}
