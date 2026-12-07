import { NextRequest, NextResponse } from "next/server";
import { verifyCaptchaJwt } from "@/lib/captcha";

export async function POST(request: NextRequest) {
  try {
    const { token, answer } = await request.json();

    if (!token || !answer) {
      return NextResponse.json(
        { error: "Token and answer are required" },
        { status: 400 }
      );
    }

    const isValid = await verifyCaptchaJwt(token, answer);

    return NextResponse.json({ valid: isValid });
  } catch (error) {
    console.error("Captcha verification error:", error);
    return NextResponse.json(
      { error: "Invalid or expired captcha" },
      { status: 400 }
    );
  }
}
