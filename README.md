# Pashupatinath Norway Temple

A multilingual community, temple services, membership, and financial management platform for **Pashupatinath Norway Temple**, built with Next.js App Router, MongoDB, NextAuth, Stripe, and `next-intl`.

## Overview

The platform serves temple devotees, members, Pujaris, and administrators in Norway across three languages (**English**, **Nepali**, and **Norwegian**), providing:

- **Temple & Booking Services** - Online Puja, Temple Hall, and Combined bookings with slot availability, Stripe checkout, automatic income sync, Pujari assignment/availability, and OTP-verified self-service cancellation.
- **Membership, Children & BRREG Verification** - Adult (`General`, `Active`, `Executive`, `Advisor`) and `Children` (under 15, with parent SMS-OTP verification) memberships, age-out promotion, Brønnøysundregistrene (BRREG) verification dashboard, CSV/Excel exports, and member portal (ID card with offline PWA cache, events, publications, account deletion OTP).
- **Tenure Voting & Elections** - End-to-end automated election platform (`draft` → `nomination` → `voting` → `closed` → `results_published`), self-nomination & admin review, strict secret ballots (session login + email OTP for all adult members), sealed tallies, tie-break resolution, 1-click board handover, and configurable PDF voter rolls.
- **Event QR Passes & Attendance** - Event registration QR passes (emailed & available in My Events), unified QR/walk-in check-in scanner, and live headcount tracking across all dashboard staff roles.
- **Financial Management** - Budgets, Income, Expenses, Donations (Stripe & Vipps checkout/webhooks, bulk upload & tax deduction reports), Event Financials, and Executive financial summaries.
- **Communication, PWA & Content** - Targeted member broadcasts, Notices with photo lightbox, clickable links, and `.ics` calendar export, Contact Messages, Newsletter Subscribers, Hero/About/Events/Festivals/Rituals/Causes/Store, and installable PWA with iOS-style mobile quick navigation.
- **Role-Based Access Control (RBAC)** - Single-source-of-truth role system (`admin`, `post`, `treasurer`, `web_update`, `user`, `member`).

---

## Recent Changes (Dec 16 – Dec 18, 2026)

### 0. Voting System Security Hardening (Dec 18, 2026)
- **Cryptographic Tokens, OTPs & Anti-Brute-Force**:
  - Removed hardcoded secret fallback in `lib/election.ts` (fail-closed `ELECTION_TOKEN_SECRET` or domain-separated HKDF-style HMAC key derived from `NEXTAUTH_SECRET`), shortened verification token TTL to 15 minutes, added `jti`-based single-use token consumption (`ConsumedElectionToken`, `lib/electionRateLimit.ts`), and upgraded ballot receipt codes to 64-bit random hex.
  - Switched OTP storage to keyed HMAC-SHA256 hashes, enforced MongoDB-backed IP rate limits (`/otp`, `/vote`, `/candidates`), atomic 60-second resend cooldowns + hourly caps (`ElectionRateLimit`), constant-time `personalNumber` matching (`crypto.timingSafeEqual`), a 5-attempt lockout on shared-email personal number checks, and post-OTP `VoterParticipation` checks so unauthenticated callers cannot probe whether a member has voted.
- **Secret Ballot Anonymity & Atomic Transactions**:
  - Removed timing correlation between `VoterParticipation` and `Vote` by generating random 12-byte `Vote._id` values (no embedded timestamp/counter), storing UTC day-granularity `castAt`, and omitting `votedAt` from `/api/elections/[id]/voters`.
  - Wrapped single-use token consumption, `VoterParticipation` claiming, and anonymous `Vote` creation in a MongoDB ACID transaction (with standalone-node rollback fallback).
- **Election Phase Immutability, CSRF, Admin Verification & Audit Logs**:
  - Locked `positions`, `eligibleVoterTypes`, `requireBrregVerified`, candidate roster edits/deletions, and backward phase transitions once voting begins or ballots are cast (`app/api/elections/[id]/route.ts`, `candidates/route.ts`), and strictly validated `tieBreakWinners` only when `closed` at an actual cutoff tie.
  - Added same-origin & `application/json` CSRF enforcement (`lib/requestSecurity.ts`), atomic board-transition locking (`transition-board/route.ts`), a 5-minute same-phase notification cooldown (`notify/route.ts`), DB-backed admin role re-verification in `requireMembershipAdmin()`, and `AuditLog` tracking (`lib/electionAudit.ts`).
  - Added minimal `/api/membership?scope=voting` directory projection (excluding `personalNumber`), post-vote kiosk state clearing in `ElectionVotingPortal.tsx`, and `Strict-Transport-Security` / baseline `Content-Security-Policy` headers in `next.config.mjs`.

### 1. Tenure Voting & Elections System
- **Dedicated Admin, Member & Public Portals**:
  - Added **Voting & Elections** (`/[locale]/dashboard/voting`, restricted to `admin`), **Voting** in the Member Portal (`/[locale]/profile/voting`), and a public **Email-OTP Voting Portal** (`/[locale]/vote`) so `General` members (without login passwords) and all approved adult members can participate.
- **End-to-End Automated Lifecycle**:
  - Supports scheduled or manual phases (`draft` → `nomination` → `voting` → `closed` → `results_published` → `archived`), 1-click standard temple board template (`STANDARD_BOARD_POSITIONS`), self-nominations with admin approval queue + direct admin candidate additions, and 1-click voter email broadcasts (`/api/elections/[id]/notify`).
  - **Strict Secret Ballot & Anti-Cheating Hardening**: Separates `VoterParticipation` (unique `{ electionId, memberId }` index) from anonymous `Vote` records, seals candidate tallies until voting closes, enforces atomic OTP attempt limits (`ElectionOtp`), requires private 11-digit personal number disambiguation for shared household emails (`selectSharedEmailVoter`), and defaults to one active nomination per candidate.
  - **1-Click Board Transition & Voters List PDF**: Automatically archives outgoing `Executive`/`Advisor` board members into `ManagementHistory` and promotes elected winners (`/api/elections/[id]/transition-board`), plus generates configurable official **Voters List PDFs** (`lib/votersListPdf.ts`, `lib/votersList.ts`, `/api/elections/[id]/voters`) filtered by membership type, ballot status, and BRREG verification, with optional AGM check-in signature columns.

### 2. Event QR Passes & Role-Wide Attendance
- **Event Check-In Passes**: Added HMAC-verified Event Registration QR passes (`lib/eventPass.ts`), automatic QR pass emails (`lib/email.ts`), QR ticket display in `/profile/my-events` & `/dashboard/my-events`, and `/dashboard/event-registrations` (`EventRegistrationsManager.tsx`).
- **Unified Attendance Scanner & Cross-Role Access**: Added `lib/attendanceCheckin.ts` and `/api/attendance/checkin` supporting Event QR passes, Member ID Card QRs, pre-registered attendee lists, and walk-in member search. Moved **Attendance** under **Events & Activities** (`DashboardMenuItems.tsx`) and enabled `/dashboard/attendance` for all dashboard staff roles (`admin`, `post`, `treasurer`, `web_update`) via `canAccessAttendance()` / `requireAttendanceAccess()`.

### 3. Parent-Verified Child Membership & Shared-Email Resets
- Added SMS-OTP verified child registration for parents (`/api/membership/parent-child/request-otp`, `verify-otp`, `/api/membership/parent-child`, `lib/membership/parentVerification.ts`, `useParentAddChild.ts`).
- Added shared-email disambiguation for password resets (`selectMatchingMemberForReset` in `lib/membership/rules.ts`).

### 4. Vipps Donations, Booking Income Sync & Communication Auth
- Updated Vipps donation webhook, capture, payment-status sync, confirmation emails (`lib/vippsDonation.ts`), and enhanced `/dashboard/donations` details view.
- Added idempotent booking-to-income synchronization (`lib/bookingIncomeSync.ts`, `lib/bookingIncomeSpec.ts`).
- Secured `/api/contact` and `/api/contact/[id]` with `requireCommunicationAccess()`.

### 5. PWA, Mobile Quick Nav & Content Improvements
- Added installable **PWA** support (`app/manifest.ts`, `public/sw.js`, `PwaProvider.tsx`, `PwaInstallBanner.tsx`, `/offline`, `/quick` Quick Access Hub, offline Member ID card caching in `lib/pwaMemberCardCache.ts`) and iOS-style bottom `MobileQuickNav.tsx`.
- Added automatic clickable URLs in notices & events (`LinkifiedText.tsx`), festival attachment helpers (`lib/attachEventFestivals.js`), and Hero/About/Events timeline refinements.

---

## Earlier Changes (Dec 4 – Dec 15, 2026)

### 1. Role-Based Access Control (RBAC) & Authentication
- **New `treasurer` (`Treasurer`) role**:
  - Restricted to **Financials** (Financial Dashboard, Budget, Income, Expenses, Donations + Bulk Upload, Event Financials, Tax Document), **Booking & Pujari** (Booking Catalog & Rates, Poojaris, All Bookings), and **Communication** (Broadcast, Contact Messages, Notices, Subscribers).
  - Automatically redirects `/dashboard` and login to `/${locale}/dashboard/financial-dashboard` and blocks access to all other dashboard pages and admin APIs.
- **New `web_update` (`Web Update`) role**:
  - Restricted to **Page Contents** (Hero Section, About Us, Mission & Vision, Values, Publications, Products), **Events & Activities** (Events, Festivals, Rituals, Causes), and **Profile Settings**.
  - Automatically redirects `/dashboard` and login to `/${locale}/dashboard/hero`, enables inline page-content editing (`AddSection`, `EditableText`), and blocks non-content/event dashboard pages and APIs.
- **New `post` (`Post`) role**:
  - Added general dashboard role with full dashboard/content access except Membership, BRREG verification, and Membership Bulk Upload routes/APIs.
- **Auth & User lookup fixes**:
  - Fixed case-insensitive and trimmed email lookup in `app/api/auth/[...nextauth]/options.js` so users registered with normalized lowercase emails can log in regardless of email casing/whitespace, and normalized email updates in `app/api/users/[id]/route.js`.
  - Centralized role configuration, menu visibility (`canAccessDashboardMenuItem`), route guards (`isRestrictedDashboardPath`), and unit tests in `lib/roles.ts`, `lib/roles.test.ts`, and `lib/apiAuth.ts`.

### 2. Booking & Pujari System
- **Public booking flows**:
  - Added `/booking`, `/booking/pujari`, `/booking/hall`, `/booking/combined`, `/demo-booking/success`, `/booking/cancel`, and `/cancellation-policy` with main navigation submenu integration.
  - Built `DemoBookingSection` and `CancelBookingPanel` with warm temple UI styling (`AGENTS.md`), real-time availability checks (`/api/booking/availability`), Stripe checkout (`/api/demo-booking/checkout`, `/api/stripe/webhook`), and OTP-verified cancellation (`/api/booking/cancel/request-otp`, `verify-otp`, `confirm`).
- **Pujari & Admin management**:
  - Added member Pujari portal pages (`/profile/pujari-availability`, `/profile/pujari-bookings`) and APIs (`/api/pujari/me`, `/api/pujari/availability`, `/api/pujari/bookings`, `/api/pujari/bookings/[id]/respond`).
  - Added admin booking & Pujari management (`/dashboard/booking-management`, `/dashboard/pujaris`, `/dashboard/bookings`) and APIs (`/api/admin/booking-catalog`, `/api/admin/pujaris`, `/api/admin/bookings`).
  - Added data models: `Booking`, `BookingConfig`, `PujaService`, `Pujari`, `TempleSpace`.

### 3. Financials (Income & Expense Management)
- Fixed `IncomeManagement.tsx` and `ExpenseManagement.tsx` defaulting `sourceType` / `expenseCategory` to `"other"` (which caused creating records with the first category `"Government Grants Religious Communities Act"` / `"Salary Expenses"` to fail Mongoose enum validation).
- Normalized populated `eventId` / `budgetId` objects and legacy categories on edit, switched to mounted `@/hooks/use-toast` notifications so API errors surface in the UI, and returned `400` validation errors in `/api/income`.

### 4. Membership, BRREG Verification & Children Memberships
- **Children membership (`< 15` years)**:
  - Added `Children` membership type (`ADULT_MINIMUM_AGE = 15`), duplicate-child prevention during registration, automatic promotion workflow (`.github/workflows/promote-aged-out-children.yml`, `/api/membership/promote-aged-out-children`), and migration script (`scripts/migrate-children-membership.js`).
- **BRREG verification & search**:
  - Added `BrregDashboardPanel` (`/dashboard/brreg-verification`), `BrregVerificationBatch` model, and APIs (`/api/membership/brreg-dashboard`, `/api/membership/brreg-apply`, `/api/membership/verification-crosscheck`, `/api/membership/flag-unverified`, `/api/membership/send-approval-emails`).
  - Expanded membership search (including search by personal number / `fødselsnummer`) and added `fødselsnummer` support in CSV/Excel exports.
- **Birthday wishes & account deletion**:
  - Added birthday selection logic (`lib/membership/birthdays.ts`, `/api/email/send-daily-birthday-wishes`, `.github/workflows/birthday-wishes.yml`).
  - Added OTP-verified self-service account deletion (`/api/user/delete-account/send-otp`, `/api/user/delete-account`, `DataManagement.tsx`).

### 5. Communication, Notices & UI/Security Hardening
- **Communication & Notices**:
  - Added broadcast audience filtering (`lib/broadcastFilters.js`), notice photo lightbox (`NoticePhotoLightbox.tsx`), homepage notices preview (`NoticesPreview.tsx`), and `.ics` calendar export (`/api/notices/[id]/calendar`, `AddToCalendarButton.tsx`).
- **Temple loading indicator**:
  - Replaced generic loaders with `public/temple-loader.svg` in `UniversalLoader.tsx` across public, profile, and dashboard pages.
- **Security & deployment updates**:
  - Tightened authorization, validation, and data projection across membership, donations, Vipps/Stripe/store checkout, captcha verification, and user endpoints, and updated `.github/workflows/deploy.yml`.

---

## Tech Stack

### Frontend
- **Framework**: Next.js 15.1.9 (App Router)
- **Language**: TypeScript & JavaScript (React 18)
- **Styling**: Tailwind CSS + Radix UI primitives
- **Icons**: Lucide React
- **Charts**: Recharts
- **Internationalization**: `next-intl` (`en`, `ne`, `no`)

### Backend
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: NextAuth.js (JWT strategy + Credentials provider)
- **Media Storage**: Cloudinary
- **Payments**: Stripe & Vipps
- **Email / SMS**: Resend / Nodemailer / Twilio

### Tooling
- **PDF & QR**: `jspdf`, `jspdf-autotable`, `qrcode`, `qrcode.react`, `qr-scanner`
- **Linting & Types**: ESLint, TypeScript
- **Testing**: Jest / Node assert unit tests (`lib/roles.test.ts`, `lib/election.test.ts`, `lib/eventPass.test.ts`, `lib/bookingIncomeSync.test.ts`, `lib/membership/membership.test.ts`, `lib/calendar.test.ts`, `lib/broadcastFilters.test.ts`)
- **CI/CD & Deployment**: GitHub Actions, Docker

---

## Project Structure

```text
pashupatinathnorway/
├── app/
│   ├── [locale]/              # Internationalized routes (en, no, ne)
│   │   ├── (auth)/            # Login & password flows
│   │   ├── booking/           # Puja, Hall, Combined & cancellation routes
│   │   ├── dashboard/         # Role-scoped Admin / Treasurer / Web Update dashboard
│   │   ├── donate/            # Donations & donation reports
│   │   ├── events/            # Events & registrations
│   │   ├── membership/        # Membership application & details
│   │   ├── notices/           # Notices listing & calendar export
│   │   ├── profile/           # Member, Pujari & Voting portal
│   │   ├── quick/             # PWA quick access hub
│   │   ├── store/             # Temple store & checkout
│   │   └── vote/              # Public Email-OTP voting & nomination portal
│   └── api/                   # Next.js API Route Handlers
├── components/                # UI, admin, booking, membership, pwa & voting components
├── lib/                       # Roles, apiAuth, requestSecurity, booking, election, electionRateLimit, electionAudit, eventPass, membership, email, encryption
├── models/                    # Mongoose schemas (User, Membership, Election, Vote, VoterParticipation, ConsumedElectionToken, ElectionRateLimit, Booking, Income, etc.)
├── messages/                  # i18n translations (en.json, no.json, ne.json)
├── public/                    # Static assets (including temple-loader.svg)
├── scripts/                   # Maintenance & migration scripts
└── types/                     # Shared TypeScript definitions
```

---

## User Roles & Permissions

Defined in `lib/roles.ts`:

| Role | Label | Dashboard Access | Scope |
| :--- | :--- | :--- | :--- |
| `admin` | Admin | `/dashboard` | Full access including Memberships, BRREG, Bulk Upload, Elections & Voting, Attendance, Users, and Audit Logs |
| `post` | Post | `/dashboard` | Full dashboard access (incl. Attendance) except Membership / BRREG / Bulk Upload / Elections management |
| `treasurer` | Treasurer | `/dashboard/financial-dashboard` | Financials (incl. Donation Bulk Upload), Attendance, Booking & Pujari, Communication |
| `web_update` | Web Update | `/dashboard/hero` | Page Contents, Events & Activities (incl. Attendance), Profile Settings |
| `user` | User | `/profile` | Standard non-admin user account |
| `member` | Member | `/profile` | Approved temple member (Executive members also get Financial Summary access; active Pujaris get Pujari portal routes) |

---

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB database
- Cloudinary account (media uploads)
- Stripe / Vipps credentials (payments & bookings)
- Email / SMS provider credentials

### Installation

1. **Install dependencies**

```bash
npm install
```

2. **Configure environment variables**

Create `.env.local` with your database, NextAuth, Cloudinary, Stripe, email, and base URL configuration:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/database
NEXTAUTH_SECRET=your-secret-key
ELECTION_TOKEN_SECRET=your-dedicated-election-hmac-secret # Optional; derives domain-separated key from NEXTAUTH_SECRET if omitted
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

3. **Run the development server**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts

```bash
npm run dev      # Start development server
npm run build    # Production build
npm start        # Start production server
npm run lint     # Run ESLint
npm test         # Run Jest test suite
```
