# Pashupatinath Norway Temple

A multilingual community, temple services, membership, and financial management platform for **Pashupatinath Norway Temple**, built with Next.js App Router, MongoDB, NextAuth, Stripe, and `next-intl`.

## Overview

The platform serves temple devotees, members, Pujaris, and administrators in Norway across three languages (**English**, **Nepali**, and **Norwegian**), providing:

- **Temple & Booking Services** - Online Puja, Temple Hall, and Combined bookings with slot availability, Stripe checkout, Pujari assignment/availability, and OTP-verified self-service cancellation.
- **Membership & BRREG Verification** - Adult (`General`, `Active`, `Executive`, `Advisor`) and `Children` (under 15) memberships, age-out promotion, Brønnøysundregistrene (BRREG) verification dashboard, CSV/Excel exports, and member portal (ID card, events, publications, account deletion OTP).
- **Financial Management** - Budgets, Income, Expenses, Donations (including bulk upload & tax deduction reports), Event Financials, and Executive financial summaries.
- **Communication & Notices** - Targeted member broadcasts (with scheduling and filtering), Notices with photo lightbox and `.ics` calendar export, Contact Messages, and Newsletter Subscribers.
- **Content & Activities** - Hero slides, About Us, Mission & Vision, Values, Publications, Store Products, Events, Festivals, Rituals, and Causes.
- **Role-Based Access Control (RBAC)** - Single-source-of-truth role system (`admin`, `post`, `treasurer`, `web_update`, `user`, `member`).

---

## Recent Changes (Past 7 Days: Dec 4 – Dec 9, 2026)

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
- **Linting & Types**: ESLint, TypeScript
- **Testing**: Jest / Node assert unit tests (`lib/roles.test.ts`, `lib/membership/membership.test.ts`, `lib/calendar.test.ts`, `lib/broadcastFilters.test.ts`)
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
│   │   ├── profile/           # Member & Pujari portal
│   │   └── store/             # Temple store & checkout
│   └── api/                   # Next.js API Route Handlers
├── components/                # UI, admin, booking, membership & layout components
├── lib/                       # Roles, apiAuth, booking, membership, email, encryption
├── models/                    # Mongoose schemas (User, Membership, Booking, Income, Expense, etc.)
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
| `admin` | Admin | `/dashboard` | Full access including Memberships, BRREG, Bulk Upload, Users, and Audit Logs |
| `post` | Post | `/dashboard` | Full dashboard access except Membership / BRREG / Bulk Upload management |
| `treasurer` | Treasurer | `/dashboard/financial-dashboard` | Financials (incl. Donation Bulk Upload), Booking & Pujari, Communication |
| `web_update` | Web Update | `/dashboard/hero` | Page Contents, Events & Activities, Profile Settings |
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
