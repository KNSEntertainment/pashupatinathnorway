import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Terms from '@/models/Terms.Model';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { canAccessWebContent } from '@/lib/roles';

// GET - Fetch current terms content (non-destructively merges missing GDPR/service sections)
export async function GET() {
  try {
    await connectDB();
    
    const terms = await Terms.getCurrentTerms();
    const defaults = getDefaultTerms();
    
    if (!terms) {
      // Return default terms if none exist
      return NextResponse.json({
        success: true,
        data: defaults
      });
    }

    // Preserve all existing DB fields untouched; only fill newly introduced sections if missing
    const merged = {
      ...defaults,
      ...terms,
      serviceTerms: terms.serviceTerms || defaults.serviceTerms,
      governingLaw: terms.governingLaw || defaults.governingLaw,
    };
    
    return NextResponse.json({
      success: true,
      data: merged
    });
  } catch (error) {
    console.error('Error fetching terms:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch terms'
    }, { status: 500 });
  }
}

// POST - Explicit admin-only action to load the latest GDPR default terms into the DB
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user || !canAccessWebContent(session.user.role)) {
      return NextResponse.json({
        success: false,
        error: 'Unauthorized - Admin access required'
      }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    if (body?.action !== 'reset-defaults') {
      return NextResponse.json({
        success: false,
        error: 'Unsupported action'
      }, { status: 400 });
    }

    await connectDB();
    const defaults = getDefaultTerms();
    const saved = await Terms.upsertTerms(defaults, session.user.id);

    return NextResponse.json({
      success: true,
      data: saved,
      message: 'Terms updated with GDPR defaults'
    });
  } catch (error) {
    console.error('Error resetting terms defaults:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to reset terms defaults'
    }, { status: 500 });
  }
}

// PUT - Update terms content (admin only)
export async function PUT(request) {
  try {
    const session = await getServerSession(authOptions);
    
    // Check if user is admin
    if (!session?.user || !canAccessWebContent(session.user.role)) {
      return NextResponse.json({
        success: false,
        error: 'Unauthorized - Admin access required'
      }, { status: 401 });
    }
    
    const { content } = await request.json();
    
    if (!content || typeof content !== 'object') {
      return NextResponse.json({
        success: false,
        error: 'Invalid content provided'
      }, { status: 400 });
    }
    
    await connectDB();
    
    const terms = await Terms.upsertTerms(content, session.user.id);
    
    return NextResponse.json({
      success: true,
      data: terms,
      message: 'Terms updated successfully'
    });
  } catch (error) {
    console.error('Error updating terms:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to update terms'
    }, { status: 500 });
  }
}

// Default terms structure (covers Membership, Donations, Bookings, Store, Events & Elections)
function getDefaultTerms() {
  return {
    title: "Terms and Conditions",
    subtitle: "Membership, Donations, Bookings, Events, Elections & Website Use — Effective December 2026",
    importantNotice:
      "BEFORE SUBMITTING A MEMBERSHIP APPLICATION, MAKING A DONATION, BOOKING A SERVICE, REGISTERING FOR AN EVENT, OR PARTICIPATING IN AN ELECTION ON WWW.NEPALIHINDU.NO, PLEASE READ THESE TERMS AND CONDITIONS. THEY GOVERN YOUR USE OF SERVICES PROVIDED BY PASHUPATINATH NORWAY TEMPLE (ORGANIZATION NUMBER: 926 499 211).",
    aboutOrganization:
      "Pashupatinath Norway Temple is a registered non-profit religious community in Norway (Organization Number: 926 499 211), operating under Norwegian law including the Religious Communities Act (Trossamfunnsloven). Our mission is to preserve and promote Nepali Hindu religion, culture, and community in Norway.\n\nMembership is completely free of charge. More information about our activities can be found at www.nepalihindu.no.",
    membershipTerms: {
      freeTitle: "Free Membership",
      free:
        "Membership in Pashupatinath Norway Temple is completely free. No membership fee is required to join or maintain your membership status.",
      ageTitle: "Age Requirements & Youth Transition",
      age:
        "Under the Norwegian Religious Communities Act (Trossamfunnsloven), membership applications for children under 15 years of age must be submitted by a parent or legal guardian (verified by SMS OTP when adding a child to an existing membership). When a member reaches 15 years of age, their membership transitions from Children status to General/Active status so they can independently manage their account and personal email.",
      individualTitle: "Individual Applications",
      individual:
        "Each person holds their own individual membership record. Parents or guardians register children separately through the designated child-registration flow—never by mixing another person's personal number into their own record.",
      accurateTitle: "Accurate Information & Brreg Verification",
      accurate:
        "You must provide accurate, complete, and current information—including your valid 11-digit Norwegian personal number (fødselsnummer or D-nummer)—and keep your contact details updated. Membership records are periodically verified against Brønnøysundregistrene (Brreg) / Statsforvalteren in accordance with Norwegian law.",
      singleTitle: "Single Religious Community Membership",
      single:
        "Under Norwegian law, you may only hold membership in one state-supported religious or life-stance community at a time. If you are already registered with another religious community, you must cancel that membership before joining ours."
    },
    serviceTerms: {
      title: "Donations, Bookings, Store, Events & Elections",
      donationsTitle: "Donations & Tax Deductions",
      donations:
        "Online donations are voluntary (minimum 50 NOK via Stripe or Vipps MobilePay) and are generally non-refundable once processed, except in cases of proven duplicate or erroneous charges. If you mark a donation as Anonymous, your name will not appear on the public Donors page. If you provide your personal number for Norwegian tax deduction reporting (Skatteloven § 6-50), it is encrypted with AES-256-GCM and used strictly for tax reporting.",
      bookingsTitle: "Puja & Temple Hall Bookings",
      bookings:
        "Bookings are confirmed upon payment and (where applicable) Pujari acceptance. Any temporary gate keybox PIN delivered by SMS is strictly confidential and must not be shared outside your booking party. Cancellations and refunds are governed by our Cancellation Policy (/cancellation-policy), including SMS OTP verification and the 48-hour / emergency 24-hour / under-24-hour tiers.",
      storeTitle: "Online Store Purchases",
      store:
        "Purchases of physical or digital goods from our online store are governed separately by our Sales Terms & Conditions (/sales-terms-and-conditions), in full compliance with Norwegian consumer protection legislation (Forbrukerkjøpsloven, Angrerettloven, and Ehandelsloven).",
      eventsTitle: "Events, QR Passes & Attendance",
      events:
        "Event registrations and QR entry passes are issued for the registered attendee(s) and accompanying family members only. Please notify us if you can no longer attend a limited-capacity event.",
      electionsTitle: "Community Elections & Secret Ballot",
      elections:
        "Eligible members are entitled to vote according to our bylaws and election notices. Each eligible member may vote once per election. Ballot choices are kept strictly anonymous and separate from voter participation logs. Any attempt to impersonate another voter, misuse OTP codes, or interfere with election integrity is strictly prohibited."
    },
    dataProtection:
      "We process personal data strictly in compliance with the EU General Data Protection Regulation (GDPR), the Norwegian Personal Data Act (Personopplysningsloven), Trossamfunnsloven, and the Bookkeeping Act (Bokføringsloven). We do not sell your personal data or use third-party advertising trackers.\n\nYou have the right to access, rectify, export (CSV), restrict, object to, or request erasure of your personal data at any time through your member portal or by contacting us, and you may complain to Datatilsynet (www.datatilsynet.no). Please read our Privacy Policy (/privacy-policy) for full details on what we collect, legal bases, processors, retention periods (including the mandatory 5-year accounting retention under Bokføringsloven), and security safeguards.",
    membershipRights: {
      participationTitle: "Participation Rights",
      participation:
        "Members have the right to participate in religious ceremonies, cultural events, festivals, and general meetings in accordance with our bylaws.",
      votingTitle: "Voting Rights",
      voting:
        "Eligible members have voting rights in organizational elections and general meetings as specified in our bylaws and election eligibility rules.",
      conductTitle: "Code of Conduct & Account Security",
      conduct:
        "Members and visitors must respect our religious and cultural traditions, treat others courteously, protect their login credentials and OTP codes, and refrain from sharing confidential temple information (such as gate keybox PINs or member directory details).",
      communicationTitle: "Communication",
      communication:
        "We send essential membership, booking, security, and election communications to the email address or phone number on your profile. Optional newsletters can be unsubscribed from at any time."
    },
    cancellation:
      "You may resign your membership or delete your portal account at any time, free of charge. Approved members can initiate OTP-verified account deletion directly from their Profile page, or send a written resignation request to norwaynepalihindutemple@gmail.com containing your full name and a clear statement that you wish to cancel your membership (do not send unencrypted personal numbers over email unless explicitly requested via a secure channel).\n\nWe aim to process cancellations within 48 hours and always within statutory deadlines. Please note that completed financial records (donations, store orders, and paid bookings) must be archived for 5 years after the end of the financial year under the Norwegian Bookkeeping Act (Bokføringsloven § 13), after which they are securely deleted or anonymized.",
    governingLaw:
      "These Terms and Conditions are governed by Norwegian law. Any dispute arising out of membership, website use, or non-consumer services shall first be sought resolved amicably with the temple board. If unresolved, disputes may be brought before Oslo District Court (Oslo tingrett), without limiting any mandatory consumer rights or mediation through Forbrukerrådet (www.forbrukerradet.no) where applicable.",
    modification:
      "We may update these Terms and Conditions to reflect changes in our services or Norwegian law. Material updates will be posted on this page with an updated effective date and communicated to active members by email at least 30 days before taking effect.",
    contact: {
      email: "norwaynepalihindutemple@gmail.com",
      website: "www.nepalihindu.no",
      organizationNumber: "926 499 211"
    }
  };
}
