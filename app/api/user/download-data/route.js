import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import connectDB from "@/lib/mongodb";
import Membership from "@/models/Membership.Model";
import Subscriber from "@/models/Subscriber.Model";
import Donation from "@/models/Donation.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import Message from "@/models/Message.Model";
import InternalMessage from "@/models/InternalMessage.Model";
import Order from "@/models/Order.Model";
import Attendance from "@/models/Attendance.Model";
import Booking from "@/models/Booking.Model";
import Pujari from "@/models/Pujari.Model";
import VoterParticipation from "@/models/VoterParticipation.Model";
import Election from "@/models/Election.Model";
import { findPortalMemberByEmail } from "@/lib/data/members";

function escapeRegex(value) {
	return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeCsvCell(rawValue) {
	let value = rawValue === null || rawValue === undefined ? "" : String(rawValue);
	// Neutralize CSV formula injection in spreadsheet tools
	if (/^[=+\-@\t\r]/.test(value)) {
		value = `'${value}`;
	}
	return `"${value.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

export async function GET() {
	try {
		const session = await getServerSession(authOptions);

		if (!session?.user?.email) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		await connectDB();

		const normalizedEmail = session.user.email.trim().toLowerCase();
		const emailRegex = new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i");

		// Use the portal-eligible (adult) membership record when emails are shared with children
		const membership =
			(await findPortalMemberByEmail(normalizedEmail)) ||
			(await Membership.findOne({ email: emailRegex }));

		if (!membership) {
			return NextResponse.json({ error: "User data not found" }, { status: 404 });
		}

		const [
			isSubscribed,
			donations,
			eventRegistrations,
			messages,
			internalMessages,
			orders,
			attendance,
			bookings,
			pujariProfile,
			voterParticipation,
			candidateElections,
		] = await Promise.all([
			Subscriber.findOne({ subscriber: emailRegex }).lean(),
			Donation.find({ donorEmail: emailRegex })
				.select("-personalNumber")
				.sort({ createdAt: -1 })
				.lean(),
			EventRegistration.find({
				$or: [{ email: emailRegex }, { membershipRef: membership._id }],
			})
				.populate("eventId", "title date location")
				.sort({ createdAt: -1 })
				.lean(),
			Message.find({ email: emailRegex }).sort({ createdAt: -1 }).lean(),
			InternalMessage.find({
				$or: [{ recipient: membership._id }, { sender: membership._id }],
				isDeleted: { $ne: true },
			})
				.select("subject content type status readAt createdAt recipient sender")
				.sort({ createdAt: -1 })
				.lean(),
			Order.find({ "customerInfo.email": emailRegex }).sort({ createdAt: -1 }).lean(),
			Attendance.find({
				$or: [{ memberEmail: emailRegex }, { memberId: membership._id }],
			})
				.populate("eventId", "title date location")
				.sort({ checkInTime: -1 })
				.lean(),
			Booking.find({ customerEmail: emailRegex })
				.select("-pinCodeEncrypted")
				.sort({ createdAt: -1 })
				.lean(),
			Pujari.findOne({ membershipRef: membership._id }).lean(),
			VoterParticipation.find({ memberId: membership._id })
				.populate("electionId", "title tenureLabel")
				.sort({ votedAt: -1 })
				.lean(),
			Election.find({ "candidates.membershipRef": membership._id })
				.select("title tenureLabel status candidates")
				.lean(),
		]);

		const csvRows = ["Data Category,Field,Value"];
		const pushRow = (category, field, value) => {
			csvRows.push(`${escapeCsvCell(category)},${escapeCsvCell(field)},${escapeCsvCell(value)}`);
		};

		// Personal Information
		pushRow("Personal Information", "Membership ID", membership.membershipId || "");
		pushRow("Personal Information", "First Name", membership.firstName || "");
		pushRow("Personal Information", "Middle Name", membership.middleName || "");
		pushRow("Personal Information", "Last Name", membership.lastName || "");
		pushRow("Personal Information", "Email", membership.email || "");
		pushRow("Personal Information", "Phone", membership.phone || "");
		pushRow("Personal Information", "Address", membership.address || "");
		pushRow("Personal Information", "City", membership.city || "");
		pushRow("Personal Information", "Postal Code", membership.postalCode || "");
		pushRow("Personal Information", "Bydel", membership.bydel || "");
		pushRow("Personal Information", "Kommune", membership.kommune || "");
		pushRow("Personal Information", "Fylke", membership.fylke || "");
		pushRow("Personal Information", "Personal Number", membership.personalNumber || "");

		// Membership Details
		pushRow("Membership Details", "Membership Type", membership.membershipType || "");
		pushRow("Membership Details", "Membership Status", membership.membershipStatus || "");
		pushRow("Membership Details", "Position", membership.position || "");
		pushRow("Membership Details", "BRREG Verification Status", membership.osloVerificationStatus || "");
		pushRow("Membership Details", "Last BRREG Verified Year", membership.lastBrregVerifiedYear || "");
		pushRow("Membership Details", "Member Since", membership.createdAt ? new Date(membership.createdAt).toISOString() : "");
		pushRow("Membership Details", "Profile Photo", membership.profilePhoto || "");

		// Account & Privacy Settings
		pushRow("Account Settings", "Email Subscription", isSubscribed ? "Active" : "Not Subscribed");
		pushRow("Account Settings", "Terms Agreed", membership.agreeTerms ? "Yes" : "No");
		pushRow("Account Settings", "Permission - Photos", membership.permissionPhotos ? "Yes" : "No");
		pushRow("Account Settings", "Permission - Phone", membership.permissionPhone ? "Yes" : "No");
		pushRow("Account Settings", "Permission - Email", membership.permissionEmail ? "Yes" : "No");

		// Family Members
		if (Array.isArray(membership.familyMembers)) {
			membership.familyMembers.forEach((fm, idx) => {
				const n = idx + 1;
				pushRow("Family Members", `Family Member ${n} - First Name`, fm.firstName || "");
				pushRow("Family Members", `Family Member ${n} - Middle Name`, fm.middleName || "");
				pushRow("Family Members", `Family Member ${n} - Last Name`, fm.lastName || "");
				pushRow("Family Members", `Family Member ${n} - Personal Number`, fm.personalNumber || "");
				pushRow("Family Members", `Family Member ${n} - Email`, fm.email || "");
				pushRow("Family Members", `Family Member ${n} - Phone`, fm.phone || "");
			});
		}

		// Donations
		donations.forEach((d, idx) => {
			const n = idx + 1;
			pushRow("Donations", `Donation ${n} - Amount`, `${d.amount} ${d.currency || "NOK"}`);
			pushRow("Donations", `Donation ${n} - Date`, d.createdAt ? new Date(d.createdAt).toISOString() : "");
			pushRow("Donations", `Donation ${n} - Status`, d.paymentStatus || "");
			pushRow("Donations", `Donation ${n} - Type`, d.donationType || "");
			pushRow("Donations", `Donation ${n} - Purpose`, d.donationPurpose || "");
			pushRow("Donations", `Donation ${n} - Message`, d.message || "");
			pushRow("Donations", `Donation ${n} - Tax ID`, d.taxId || "");
			pushRow("Donations", `Donation ${n} - Is Anonymous`, d.isAnonymous ? "Yes" : "No");
		});

		// Bookings
		bookings.forEach((b, idx) => {
			const n = idx + 1;
			pushRow("Bookings", `Booking ${n} - Reference`, b.bookingRef || "");
			pushRow("Bookings", `Booking ${n} - Service`, b.serviceTitle || "");
			pushRow("Bookings", `Booking ${n} - Hall`, b.hallTitle || "");
			pushRow("Bookings", `Booking ${n} - Date`, b.date || "");
			pushRow("Bookings", `Booking ${n} - Time Slot`, b.timeSlotLabel || "");
			pushRow("Bookings", `Booking ${n} - Location Type`, b.locationType || "");
			pushRow("Bookings", `Booking ${n} - Home Address`, b.homeAddress || "");
			pushRow("Bookings", `Booking ${n} - Gotra / Notes`, b.gotraOrNotes || "");
			pushRow("Bookings", `Booking ${n} - Total NOK`, b.totalNOK ?? 0);
			pushRow("Bookings", `Booking ${n} - Payment Status`, b.paymentStatus || "");
			pushRow("Bookings", `Booking ${n} - Status`, b.status || "");
			pushRow("Bookings", `Booking ${n} - Cancellation Reason`, b.cancellationReason || "");
		});

		// Event Registrations
		eventRegistrations.forEach((r, idx) => {
			const n = idx + 1;
			pushRow("Event Registrations", `Registration ${n} - Event`, r.eventId?.title?.en || r.eventId?.title || "");
			pushRow("Event Registrations", `Registration ${n} - Date`, r.createdAt ? new Date(r.createdAt).toISOString() : "");
			pushRow("Event Registrations", `Registration ${n} - Event Date`, r.eventId?.date ? new Date(r.eventId.date).toISOString() : "");
			pushRow("Event Registrations", `Registration ${n} - Location`, r.eventId?.location || "");
			pushRow("Event Registrations", `Registration ${n} - Type`, r.registrationType || "");
			pushRow("Event Registrations", `Registration ${n} - Status`, r.registrationStatus || "");
			pushRow("Event Registrations", `Registration ${n} - Payment Status`, r.paymentStatus || "");
			pushRow("Event Registrations", `Registration ${n} - Attendee Count`, r.attendeeCount || 1);
			pushRow("Event Registrations", `Registration ${n} - Checked In`, r.checkedIn ? "Yes" : "No");
			pushRow("Event Registrations", `Registration ${n} - Donation Amount`, r.donationAmount || 0);
		});

		// Attendance Records (using actual schema fields: memberEmail, checkInTime, checkInSource)
		attendance.forEach((a, idx) => {
			const n = idx + 1;
			pushRow("Attendance Records", `Attendance ${n} - Event`, a.eventId?.title?.en || a.eventId?.title || "");
			pushRow("Attendance Records", `Attendance ${n} - Check-in Time`, a.checkInTime ? new Date(a.checkInTime).toISOString() : "");
			pushRow("Attendance Records", `Attendance ${n} - Event Date`, a.eventId?.date ? new Date(a.eventId.date).toISOString() : "");
			pushRow("Attendance Records", `Attendance ${n} - Location`, a.eventId?.location || "");
			pushRow("Attendance Records", `Attendance ${n} - Attendee Type`, a.attendeeType || "");
			pushRow("Attendance Records", `Attendance ${n} - Attendee Count`, a.attendeeCount || 1);
			pushRow("Attendance Records", `Attendance ${n} - Check-in Source`, a.checkInSource || "");
		});

		// Store Orders
		orders.forEach((o, idx) => {
			const n = idx + 1;
			pushRow("Orders", `Order ${n} - ID`, o._id || "");
			pushRow("Orders", `Order ${n} - Date`, o.createdAt ? new Date(o.createdAt).toISOString() : "");
			pushRow("Orders", `Order ${n} - Total`, `${o.total} ${o.currency || "NOK"}`);
			pushRow("Orders", `Order ${n} - Status`, o.status || "");
			pushRow("Orders", `Order ${n} - Payment Status`, o.paymentStatus || "");
			pushRow("Orders", `Order ${n} - Payment Method`, o.paymentMethod || "");
			pushRow("Orders", `Order ${n} - Items Count`, Array.isArray(o.items) ? o.items.length : 0);
			pushRow("Orders", `Order ${n} - Notes`, o.notes || "");
		});

		// Contact Form Messages
		messages.forEach((m, idx) => {
			const n = idx + 1;
			pushRow("Contact Messages", `Message ${n} - Date`, m.createdAt ? new Date(m.createdAt).toISOString() : "");
			pushRow("Contact Messages", `Message ${n} - Content`, m.message || "");
		});

		// Internal Portal Messages
		internalMessages.forEach((im, idx) => {
			const n = idx + 1;
			const direction = String(im.sender) === String(membership._id) ? "Sent" : "Received";
			pushRow("Portal Messages", `Message ${n} - Direction`, direction);
			pushRow("Portal Messages", `Message ${n} - Date`, im.createdAt ? new Date(im.createdAt).toISOString() : "");
			pushRow("Portal Messages", `Message ${n} - Subject`, im.subject || "");
			pushRow("Portal Messages", `Message ${n} - Type`, im.type || "");
			pushRow("Portal Messages", `Message ${n} - Content`, im.content || "");
		});

		// Pujari Profile (if applicable)
		if (pujariProfile) {
			pushRow("Pujari Profile", "Name", pujariProfile.name || "");
			pushRow("Pujari Profile", "Email", pujariProfile.email || "");
			pushRow("Pujari Profile", "Phone", pujariProfile.phone || "");
			pushRow("Pujari Profile", "Languages", Array.isArray(pujariProfile.languages) ? pujariProfile.languages.join(", ") : "");
			pushRow("Pujari Profile", "Active", pujariProfile.isActive ? "Yes" : "No");
		}

		// Election Participation (ballot choices are strictly anonymous and never stored against member identity)
		voterParticipation.forEach((vp, idx) => {
			const n = idx + 1;
			pushRow("Election Participation", `Participation ${n} - Election`, vp.electionId?.title || "");
			pushRow("Election Participation", `Participation ${n} - Tenure`, vp.electionId?.tenureLabel || "");
			pushRow("Election Participation", `Participation ${n} - Verification Method`, vp.verificationMethod || "");
			pushRow("Election Participation", `Participation ${n} - Voted At`, vp.votedAt ? new Date(vp.votedAt).toISOString() : "");
			pushRow("Election Participation", `Participation ${n} - Ballot Choices`, "Stored anonymously in a separate collection and not linked to your identity");
		});

		// Election Candidate Entries
		candidateElections.forEach((el) => {
			const ownEntries = (el.candidates || []).filter(
				(c) => String(c.membershipRef) === String(membership._id),
			);
			ownEntries.forEach((c, idx) => {
				const n = idx + 1;
				pushRow("Election Candidacy", `${el.title} - Entry ${n} Status`, c.status || "");
				pushRow("Election Candidacy", `${el.title} - Entry ${n} Manifesto`, c.manifesto || "");
			});
		});

		const csvContent = csvRows.join("\n");
		const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
		const filename = `my-data_${timestamp}.csv`;

		return new NextResponse(csvContent, {
			headers: {
				"Content-Type": "text/csv; charset=utf-8",
				"Content-Disposition": `attachment; filename="${filename}"`,
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch (error) {
		console.error("Error downloading user data:", error);
		return NextResponse.json(
			{ error: "Failed to download user data" },
			{ status: 500 },
		);
	}
}
