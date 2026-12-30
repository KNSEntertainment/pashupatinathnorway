import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import connectDB from "@/lib/mongodb";
import Setting from "@/models/Setting.Model";
import { uploadToCloudinary } from "@/utils/saveFileToCloudinaryUtils";
import { requireWebContentAccess } from "@/lib/apiAuth";
import { SETTING_ALLOWED_FIELDS, SOCIAL_PLATFORMS, validateSocialField } from "@/lib/socialLinks";

export const dynamic = "force-dynamic";

function sanitizeSettingPayload(raw) {
	const cleaned = {};
	for (const field of SETTING_ALLOWED_FIELDS) {
		if (Object.prototype.hasOwnProperty.call(raw, field) && raw[field] !== undefined) {
			cleaned[field] = raw[field];
		}
	}

	for (const platform of SOCIAL_PLATFORMS) {
		if (Object.prototype.hasOwnProperty.call(cleaned, platform.key)) {
			const check = validateSocialField(cleaned[platform.key], platform.label);
			if (!check.valid) {
				return { error: check.error };
			}
			cleaned[platform.key] = check.value;
		}
	}

	return { data: cleaned };
}

export async function POST(request) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		await connectDB();

		// Check if request is FormData (has file) or JSON
		const contentType = request.headers.get("content-type");
		let rawData;

		if (contentType && contentType.includes("multipart/form-data")) {
			const formData = await request.formData();
			rawData = Object.fromEntries(formData);

			// Upload companyLogo to Cloudinary if present
			if (rawData.companyLogo && rawData.companyLogo instanceof File) {
				rawData.companyLogo = await uploadToCloudinary(rawData.companyLogo, "settings");
			}
		} else {
			rawData = await request.json();
		}

		const sanitized = sanitizeSettingPayload(rawData || {});
		if (sanitized.error) {
			return NextResponse.json({ success: false, error: sanitized.error }, { status: 400 });
		}

		const newSetting = new Setting(sanitized.data);
		await newSetting.save();
		revalidatePath("/", "layout");
		return NextResponse.json({ success: true, setting: newSetting }, { status: 201 });
	} catch (error) {
		console.error("Error creating setting:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}

export async function GET() {
	try {
		await connectDB();
		const settings = await Setting.find();
		return NextResponse.json(settings, {
			status: 200,
			headers: { "Cache-Control": "no-store" },
		});
	} catch (error) {
		console.error("Error fetching settings:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}
