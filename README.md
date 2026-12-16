# H.U ONE (حدباء ون) – Team Management System

A production-ready official website and integrated private internal team management platform for **H.U ONE (حدباء ون)** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase** (Auth, PostgreSQL with Row Level Security, and Storage).

- **Default language:** Arabic (`ar`, full RTL layout) with seamless toggle to English (`en`, LTR layout).
- **Private membership:** No public sign-up. Only administrators can create member accounts (via temporary initial password with forced change on first login, or via email invitation).
- **Deployment target:** Vercel (no separate Express backend).

---

## Key Features

1. **Official Public Website (`/`)**
   - Hero section with H.U ONE logo, bilingual team identity, and private portal entry.
   - About section (introduction, vision, mission, objectives) — fully manageable via admin CMS.
   - Announcements & news horizontal carousel with auto-advance, pause on hover, manual controls, and full-post reader modal backed directly by Supabase.
   - Activities & events showcase.
   - Footer with logo, contact details, validated social links, and copyright notice.
   - Strictly public-only data; visitors cannot view profiles or attendance records.

2. **Authentication & RBAC**
   - Supabase email/password authentication with persistent cookie sessions, middleware refresh, password reset (`/forgot-password` -> `/auth/callback` -> `/reset-password`), and forced password change (`/change-password`).
   - Safe redirect preservation (`?next=...`) with open-redirect sanitization.
   - Three roles: **Administrator**, **Team Supervisor** (configurable default permissions + per-supervisor overrides + optional department scope + assigned activities), and **Member**.
   - Privilege-escalation protection enforced at both API validation and PostgreSQL trigger (`guard_profile_update`) + RLS layers.

3. **Member Management (`/dashboard/members`)**
   - Create, edit, search (name, email, membership ID), filter (role, status), deactivate/reactivate, and view individual profiles & attendance histories.
   - Auto-generated unique membership IDs (`HU-0001`, `HU-0002`, ...) or custom admin-assigned IDs.
   - Deactivated members are blocked from signing in and rejected atomically during attendance registration.
   - Private `avatars` storage bucket served via short-lived signed URLs.

4. **QR-Based Attendance System**
   - Create/manage attendance sessions with status (`scheduled`, `active`, `closed`), optional link to an activity, QR mode (`fixed` or `dynamic`), rotation interval (15–300s), and optional expiration.
   - **Fixed QR:** Ideal for printing and PDF handouts. Note: a fixed QR code **does not** prevent remote sharing if photographed or forwarded.
   - **Dynamic QR:** Short-lived tokens that auto-rotate server-side (with a 15-second grace window to avoid scan-boundary drops) to reduce remote sharing.
   - **Token security:** 256-bit CSPRNG tokens. Only SHA-256 hashes are stored in `attendance_tokens`. Fixed QR tokens are stored encrypted with AES-256-GCM in a `service_role`-only `attendance_token_secrets` table so admins can reopen and download them without plaintext exposure.
   - **Exports per session:** Display live QR, copy attendance link, download PNG, download SVG, download branded A4 QR PDF poster, and open print-friendly A4 QR page (`/print/qr/[id]`).
   - **Token lifecycle:** Regenerate or revoke active tokens (immediately invalidating prior QR codes, logged in `audit_logs`).
   - **Dual scanning (shared atomic server-side logic):**
     - **In-app scanner (`/dashboard/scanner`):** Uses device camera (`html5-qrcode`) with front/rear camera switching and manual URL/token fallback.
     - **External scanner (`/attendance/scan/[token]`):** Works with standard phone cameras, Google Lens, and third-party QR readers. Unauthenticated scans redirect to `/login?next=/attendance/scan/<token>&reason=attendance_login` and return automatically after sign-in to complete check-in without re-scanning.
   - **Duplicate & race-condition prevention:** PostgreSQL `UNIQUE (session_id, member_id)` paired with atomic RPC `register_attendance_by_token` (`ON CONFLICT DO NOTHING`), distributed PostgreSQL rate limiting (`check_rate_limit`), and audit logging.
   - **Admin controls:** Present/absent filters, manual check-in, edit status/notes, delete record with mandatory audit reason, close/reopen/delete sessions.

5. **Reports, Exports & Print Sheets (`/dashboard/reports`)**
   - Member list (Excel & PDF).
   - Attendance session (Excel, PDF & print-friendly A4 sheet `/print/session/[id]`).
   - Individual member attendance report (Excel & PDF).
   - Overall team attendance report with date-range filter (Excel & PDF).
   - **Excel (`.xlsx`):** Styled via `exceljs` with RTL worksheet views, frozen headers, branding banner, optional logo embedding, and formula-injection protection.
   - **PDF (`.pdf`):** Branded multi-page A4 output rendered with browser HarfBuzz shaping (`html2canvas-pro` + `jspdf`) for crisp Arabic RTL ligatures and Vercel compatibility.

6. **CMS, Settings, Permissions & Audit Logs**
   - `/dashboard/announcements`: Create, publish/unpublish, pin, reorder carousel posts, upload images.
   - `/dashboard/activities`: Manage activities/events and assign supervisors.
   - `/dashboard/settings`: Edit team names (AR/EN), upload official logo, manage About/Vision/Mission/Objectives, homepage section toggles, contact details, and social links.
   - `/dashboard/permissions`: Configure default supervisor permissions and individual overrides/department scopes.
   - `/dashboard/audit-logs`: Filterable immutable operational log.

---

## Setup Guide

### 1. Prerequisites
- Node.js 20+ (tested on Node 22.16)
- A [Supabase](https://supabase.com) project
- (Optional) A [Vercel](https://vercel.com) account for deployment

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
```bash
cp .env.example .env.local
```

| Variable | Scope | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase anon/publishable key (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Supabase service role key. **Never** prefix with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | Public | Canonical site URL (e.g. `https://hu-one.vercel.app`) for QR URLs and auth callbacks |
| `INITIAL_ADMIN_EMAIL` | Local/CLI | Email used by `npm run seed:admin` |
| `INITIAL_ADMIN_PASSWORD` | Local/CLI | Initial password (min 8 chars) for `npm run seed:admin` |
| `INITIAL_ADMIN_NAME` | Local/CLI | Display name for the initial administrator |

### 4. Run Database & Storage Migrations
In the Supabase SQL Editor, execute the migration files **in order**:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_and_functions.sql`
3. `supabase/migrations/0003_storage.sql`
4. `supabase/migrations/0004_grants.sql`
5. *(Optional)* `supabase/seed.sql` — adds an initial welcome announcement and sample public activities (no user accounts).

### 5. Configure Supabase Authentication Settings
In your Supabase Dashboard:
1. Go to **Authentication -> Sign In / Providers** and **disable "Allow new users to sign up"** (private membership system).
2. Go to **Authentication -> URL Configuration**:
   - Set **Site URL** to your production domain (e.g. `https://hu-one.vercel.app`).
   - Add Redirect URLs: `http://localhost:3000/auth/callback` and `https://YOUR_DOMAIN/auth/callback`.

### 6. Bootstrap the First Administrator
```bash
npm run seed:admin
```

### 7. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`.

---

## Deploying to Vercel
1. Push the repository to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Add the environment variables from `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`).
3. Deploy — `vercel.json` is preconfigured for Next.js.

---

## Verification & End-to-End Test Checklist

Automated checks:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

After connecting a live Supabase project, verify the full workflow:
1. Administrator logs in at `/login`.
2. Administrator creates a member (`/dashboard/members`) and copies the temporary password (or sends an invite).
3. Member logs in and completes the required password change (`/change-password`).
4. Administrator creates an attendance session (`/dashboard/attendance`).
5. QR code displays; download PNG, SVG, and PDF poster.
6. Member scans using the in-app scanner (`/dashboard/scanner`) and receives `تم تسجيل حضورك بنجاح.`.
7. Member scans a second session using a phone camera / Google Lens -> `/attendance/scan/[token]`.
8. In an incognito window, visit `/attendance/scan/[token]`, verify redirect to `/login`, sign in, and confirm automatic return & check-in.
9. Re-scan the same session and verify `أنت مسجل مسبقاً.` (no duplicate record).
10. Administrator opens the session and verifies present/absent counts, timestamps, manual check-in, edit, and delete (with audit reason).
11. Administrator exports Excel and PDF from the session and from `/dashboard/reports`.
12. Member views personal history and statistics at `/dashboard` and `/dashboard/my-attendance`.
