import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Event from "@/models/Event.Model";
import EventRegistration from "@/models/EventRegistration.Model";
import Membership from "@/models/Membership.Model";
import mongoose from "mongoose";
import { requireAuthenticatedMember } from "@/lib/apiAuth";
import { hasAdminAccess, isDashboardStaff } from "@/lib/roles";
import { generateCheckInToken, generateRegistrationCode } from "@/lib/eventPass";
import { EventMode, sanitizeEventForViewer } from "@/lib/eventFormat";

// Define interfaces for better type safety
interface PopulatedEventRegistration {
  _id: mongoose.Types.ObjectId;
  eventId: {
    _id: mongoose.Types.ObjectId;
    eventname: string;
    eventdate: Date;
    eventtime: string;
    eventvenue: string;
    eventMode?: EventMode;
    onlineMeetingLink?: string;
    onlinePlatform?: string;
    meetingLinkRestricted?: boolean;
    eventdescription?: string;
    eventposterUrl?: string;
    memberPrice?: number;
    guestPrice?: number;
    maxAttendees?: number;
    registrationDeadline?: Date;
  };
  registrationType: string;
  registrationStatus: string;
  paymentStatus: string;
  attendeeCount: number;
  registrationId: string;
  checkInToken?: string;
  checkedIn?: boolean;
  checkedInAt?: Date;
  createdAt: Date;
  membershipRef?: {
    firstName: string;
    lastName: string;
    email: string;
    membershipId: string;
  };
}

interface PopulatedEvent {
  _id: mongoose.Types.ObjectId;
  eventname: string;
  eventdate: Date;
  eventtime: string;
  eventvenue: string;
  eventMode?: EventMode;
  onlineMeetingLink?: string;
  onlinePlatform?: string;
  meetingLinkRestricted?: boolean;
  eventdescription?: string;
  eventposterUrl?: string;
  memberPrice?: number;
  guestPrice?: number;
  maxAttendees?: number;
  registrationDeadline?: Date;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthenticatedMember();
    if (auth.response) return auth.response;

    await connectDB();
    const { searchParams } = new URL(request.url);
    const requestedEmail = searchParams.get('email')?.trim().toLowerCase();
    const sessionEmail = auth.session?.user?.email?.trim().toLowerCase() || "";
    const email = requestedEmail || sessionEmail;
    
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    if (!hasAdminAccess(auth.session?.user?.role) && email !== sessionEmail) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Check if user has an active membership
    const membership = await Membership.findOne({ 
      email: email,
      membershipStatus: "approved"
    });

    if (!membership) {
      return NextResponse.json({ 
        success: false, 
        error: "No active membership found. Please complete your membership registration first." 
      }, { status: 403 });
    }

    // Fetch all events sorted by date
    const allEvents = await Event.find({}).sort({ eventdate: 1 }).lean();

    // Fetch user's registrations
    const userRegistrations = await EventRegistration.find({
      $or: [
        { membershipRef: membership._id },
        { email: email }
      ]
    })
    .populate('eventId', 'eventname eventdate eventtime eventvenue eventMode onlineMeetingLink onlinePlatform eventdescription eventposterUrl memberPrice guestPrice maxAttendees registrationDeadline')
    .populate('membershipRef', 'firstName lastName email membershipId')
    .sort({ createdAt: -1 });

    // Backfill registrationId and checkInToken for legacy active registrations
    for (const reg of userRegistrations) {
      let dirty = false;
      if (!reg.registrationId) {
        reg.registrationId = generateRegistrationCode();
        dirty = true;
      }
      if (!reg.checkInToken) {
        reg.checkInToken = generateCheckInToken();
        dirty = true;
      }
      if (dirty) {
        await reg.save();
      }
    }

    // Categorize events
    const now = new Date();
    const activeEvents: PopulatedEventRegistration[] = [];
    const pastEvents: PopulatedEventRegistration[] = [];
    const upcomingEvents: PopulatedEvent[] = [];

    // Create a set of registered event IDs for quick lookup
    const registeredEventIds = new Set(
      userRegistrations
        .filter(reg => reg.eventId && reg.registrationStatus === "registered")
        .map(reg => reg.eventId._id.toString())
    );

    // Process registered events
    const registrations = userRegistrations as PopulatedEventRegistration[];
    registrations.forEach(registration => {
      if (registration.eventId && registration.eventId.eventdate) {
        const eventDate = new Date(registration.eventId.eventdate);
        if (eventDate >= now && registration.registrationStatus === "registered") {
          activeEvents.push(registration);
        } else if (eventDate < now) {
          pastEvents.push(registration);
        }
      }
    });

    // Process upcoming events (not registered yet) — sanitize paid meeting links for non-staff
    const isStaff = isDashboardStaff(auth.session?.user?.role);
    const events = allEvents.map((rawEvent) =>
      sanitizeEventForViewer(rawEvent as unknown as Record<string, unknown>, {
        canViewPaidLink: isStaff,
      }),
    ) as unknown as PopulatedEvent[];
    events.forEach(event => {
      const eventDate = new Date(event.eventdate);
      if (eventDate >= now && !registeredEventIds.has(event._id.toString())) {
        upcomingEvents.push(event);
      }
    });

    // Sort events by date
    activeEvents.sort((a, b) => new Date(a.eventId.eventdate).getTime() - new Date(b.eventId.eventdate).getTime());
    pastEvents.sort((a, b) => new Date(b.eventId.eventdate).getTime() - new Date(a.eventId.eventdate).getTime());
    upcomingEvents.sort((a, b) => new Date(a.eventdate).getTime() - new Date(b.eventdate).getTime());

    return NextResponse.json({
      success: true,
      data: {
        activeEvents,
        pastEvents,
        upcomingEvents
      }
    });

  } catch (error) {
    console.error("Error fetching member events:", error);
    return NextResponse.json({ 
      success: false, 
      error: "Failed to fetch member events" 
    }, { status: 500 });
  }
}
