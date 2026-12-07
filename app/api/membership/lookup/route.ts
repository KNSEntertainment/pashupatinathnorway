import { NextResponse } from "next/server";

// Legacy unauthenticated lookup removed to protect member personal numbers and PII.
// Use /api/membership/send-verification-code and /api/membership/verify-code instead.
export async function POST() {
  return NextResponse.json(
    { error: "This endpoint is deprecated. Please use email verification lookup." },
    { status: 410 }
  );
}

export async function GET() {
  return NextResponse.json(
    { error: "Method not allowed" },
    { status: 405 }
  );
}
