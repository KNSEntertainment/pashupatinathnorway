import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessBookingsAndPujaris } from "@/lib/roles";
import connectDB from "@/lib/mongodb";
import Pujari from "@/models/Pujari.Model";
import Membership from "@/models/Membership.Model";
import { createPasswordSetupToken } from "@/lib/membership";
import { sendPujariRoleAssignedEmail } from "@/lib/email";

async function requireAdmin() {
	const session = await getServerSession(authOptions);
	if (!session?.user || !canAccessBookingsAndPujaris(session.user.role)) {
		return null;
	}
	return session;
}

export async function GET() {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();

		const [pujaris, members] = await Promise.all([
			Pujari.find().sort({ createdAt: -1 }).lean(),
			Membership.find({
				membershipStatus: "approved",
				membershipType: { $ne: "Children" },
			})
				.select("firstName middleName lastName email phone membershipId membershipType membershipStatus password")
				.sort({ firstName: 1, lastName: 1 })
				.lean(),
		]);

		const memberById = new Map(members.map((m) => [String(m._id), m]));

		const enrichedPujaris = pujaris.map((p) => {
			const linked = memberById.get(String(p.membershipRef));
			return {
				...p,
				_id: String(p._id),
				membershipRef: String(p.membershipRef),
				membershipType: linked?.membershipType || "Member",
				hasPassword: Boolean(linked?.password),
			};
		});

		const assignedMemberIds = new Set(pujaris.map((p) => String(p.membershipRef)));
		const eligibleMembers = members
			.filter((m) => !assignedMemberIds.has(String(m._id)))
			.map((m) => ({
				_id: String(m._id),
				membershipId: m.membershipId,
				fullName: [m.firstName, m.middleName, m.lastName].filter(Boolean).join(" "),
				email: m.email,
				phone: m.phone,
				membershipType: m.membershipType,
				hasPassword: Boolean(m.password),
			}));

		return NextResponse.json({ pujaris: enrichedPujaris, eligibleMembers });
	} catch (error) {
		console.error("[GET /api/admin/pujaris] Error:", error);
		return NextResponse.json({ error: "Failed to load Pujaris" }, { status: 500 });
	}
}

export async function POST(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const body = await request.json();
		const {
			membershipRef,
			languages,
			supportsHomeVisit,
			title,
			bio,
			sendInviteEmail = true,
		} = body;

		if (!membershipRef) {
			return NextResponse.json({ error: "Please select an approved member first" }, { status: 400 });
		}

		const member = await Membership.findById(membershipRef);
		if (!member) {
			return NextResponse.json({ error: "Selected member not found" }, { status: 404 });
		}
		if (member.membershipStatus !== "approved" || member.membershipType === "Children") {
			return NextResponse.json(
				{ error: "Only approved non-Children members (including General members) can be assigned as Pujari" },
				{ status: 400 }
			);
		}

		const existing = await Pujari.findOne({ membershipRef: member._id });
		if (existing) {
			return NextResponse.json({ error: "This member is already listed as a Pujari" }, { status: 409 });
		}

		const fullName = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");

		const created = await Pujari.create({
			membershipRef: member._id,
			membershipId: member.membershipId,
			name: fullName,
			email: member.email.toLowerCase(),
			phone: member.phone || "",
			title: title || {
				en: "Temple Pujari",
				no: "Tempelprest (Pujari)",
				ne: "मन्दिर पुजारी",
			},
			bio: bio || { en: "", no: "", ne: "" },
			languages: Array.isArray(languages) && languages.length > 0 ? languages : ["Nepali", "Sanskrit", "English"],
			supportsHomeVisit: supportsHomeVisit !== false,
			isActive: true,
		});

		let setupToken: string | undefined;
		if (!member.password) {
			const createdToken = createPasswordSetupToken(48);
			setupToken = createdToken.token;
			await Membership.findByIdAndUpdate(member._id, {
				passwordSetupToken: createdToken.token,
				passwordSetupTokenExpiry: createdToken.expiry,
			});
		}

		if (sendInviteEmail && member.email) {
			try {
				await sendPujariRoleAssignedEmail({
					name: fullName,
					email: member.email,
					setupToken,
				});
			} catch (emailErr) {
				console.error("[Admin Pujaris] Failed sending Pujari invite email:", emailErr);
			}
		}

		return NextResponse.json({ pujari: created, invitedWithPasswordSetup: Boolean(setupToken) }, { status: 201 });
	} catch (error) {
		console.error("[POST /api/admin/pujaris] Error:", error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : "Failed to add Pujari" },
			{ status: 500 }
		);
	}
}

export async function PATCH(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const body = await request.json();
		const { id, action } = body;
		if (!id) return NextResponse.json({ error: "Pujari ID is required" }, { status: 400 });

		const pujari = await Pujari.findById(id);
		if (!pujari) return NextResponse.json({ error: "Pujari not found" }, { status: 404 });

		if (action === "send_password_setup") {
			const member = await Membership.findById(pujari.membershipRef);
			if (!member) return NextResponse.json({ error: "Linked member not found" }, { status: 404 });
			const { token, expiry } = createPasswordSetupToken(48);
			await Membership.findByIdAndUpdate(member._id, {
				passwordSetupToken: token,
				passwordSetupTokenExpiry: expiry,
			});
			await sendPujariRoleAssignedEmail({
				name: pujari.name,
				email: member.email,
				setupToken: token,
			});
			return NextResponse.json({ success: true, message: "Password setup link sent" });
		}

		const updated = await Pujari.findByIdAndUpdate(
			id,
			{
				$set: {
					isActive: typeof body.isActive === "boolean" ? body.isActive : pujari.isActive,
					supportsHomeVisit:
						typeof body.supportsHomeVisit === "boolean"
							? body.supportsHomeVisit
							: pujari.supportsHomeVisit,
					languages: Array.isArray(body.languages) ? body.languages : pujari.languages,
					title: body.title || pujari.title,
					bio: body.bio || pujari.bio,
				},
			},
			{ new: true }
		);

		return NextResponse.json({ pujari: updated });
	} catch (error) {
		console.error("[PATCH /api/admin/pujaris] Error:", error);
		return NextResponse.json({ error: "Failed to update Pujari" }, { status: 500 });
	}
}

export async function DELETE(request: Request) {
	const session = await requireAdmin();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
	}

	try {
		await connectDB();
		const { searchParams } = new URL(request.url);
		const id = searchParams.get("id");
		if (!id) return NextResponse.json({ error: "Pujari ID is required" }, { status: 400 });
		await Pujari.findByIdAndDelete(id);
		return NextResponse.json({ success: true });
	} catch (error) {
		console.error("[DELETE /api/admin/pujaris] Error:", error);
		return NextResponse.json({ error: "Failed to remove Pujari" }, { status: 500 });
	}
}
