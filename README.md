# ZenV Pilot Tracker

Simple app for ZenV to collect and measure pilot program outcomes: student testimonial videos, LinkedIn posts, referrals, and campus ambassador sign-ups. Each submission records explicit consent and publication/takedown terms; a consent proof screenshot is required except for LinkedIn posts and referrals. Admins can review/approve submissions and export data as CSV for Zoho CRM import.

Referrals no longer create admin review rows. Submitting a referral creates a 7-day invite and emails the referred person a signup link. They sign up themselves using their own consent.

Users can sign up or log in as **Candidate** or **Admin**.

Testimonial video submissions support both **paste link** and **video upload** methods. Uploaded videos and consent proof images are stored on the local API filesystem under `apps/api/uploads` (configurable with `UPLOADS_DIR`); no cloud storage is used.

## Tech Stack
- **Frontend:** React + Vite + TypeScript
- **Backend:** Hono + Bun + TypeScript
- **Database:** PostgreSQL (Drizzle ORM)
- **Monorepo:** Turborepo
- **CRM:** Zoho CRM (CSV export)
- **Auth:** Email/password with role selection (admin/candidate), signed bearer tokens

## Project Structure
```
apps/
  api/        # Hono API (Bun)
  web/        # React + Vite frontend
packages/
  shared/     # Shared types and constants
```

## Prerequisites
- [Bun](https://bun.sh/) >= 1.1
- PostgreSQL >= 14

## Setup

1. **Install dependencies**
   ```bash
   bun install
   ```

2. **Configure environment**
   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```
   Edit `apps/api/.env`:
   - `DATABASE_URL` — PostgreSQL connection string
   - `AUTH_SECRET` — long random string used to sign tokens
   - `ADMIN_SIGNUP_CODE` — code required to sign up as admin
   - `CORS_ORIGIN` — frontend origin (default `http://localhost:5173`)
   - `UPLOADS_DIR` — local folder for uploaded videos and consent proof images (default `./uploads`)
   - `API_PUBLIC_URL` — public API URL used in uploaded-file links (default `http://localhost:3001`)

3. **Create the database & push schema**
   ```bash
   # create DB in Postgres first, e.g. createdb zenv_pilot
   bun run db:push
   ```

4. **Run in development**
   ```bash
   bun run dev
   ```
   - API: http://localhost:3001
   - Web: http://localhost:5173

## Auth & Roles

### Routes
- `/login` — selects **Admin** or **Candidate**, then logs in
- `/signup` — selects **Admin** or **Candidate**, creates an account
  - Candidate signup is open
  - Admin signup requires the `ADMIN_SIGNUP_CODE` from `apps/api/.env`
  - The first code-based admin becomes **Super Admin**; later ones become **Reviewer**
- `/candidate` - candidate portal: own submissions + consent records/status
- `/profile` - view/edit your profile info (phone, branch, location, LinkedIn, GitHub, profile photo)
- `/reviews` - signed-in profile directory with likes and short reviews; review order `1` = old → latest, `-1` = latest → old
- `/admin` - admin dashboard: all submissions, verification, decision emails, role management, exports
  - The **person-with-plus icon** in the header opens account creation with a chosen role
  - **Super Admin**: full access and can create/change admin roles
  - **Reviewer**: can verify submissions, send decision emails, and manage referrals
  - **Viewer**: read-only access to submissions, accounts, and exports

### How to test profile reviews (direct URLs)

Start the app with `bun run dev`, then open the web app at **http://localhost:5173**.

| Test as | Direct URL to open | What to expect |
|---|---|---|
| **Candidate** | **http://localhost:5173/reviews** | After signing in as a Candidate, you can like other profiles and write short reviews. You cannot like or review your own profile. |
| **Admin** | **http://localhost:5173/reviews** | After signing in as an Admin, you get the same review actions as a Candidate. Admin dashboard remains at **http://localhost:5173/admin**. |

Steps:
1. If you are not signed in, the direct `/reviews` URL redirects to **http://localhost:5173/login**.
2. On the login page choose the role clearly:
   - **Candidate** → use a verified candidate account.
   - **Admin** → use a verified admin account.
3. After login, reopen **http://localhost:5173/reviews** (or click the **Reviews** icon in the top nav).
4. On the reviews page, switch review order using:
   - `1 · Oldest to latest`
   - `-1 · Latest to oldest`
5. Use the **Sort profiles** dropdown to rank profiles by **Most liked**, newest, oldest, or name.
6. Press **Like** on another person's profile and/or write a short review, then **Save review**.

Need an account first?
- Candidate signup: **http://localhost:5173/signup** → choose **Candidate**.
- Admin signup: **http://localhost:5173/signup** → choose **Admin** and enter `ADMIN_SIGNUP_CODE` from `apps/api/.env`.

> Note: `/reviews` is a public directory for signed-in users; guests must sign in first.

### API auth endpoints
| Method | Path | Description |
|---|---|---|
| `POST` | `/api/auth/signup` | Create account (`role: 'admin' \| 'candidate'`) |
| `POST` | `/api/auth/login` | Log in (`role`, `email`, `password`) |
| `GET` | `/api/auth/me` | Get current user (includes `adminRole` for admins) |

Authenticated requests use `Authorization: Bearer <token>`.

## Environment Variables

### `apps/api/.env`
| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://postgres:postgres@localhost:5432/zenv_pilot` |
| `AUTH_SECRET` | Secret for signing tokens | `a-long-random-secret` |
| `ADMIN_SIGNUP_CODE` | Code required for admin signup | `change-this-admin-code` |
| `PORT` | API port (default 3001) | `3001` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `WEB_APP_URL` | Frontend URL used in emails | `http://localhost:5173` |
| `UPLOADS_DIR` | Local directory for uploaded videos/consent images | `./uploads` |
| `API_PUBLIC_URL` | API base URL embedded in upload URLs | `http://localhost:3001` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | SMTP server for verification and decision emails | `smtp.gmail.com` / `587` / `false` |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials (use an app password for Gmail) | - |
| `EMAIL_FROM` | Sender address for all emails | `ZenV <no-reply@example.com>` |
| `RESEND_API_KEY` | Alternative email provider (used when SMTP is not configured) | - |
| `EXPOSE_VERIFY_LINK` | Dev only: return verification links in API responses | `true` |

### `apps/web/.env`
| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | API base URL | `http://localhost:3001` |

## Features (In Scope)
- Student submission form (public or signed-in candidate)
- Testimonial videos by pasted link or direct upload to local disk
- Testimonial fields: company name, experience at upload, and what learned from internship
- Consent image/screenshot upload as future proof (stored locally; not required for LinkedIn posts)
- Campus ambassador applications collect passing year, expertise, motivation, and how the applicant will help ZenV; 4th year and above are blocked
- Explicit consent for every submission, with consent text snapshot + timestamp
- Consent box authorizing upload/publication on behalf and allowing takedown/access revocation at any time for terms violations
- Admin dashboard with per-submitter verification (approve/reject) and automatic accept/reject emails
- Role-based admin accounts (Super Admin, Reviewer, Viewer) created from the admin dashboard icon
- Consent records view per submission
- Referral status tracking (New → Contacted → Qualified → Converted / Declined)
- CSV export for Zoho CRM (referrals + all submissions)
- Candidate portal showing only the signed-in candidate's submissions and consent

## Out of Scope
- Paying referral rewards
- Editing videos / posting on students' behalf
- Cloud/remote file storage (all uploads stay on the local API filesystem)
- Automated Zoho API sync (CSV export for manual import)

## API Overview

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Create admin/candidate account |
| `POST` | `/api/auth/login` | Public | Login |
| `GET` | `/api/auth/me` | User | Current user |
| `PATCH` | `/api/auth/me` | User | Update own profile info |
| `POST` | `/api/uploads/avatar` | User | Upload profile photo |
| `POST` | `/api/uploads/video` | Optional | Upload testimonial video to local disk |
| `POST` | `/api/uploads/consent` | Optional | Upload consent screenshot/proof to local disk |
| `GET` | `/api/uploads/files/:kind/:date/:fileName` | Public | Serve a locally stored upload |
| `POST` | `/api/submissions` | Optional | Create submission (consent required) |
| `GET` | `/api/candidate/submissions` | Candidate | Own submissions |
| `GET` | `/api/candidate/stats` | Candidate | Own stats |
| `GET` | `/api/reviews/profiles` | User | Profile directory with like counts and reviews (`reviewOrder=asc|desc`, `profileSort=likes|newest|oldest|name`) |
| `POST` | `/api/reviews/profiles/:userId/like` | User | Like another profile (idempotent) |
| `DELETE` | `/api/reviews/profiles/:userId/like` | User | Remove your like |
| `POST` | `/api/reviews/profiles/:userId/reviews` | User | Add/update your short review |
| `DELETE` | `/api/reviews/profiles/:userId/reviews` | User | Remove your review |
| `GET` | `/api/admin/users` | Admin | List accounts and roles |
| `POST` | `/api/admin/users` | Super Admin | Create account with a specific role |
| `PATCH` | `/api/admin/users/:id` | Super Admin | Change account role/admin role |
| `GET` | `/api/admin/submissions` | Admin | List submissions |
| `GET` | `/api/admin/submissions/:id` | Admin | Get submission + consent record |
| `PATCH` | `/api/admin/submissions/:id` | Reviewer+ | Update approval/referral status/notes; email on accept/reject |
| `POST` | `/api/admin/submissions/:id/resend-decision-email` | Reviewer+ | Resend accept/reject email |
| `GET` | `/api/admin/stats` | Admin | Dashboard stats |
| `GET` | `/api/admin/export/referrals.csv` | Admin | CSV export for Zoho CRM |
| `GET` | `/api/admin/export/submissions.csv` | Admin | CSV export of all submissions |

## How to test profile reviews

### 1. Prepare
1. Push the schema so the new tables exist:
   ```bash
   bun run db:push
   ```
2. Start the apps:
   ```bash
   bun run dev
   ```
3. Create at least **two accounts** at `/signup` (for example `reviewer-a@example.com` and `reviewer-b@example.com`) and verify their emails if verification is enabled.

### 2. UI test
1. Sign in as **user A** and open `/reviews` from the top nav **Reviews** icon.
2. Find **user B** in the directory:
   - Click **Like**. The count should increase by 1 and the button should show **Liked**.
   - Write a short review in the textarea and click **Save review**. It should appear under that profile.
   - The profile should show a **Good profile** badge because another member liked it.
   - Try to like/review user A's own profile: the controls are hidden/disabled.
3. Switch **Review order**:
   - `1 · Oldest to latest` should put the oldest review first.
   - `-1 · Latest to oldest` should put the newest review first.
4. Change **Sort profiles** to `Most liked`, `Newest profiles`, `Oldest profiles`, and `Name (A–Z)` and confirm the profile order changes.
5. Sign in as **user B**, open `/reviews`, and like/review user A. Confirm each member has only one review per profile and can edit or remove their own review.
6. Refresh the page: likes, reviews, and sorting should persist.

### 3. API test
Get a bearer token from the login response or from `localStorage.zenv_auth_token` after signing in.

```bash
# List profiles (oldest → latest reviews, most-liked profiles first)
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/reviews/profiles?reviewOrder=asc&profileSort=likes"

# Like another user's profile
curl -X POST -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/reviews/profiles/<USER_B_ID>/like"

# Add/update your short review
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"comment":"Clear profile and helpful info."}' \
  "http://localhost:3001/api/reviews/profiles/<USER_B_ID>/reviews"

# Remove your like / review
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/reviews/profiles/<USER_B_ID>/like"

curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/reviews/profiles/<USER_B_ID>/reviews"
```

Expected errors: `401` without a token, `400` when you like/review your own profile, `404` for an unknown user id.

## CSV Export (Zoho CRM)
Admin → Referral verification → **Export CSV** downloads referral invites (`referral_invites`) from `GET /api/admin/export/referral-invites.csv?scope=all|verified|signed_up|pending`.
Standard Zoho CRM Leads headers (`Last Name`, `First Name`, `Email`, `Phone`, `Company`, `Lead Source`, `Description`) come first for auto-mapping, followed by `ZenV ...` reference columns (Referral ID, status, referrer name/email, program, location, LinkedIn, invite/signup/verification dates, candidate approval, consent timestamp) that can be skipped during import.

Legacy `referral`-type submission rows can still be exported from `/api/admin/export/referrals.csv`, which produces:
`Last Name,First Name,Email,Phone,Company/University,Description,Lead Source,Referral Status,Referred By Name,Referred By Email,Referred Program,Submission Date,Consent Given,Consent Timestamp,Approval Status,Submission ID`.

Import into Zoho CRM Leads/Contacts using Zoho's CSV import and map columns as needed.
