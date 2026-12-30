# ZenV Pilot Tracker - Handoff Notes

## What this is
An MVP web app for ZenV to collect and measure pilot program outcomes. Uploaded videos and consent proof images are stored locally under `apps/api/uploads` (no cloud storage).

## In scope (implemented)
- **Auth with role selection**
  - `/login` and `/signup` ask the user to choose **Admin** or **Candidate**
  - Candidate signup is open
  - Admin signup requires `ADMIN_SIGNUP_CODE` env variable
  - Admin sub-roles: **Super Admin**, **Reviewer**, **Viewer** (legacy admins are treated as Super Admin)
  - Admin dashboard can create accounts with a chosen role from the header icon
  - Email/password stored with scrypt password hashing
  - Signed bearer tokens in localStorage
- **Public/candidate submission form** (`/`)
  - Testimonial videos, LinkedIn posts, referrals, campus ambassador sign-ups
  - LinkedIn posts do not ask for a LinkedIn profile URL or consent proof screenshot
  - Referrals generate a Referral ID from the referred person's name/email plus a random suffix
  - Campus ambassador sign-ups ask for passing year, expertise, motivation, and how they will help ZenV; 4th year and above are blocked
  - If signed in, profile details are prefilled and the submission is linked to the candidate account
  - Consent is required and recorded per submission; proof screenshot is required except for LinkedIn posts/referrals
- **Profile pages**
  - `/profile` edits name, phone, university/program, branch, location, LinkedIn, GitHub, and profile photo
  - `/reviews` lists every profile with like counts and short reviews from other signed-in members
  - Review order can be `1` (oldest → latest) or `-1` (latest → oldest); profiles sort by likes by default
- **Candidate portal** (`/candidate`)
  - Only shows the signed-in candidate's submissions, status, and consent confirmation
- **Admin dashboard** (`/admin`)
  - Dedicated console styling in `apps/web/src/components/admin.css`, inspired by zenv.ai (deep navy, cyan accents, numbered review sections)
  - Stats, filters, submission detail, approve/reject, referral status, admin notes
  - Accept/reject emails sent automatically on decision, with resend support and delivery status
  - Accounts & roles table for creating accounts and changing admin roles
  - CSV export for Zoho CRM
- **Consent records**
  - Consent text snapshot, version, timestamp, IP (best effort), name/email

## Out of scope (not built)
- Paying referral rewards
- Editing videos / posting on students' behalf
- Local file uploads for testimonial videos and consent proof images (stored under `apps/api/uploads`)
- Per-submission decision email history beyond sent/failed + timestamp
- Automated Zoho API sync (export is CSV for manual import)

## How to run
See `README.md`. In short:
1. `bun install`
2. Copy `.env.example` files in `apps/api` and `apps/web`
3. Set `DATABASE_URL`, `AUTH_SECRET`, and `ADMIN_SIGNUP_CODE`
4. Create a Postgres DB, then `bun run db:push`
5. `bun run dev` (API on :3001, Web on :5173)

## How to test profile reviews
1. Run `bun run db:push` so `profile_likes` and `profile_reviews` exist.
2. Create/verify two accounts, then sign in as user A.
3. Open `/reviews` from the top-nav **Reviews** icon.
4. Like user B's profile and add a short review; confirm the count increments, **Good profile** appears, and the review is listed.
5. Switch review order between `1 · Oldest to latest` and `-1 · Latest to oldest`; confirm the reviews reorder.
6. Change **Sort profiles** between most liked, newest, oldest, and name; confirm the profile order changes.
7. Sign in as user B and repeat; confirm your own profile cannot be liked/reviewed and that each user has only one editable review per profile.
8. Refresh `/reviews` to confirm likes/reviews persist.

Full UI and `curl` testing steps are in `README.md` → **How to test profile reviews**.

## Key files
- `apps/api/src/db/schema.ts` - DB schema (users, submissions, consent_records)
- `apps/api/src/routes/auth.ts` - signup/login/me endpoints
- `apps/api/src/auth.ts` - password hashing + token helpers
- `apps/api/src/middleware.ts` - optional auth, required auth, admin role guard
- `apps/api/src/routes/submissions.ts` - public/candidate submission endpoint
- `apps/api/src/routes/candidate.ts` - candidate-only endpoints
- `apps/api/src/routes/admin.ts` - admin endpoints + CSV exports
- `apps/api/src/routes/reviews.ts` - profile likes/reviews API and sorting
- `apps/web/src/pages/ReviewsPage.tsx` - signed-in profile reviews UI
- `apps/web/src/pages/AuthPage.tsx` - signup/login UI with Admin/Candidate choice
- `apps/web/src/pages/SubmitPage.tsx` - submission form
- `apps/web/src/pages/CandidateDashboardPage.tsx` - candidate portal
- `apps/web/src/pages/AdminDashboardPage.tsx` - admin dashboard
- `apps/web/src/components/AdminPageLayout.tsx` - admin console shell (rail + topbar)
- `apps/web/src/components/admin.css` - admin-only theme (zenv.ai-inspired)
- `packages/shared/src/index.ts` - shared types/constants/consent text

## Notes / next steps (if continued)
- Add rate limiting / captcha on public endpoints
- Add optional virus scanning or image processing for local uploads
- Add admin audit log for status/note changes
- Add direct Zoho CRM API integration if desired
- Add automated tests
