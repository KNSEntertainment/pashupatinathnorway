import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import connectDB from "@/lib/mongodb";
import Setting from "@/models/Setting.Model";
import { uploadToCloudinary, deleteFromCloudinary } from "@/utils/saveFileToCloudinaryUtils";
import { requireWebContentAccess } from "@/lib/apiAuth";
import { SETTING_ALLOWED_FIELDS, SOCIAL_PLATFORMS, validateSocialField } from "@/lib/socialLinks";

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

export async function PUT(request, context) {
	try {
		const auth = await requireWebContentAccess();
		if (auth.response) return auth.response;

		await connectDB();

		const params = context?.params ? await context.params : {};
		const contentType = request.headers.get("content-type");
		let rawData;
		let oldCompanyLogo = null;

		if (contentType && contentType.includes("multipart/form-data")) {
			const formData = await request.formData();
			rawData = Object.fromEntries(formData);

			const targetId = rawData._id || params?.id;
			if (targetId) {
				const existingSetting = await Setting.findById(targetId);
				oldCompanyLogo = existingSetting?.companyLogo || null;
			}

			// Upload companyLogo to Cloudinary if present and is a file
			if (rawData.companyLogo && rawData.companyLogo instanceof File) {
				rawData.companyLogo = await uploadToCloudinary(rawData.companyLogo, "settings");
			}
		} else {
			rawData = await request.json();
		}

		const targetId = rawData?._id || params?.id;
		if (!targetId) {
			return NextResponse.json({ success: false, error: "Setting ID is required" }, { status: 400 });
		}

		const sanitized = sanitizeSettingPayload(rawData || {});
		if (sanitized.error) {
			return NextResponse.json({ success: false, error: sanitized.error }, { status: 400 });
		}

		const updatedSetting = await Setting.findByIdAndUpdate(targetId, sanitized.data, { new: true });
		if (!updatedSetting) {
			return NextResponse.json({ success: false, error: "Setting not found" }, { status: 404 });
		}

		if (oldCompanyLogo && sanitized.data.companyLogo && oldCompanyLogo !== sanitized.data.companyLogo) {
			try {
				await deleteFromCloudinary(oldCompanyLogo, "image");
			} catch (error) {
				console.error("Failed to delete old company logo from Cloudinary:", error);
			}
		}

		revalidatePath("/", "layout");
		return NextResponse.json({ success: true, setting: updatedSetting }, { status: 200 });
	} catch (error) {
		console.error("Error updating setting:", error);
		return NextResponse.json({ success: false, error: error.message }, { status: 500 });
	}
}
