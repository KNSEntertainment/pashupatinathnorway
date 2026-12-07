import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import { sendBirthdayWishEmail } from "@/lib/email";
import { requireAdmin } from "@/lib/apiAuth";
import { getOsloDateParts } from "@/lib/membership";

export async function POST(req: Request) {
    try {
        const auth = await requireAdmin();
        if (auth.response) return auth.response;

        const { memberId, name, email, age } = await req.json();

        if (!name || !email) {
            return NextResponse.json(
                { error: "Name and email are required" },
                { status: 400 }
            );
        }

        await sendBirthdayWishEmail({ name, email, age });

        await connectDB();
        const sentAt = new Date();
        const { year: osloYear } = getOsloDateParts(sentAt);

        if (memberId) {
            await Membership.findByIdAndUpdate(memberId, {
                lastBirthdayEmailYear: osloYear,
                lastBirthdayEmailSentAt: sentAt,
            });
        } else {
            await Membership.updateMany(
                { email },
                {
                    lastBirthdayEmailYear: osloYear,
                    lastBirthdayEmailSentAt: sentAt,
                },
            );
        }

        return NextResponse.json({
            success: true,
            message: "Birthday wish email sent successfully",
            lastBirthdayEmailYear: osloYear,
            lastBirthdayEmailSentAt: sentAt.toISOString(),
        });

    } catch (error) {
        console.error("Error sending birthday wish email:", error);
        return NextResponse.json(
            { error: "Failed to send birthday wish email" },
            { status: 500 }
        );
    }
}
