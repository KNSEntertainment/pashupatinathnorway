import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import PrivacyPolicy from '@/models/PrivacyPolicy.Model';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { canAccessWebContent } from '@/lib/roles';

// GET - Fetch current privacy policy content (non-destructively merges missing GDPR sections)
export async function GET() {
  try {
    await connectDB();
    
    const privacyPolicy = await PrivacyPolicy.getCurrentPrivacyPolicy();
    const defaults = getDefaultPrivacyPolicy();
    
    if (!privacyPolicy) {
      // Return default privacy policy if none exist
      return NextResponse.json({
        success: true,
        data: defaults
      });
    }

    // Preserve all existing DB fields untouched; only fill newly introduced GDPR sections if missing
    const merged = {
      ...defaults,
      ...privacyPolicy,
      specialCategoryNotice: privacyPolicy.specialCategoryNotice || defaults.specialCategoryNotice,
      cookiesAndStorage: privacyPolicy.cookiesAndStorage || defaults.cookiesAndStorage,
    };
    
    return NextResponse.json({
      success: true,
      data: merged
    });
  } catch (error) {
    console.error('Error fetching privacy policy:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch privacy policy'
    }, { status: 500 });
  }
}

// POST - Explicit admin-only action to load the latest GDPR default policy into the DB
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
    const defaults = getDefaultPrivacyPolicy();
    const saved = await PrivacyPolicy.upsertPrivacyPolicy(defaults, session.user.id);

    return NextResponse.json({
      success: true,
      data: saved,
      message: 'Privacy policy updated with GDPR defaults'
    });
  } catch (error) {
    console.error('Error resetting privacy policy defaults:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to reset privacy policy defaults'
    }, { status: 500 });
  }
}

// PUT - Update privacy policy content (admin only)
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
    
    const privacyPolicy = await PrivacyPolicy.upsertPrivacyPolicy(content, session.user.id);
    
    return NextResponse.json({
      success: true,
      data: privacyPolicy,
      message: 'Privacy policy updated successfully'
    });
  } catch (error) {
    console.error('Error updating privacy policy:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to update privacy policy'
    }, { status: 500 });
  }
}

// Default privacy policy structure (GDPR & Norwegian Personal Data Act / Personopplysningsloven compliant)
function getDefaultPrivacyPolicy() {
  return {
    title: "Privacy Policy",
    lastUpdated: "December 2026",
    introduction:
      "This Privacy Policy explains how Pashupatinath Norway Temple (Organization Number: 926 499 211) collects, uses, stores, shares, and protects your personal data when you visit www.nepalihindu.no, apply for membership, make a donation, book a puja or temple hall, purchase from our store, register for events, participate in community elections, or contact us. We process personal data in strict compliance with the EU General Data Protection Regulation (GDPR), the Norwegian Personal Data Act (Personopplysningsloven), and applicable Norwegian sector laws including the Religious Communities Act (Trossamfunnsloven) and the Bookkeeping Act (Bokføringsloven).",
    specialCategoryNotice: {
      title: "Special Category Data & National Identity Numbers",
      content:
        "Because Pashupatinath Norway Temple is a registered Hindu religious community in Norway, membership records inherently reveal religious beliefs, which are classified as special category personal data under GDPR Article 9(1). We process this data solely under GDPR Article 9(2)(d) (legitimate activities of a non-profit religious organization with appropriate safeguards), Article 9(2)(a) (explicit consent where applicable), and Article 9(2)(g) (substantial public interest under Norwegian law). National identity numbers (fødselsnummer / D-nummer) are processed strictly in accordance with Section 12 of the Norwegian Personal Data Act, where there is an objective need for unambiguous identification—specifically for statutory verification with Brønnøysundregistrene / Statsforvalteren (to prevent double membership and validate public grants) and for tax-deductible donation reporting to Skatteetaten when requested by a donor."
    },
    informationWeCollect: {
      title: "1. What Personal Data We Collect",
      description:
        "We collect only the personal data necessary for the specific feature or service you use:",
      items: [
        {
          title: "Membership & Household Information",
          description:
            "Full name, email address, phone number, residential address, postal code, city, bydel/kommune/fylke (derived from postal code lookup), Norwegian 11-digit personal number (fødselsnummer or D-nummer), membership ID, membership type/status, board/advisor role and term history, optional profile photo, terms agreement timestamp, and—where you register a child under 15—the child's name, personal number, and parent contact details."
        },
        {
          title: "Verification & Account Security Data",
          description:
            "Hashed passwords (never stored in plain text), email verification tokens, password setup/reset tokens, short-lived one-time passcodes (OTPs) for SMS/email verification, Brønnøysundregistrene (Brreg) verification status and reason codes, and session cookies necessary to keep you signed in."
        },
        {
          title: "Donations & Tax Deduction Data",
          description:
            "Donor name (or anonymous flag), email address, phone number, optional residential address, donation amount, currency, purpose/cause/event, message, payment provider reference IDs (Stripe or Vipps MobilePay), and—if you opt for tax deduction reporting—your personal number (encrypted at the application layer using AES-256-GCM) and generated tax ID."
        },
        {
          title: "Puja & Temple Hall Bookings",
          description:
            "Full name, email address, phone number, selected service/pujari/hall, date and time slot, home address (only for home-visit pujas), optional gotra or ritual notes, Samagri kit and membership indicator, payment/refund status, cancellation reason (if cancelled), and an encrypted reference for temporary gate keybox PINs where required."
        },
        {
          title: "Online Store Orders",
          description:
            "Customer name, email address, phone number, shipping address (city and postal code for physical items), ordered products/variants, quantities, totals, shipping/tax amounts, order notes, tracking number, and Stripe/Vipps payment status. Card details are handled exclusively by Stripe/Vipps and never stored on our servers."
        },
        {
          title: "Events, QR Passes & Attendance",
          description:
            "Registrant name, email, phone, address (optional), membership ID (if member), number of attendees and names of accompanying family members, check-in QR pass token, check-in timestamps, check-in source, and the staff account recording attendance."
        },
        {
          title: "Community Elections & Secret Ballot",
          description:
            "For candidates: name, membership ID, type, position, manifesto, optional photo, and review status. For voters: a participation log (VoterParticipation) recording only whether an eligible member has voted, verification method, and timestamp. Ballot choices (Vote) are stored in a strictly separate collection with no member ID, email, or name, using a random ID and day-only date to prevent linking choices back to any voter."
        },
        {
          title: "Communications & Newsletter",
          description:
            "Contact form submissions (name, email, message), newsletter subscriber email addresses, internal member-portal messages/replies/attachments, and broadcast delivery logs (email, SMS, or inbox delivery status)."
        },
        {
          title: "Technical & Security Audit Logs",
          description:
            "For security, fraud prevention, and accountability: IP address, browser user-agent, action performed, actor identity, reason, and masked phone verification records for sensitive administrative actions (such as exporting membership data or generating tax documents)."
        }
      ]
    },
    howWeUseInformation: {
      title: "2. Why We Collect It & Lawful Basis (GDPR Art. 6 & Art. 9)",
      description:
        "Every processing activity is tied to a documented purpose and lawful basis under GDPR and Norwegian law:",
      items: [
        {
          type: "Membership & Religious Community Administration",
          purpose:
            "Processing applications, managing family/children memberships, maintaining member cards, verifying eligibility with Brønnøysundregistrene/Statsforvalteren, and administering age-15 membership transitions. Lawful basis: Contract / membership agreement (Art. 6(1)(b)), legal obligation under Trossamfunnsloven (Art. 6(1)(c)), and religious organization safeguard (Art. 9(2)(d))."
        },
        {
          type: "Donations, Store Orders & Financial Compliance",
          purpose:
            "Processing payments via Stripe or Vipps MobilePay, issuing receipts, fulfilling store orders, managing refunds, preparing tax deduction reports (Skatteloven § 6-50), and maintaining statutory accounting records (Bokføringsloven). Lawful basis: Contract (Art. 6(1)(b)) and legal obligation (Art. 6(1)(c))."
        },
        {
          type: "Puja, Pujari & Hall Bookings",
          purpose:
            "Scheduling ceremonies, assigning pujaris, delivering confirmation emails and temporary gate keybox PINs by SMS, and handling cancellations/refunds via OTP verification. Lawful basis: Contract / performance of requested service (Art. 6(1)(b))."
        },
        {
          type: "Events, Check-In & Community Governance",
          purpose:
            "Managing event registrations, QR pass check-ins, capacity tracking, and conducting fair, secret-ballot board elections. Lawful basis: Contract / legitimate organizational interest (Art. 6(1)(b), Art. 6(1)(f)) and religious organization safeguard (Art. 9(2)(d))."
        },
        {
          type: "Communications, Newsletters & Birthday Wishes",
          purpose:
            "Responding to contact inquiries, sending essential service notices, and delivering newsletters, event announcements, or optional birthday greetings. Lawful basis: Consent (Art. 6(1)(a)) for newsletters and optional marketing/updates; legitimate interest or contract (Art. 6(1)(b)/(f)) for essential service notices and inquiry replies."
        },
        {
          type: "Public Recognition & Board Transparency",
          purpose:
            "Displaying Executive/Advisor names and titles on our Management page (legitimate interest for governance transparency, Art. 6(1)(f)) and displaying non-anonymous donations on our Donors page (explicit choice/consent, Art. 6(1)(a)—you can always select Anonymous)."
        },
        {
          type: "Security, Access Control & Auditability",
          purpose:
            "Preventing spam, abuse, duplicate voting, and unauthorized access using rate limiting, CAPTCHA verification, OTP verification for sensitive actions, and audit logs. Lawful basis: Legitimate interest (Art. 6(1)(f)) and legal obligation to secure personal data (Art. 6(1)(c), Art. 32)."
        }
      ]
    },
    dataProtection: {
      title: "3. Data Protection & Technical Security",
      description:
        "We apply proportionate technical and organizational measures under GDPR Article 32 to protect personal data against unauthorized access, alteration, loss, or leaks:",
      items: [
        "Encrypted transport & security headers: All traffic is served over HTTPS with HSTS, Content-Security-Policy (frame-ancestors 'self'), X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and restricted Permissions-Policy.",
        "Application-layer encryption: Sensitive fields including donation personal numbers and temple gate keybox PINs are encrypted using AES-256-GCM before storage in the database.",
        "Strong password hashing & short-lived tokens: Account passwords are hashed with bcrypt/bcryptjs. Verification codes and OTPs are short-lived and automatically purged from the database upon expiry (TTL indexes).",
        "Strict Role-Based Access Control (RBAC): Access is separated by role (admin, post, treasurer, web_update, pujari, member). Full membership lists, Brreg verification data, and elections administration are restricted exclusively to database-verified full admins.",
        "Step-up verification for data exports: Bulk exports of membership data or voters lists require a written reason, SMS OTP verification to the admin's pre-registered phone number, a single-use 5-minute export grant token, and a permanent audit log entry.",
        "Secret ballot isolation: Election ballots (Vote) are stored separately from voter participation logs (VoterParticipation) with random IDs and day-only timestamps so individual votes cannot be traced back to voters.",
        "Payment security: Card and wallet credentials are processed directly by PCI-DSS compliant providers (Stripe and Vipps MobilePay); we never receive or store raw card numbers.",
        "Offline & browser cache protection: Our PWA service worker explicitly excludes /api/, /dashboard, /profile, /checkout, /login, and password-setup routes from offline caching.",
        "Breach response procedure (GDPR Art. 33–34): If a personal data breach occurs that is likely to result in a risk to individuals, we will notify the Norwegian Data Protection Authority (Datatilsynet) within 72 hours and notify affected individuals without undue delay where there is high risk."
      ]
    },
    dataSharing: {
      title: "4. Who Can Access Your Data & International Transfers",
      description:
        "We never sell, rent, or trade your personal data. Access is strictly limited to authorized personnel, vetted service providers (data processors), and statutory authorities:",
      items: [
        {
          type: "Internal Access (Role-Based)",
          purpose:
            "Full Admin: membership administration, Brreg verification, elections, and audited exports. Post role: general operations, bookings, communications, and attendance (no access to membership lists/Brreg). Treasurer: financial dashboards, donations, tax documents, bookings, and communications. Web Update: website content, events, products, and attendance. Pujari: assigned booking details only. Members: their own profile, messages, and bookings."
        },
        {
          type: "Hosting & Database Processors",
          purpose:
            "Vercel (application hosting and serverless compute) and MongoDB (database storage), bound by Data Processing Agreements (DPAs) and industry-standard security controls."
        },
        {
          type: "Payment Processors",
          purpose:
            "Stripe (card payments and refunds for donations, store orders, and bookings) and Vipps MobilePay (Norwegian wallet payments for donations). Only transaction-necessary details are shared."
        },
        {
          type: "Communication & Media Processors",
          purpose:
            "Resend (transactional and broadcast email delivery), Twilio (SMS OTP codes, broadcast SMS, and gate keybox PINs), and Cloudinary (hosting uploaded photos, notices, publications, and attachments)."
        },
        {
          type: "Norwegian Public Authorities",
          purpose:
            "Brønnøysundregistrene (Brreg) / Statsforvalteren for statutory religious community membership verification under Trossamfunnsloven; Skatteetaten for tax-deductible donation reporting under Skatteloven § 6-50; and courts or law enforcement only where legally compelled."
        },
        {
          type: "Public Website Listings",
          purpose:
            "Current Executive and Advisor board members' names, positions, and membership type appear on the public Management page. Completed donations appear on the public Donors page (name, amount, date, message) only if you do NOT mark your donation as Anonymous."
        },
        {
          type: "International Transfers (GDPR Chapter V)",
          purpose:
            "Some cloud processors (such as Vercel, MongoDB, Stripe, Resend, Twilio, and Cloudinary) may process data in countries outside Norway/EEA, including the United States. Where this occurs, transfers are safeguarded through European Commission Standard Contractual Clauses (SCCs) and/or EU-U.S. Data Privacy Framework adequacy mechanisms."
        }
      ]
    },
    cookiesAndStorage: {
      title: "5. Cookies & Browser Storage",
      description:
        "We respect your privacy online and do not use third-party advertising networks, cross-site trackers, or behavioral analytics pixels.",
      items: [
        {
          title: "Strictly Necessary Session Cookie",
          description:
            "Used by NextAuth to authenticate signed-in users and protect accounts (expires after 24 hours). Strictly necessary cookies do not require prior marketing consent under Norwegian rules."
        },
        {
          title: "Functional Local Storage (localStorage)",
          description:
            "Stores your selected language preference (en/no/ne), dashboard sidebar state, PWA install prompt dismissal, and—if you use the offline member card feature—a temporary snapshot of your member card (name, ID, email, phone, photo) so you can present it offline at events. You can clear this anytime by signing out or clearing browser storage."
        },
        {
          title: "Temporary Session Storage (sessionStorage)",
          description:
            "Used briefly during Vipps donation redirect flows to confirm your payment status upon returning to the site, and cleared automatically once confirmation completes."
        }
      ]
    },
    dataRetention: {
      title: "6. How Long We Retain Your Data",
      description:
        "We follow GDPR storage limitation (Article 5(1)(e)) and keep personal data only as long as needed for its stated purpose or required by Norwegian law:",
      items: [
        "Active members & user accounts: Retained for the duration of your active membership or staff role.",
        "Cancelled/deleted membership accounts: Personal account and profile data are erased upon verified request—targeted within 48 hours and always within the 1-month GDPR deadline—except records we are legally required to retain.",
        "Financial, donation, booking & store order records: Retained for 5 years after the end of the financial year in accordance with the Norwegian Bookkeeping Act (Bokføringsloven § 13) and tax reporting rules (Skatteloven). Where an account is deleted, financial records remain archived strictly for statutory compliance and are no longer used for communications or community purposes.",
        "Brreg verification history & batches: Retained for up to 5 years for statutory grant verification and audit requirements under Trossamfunnsloven, after which personal numbers are purged or anonymized.",
        "Event registrations & attendance logs: Retained for up to 12 months after the event (or longer only in anonymized aggregate form for annual reporting).",
        "Community election records: VoterParticipation logs are kept for the duration of the election cycle and any statutory challenge period (up to 12 months after results are finalized). Anonymous Vote ballots contain no personal data.",
        "Contact inquiries: Retained for up to 12 months after the inquiry is resolved unless an ongoing legal or administrative matter requires longer storage.",
        "Newsletter subscriptions: Retained until you unsubscribe (effective immediately via the unsubscribe link or by contacting us).",
        "Security & admin audit logs: Retained for up to 24 months (or up to 5 years where linked to financial/statutory audits).",
        "OTPs & verification tokens: Automatically deleted upon expiry (2 to 15 minutes for OTPs; 24 hours to 7 days for email/password setup links)."
      ]
    },
    yourRights: {
      title: "7. Your Rights Under GDPR & How to Exercise Them",
      description:
        "Under GDPR Articles 15–22 and the Norwegian Personal Data Act, you have the following rights—free of charge. We will respond within 1 month (extendable by up to 2 months for complex requests, with notice):",
      items: [
        {
          title: "Right of Access (Art. 15)",
          description:
            "Request confirmation of whether we process your data and obtain a copy. Signed-in members can download their data directly via the Profile → Download My Data option, or email us."
        },
        {
          title: "Right to Rectification (Art. 16)",
          description:
            "Correct inaccurate or incomplete data directly in your member portal (including email change verification) or by emailing us."
        },
        {
          title: "Right to Erasure / 'Right to be Forgotten' (Art. 17)",
          description:
            "Cancel membership and request permanent deletion of your data via Profile → Delete Account (verified by SMS OTP) or by emailing us. Note that under Art. 17(3)(b), statutory accounting records (donations, orders, paid bookings) must still be retained for 5 years under Bokføringsloven."
        },
        {
          title: "Right to Restriction of Processing (Art. 18)",
          description:
            "Ask us to restrict processing of your data while we verify its accuracy or assess an objection."
        },
        {
          title: "Right to Data Portability (Art. 20)",
          description:
            "Receive the personal data you provided in a structured, machine-readable format (CSV) via the portal or by email request."
        },
        {
          title: "Right to Object & Withdraw Consent (Art. 21 & Art. 7(3))",
          description:
            "Withdraw consent at any time for newsletters (via the Unsubscribe link), optional birthday greetings, or non-anonymous donor listing, and object to processing based on legitimate interests."
        },
        {
          title: "Right to Lodge a Complaint (Art. 77)",
          description:
            "If you are dissatisfied with how we handle your personal data or rights request, please contact us first so we can resolve it promptly. You also have the right to complain to Datatilsynet (The Norwegian Data Protection Authority): www.datatilsynet.no | P.O. Box 458 Sentrum, 0105 Oslo, Norway | Phone: 22 39 69 00."
        }
      ]
    },
    childrensPrivacy: {
      title: "8. Children's Privacy & Automated Processing",
      content:
        "Under the Norwegian Religious Communities Act (Trossamfunnsloven) and GDPR rules, membership applications for children under 15 years of age must be submitted by a parent or legal guardian (verified via parent SMS OTP when adding a child to an existing membership). We collect only minimal information for children and do not provide separate portal logins under age 15. When a child reaches age 15, the system automatically transitions their membership record from Children to General/Active status so they can establish their own personal email and account credentials—this is the only automated workflow on the platform and involves no profiling or decisions producing adverse legal effects under GDPR Article 22."
    },
    policyUpdates: {
      title: "9. Policy Updates",
      content:
        "We review and update this Privacy Policy whenever our services, processors, or legal obligations change. Any material changes will be posted on this page with an updated 'Last Updated' date and communicated to active members by email at least 30 days before taking effect."
    },
    contact: {
      title: "10. Data Controller & Contact Details",
      description:
        "If you have questions about this Privacy Policy, wish to exercise any of your GDPR rights, or want to report a privacy concern or potential security incident, please contact the Data Controller:",
      email: "norwaynepalihindutemple@gmail.com",
      website: "www.nepalihindu.no",
      organizationNumber: "926 499 211"
    }
  };
}
