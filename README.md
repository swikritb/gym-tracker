# RepsLift — personal gym tracker

Plan your weekly split, log the weight for each exercise in two taps, track personal records and body weight, and keep a **schedule-aware streak** (rest days never break it). Includes password reset and a small admin portal. Built mobile-first as an installable web app that **works fully offline** once opened — logs, edits and stats included — and syncs when the signal comes back.

**Stack:** Next.js 16 (App Router, Cache Components, Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (Auth + Postgres + Storage, RLS) · Zod · Vercel

## Setup

### 1. Supabase (free tier)

1. Create a project at [supabase.com](https://supabase.com/dashboard) in **South Asia (Mumbai)** — the same region as the Vercel functions (`bom1` in [`vercel.json`](vercel.json)). Keep the app and database in one region: every page makes several database calls, and each one crossing regions adds 100–200 ms.
2. **SQL Editor** → run each file in [`supabase/migrations/`](supabase/migrations/) in order:
   - `20261203000000_init.sql` — tables, Row Level Security, sign-up trigger, private `exercise-images` bucket.
   - `20261204000000_body_weight_admin.sql` — body weight table, admin flag and admin functions.
   - `20261205000000_admin_not_disabled.sql` — a disabled admin loses admin rights straight away.
   - `20261206000000_google_names.sql` — new Google accounts get their name from Google.
   - `20261207000000_stats.sql` — workout stats computed in the database.
   - `20261208000000_sets.sql` — every set logged (weight × reps), not one weight per exercise.
   - `20261209000000_logs_updated_idx.sql` — index for the app's "only what changed" sync (optional; speeds it up for long histories).
3. **Authentication → URL Configuration**: set *Site URL* to your deployed URL and add `<your-url>/**` and `http://localhost:3000/**` to *Redirect URLs* (the `/**` is needed for password-reset links; add a preview deployment's URL the same way to test resets there).
4. **Authentication → Email Templates → Confirm signup**: change the link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   (or turn off *Confirm email* under Sign In / Providers → Email, for a personal app).

### 2. Local

```bash
cp .env.example .env.local   # fill in URL + publishable key (Project Settings → API Keys)
npm install
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`.

### 3. Deploy (Vercel)

Import the repo in Vercel, add the two `NEXT_PUBLIC_SUPABASE_*` env vars and `SUPABASE_SECRET_KEY`, deploy. Functions run in Mumbai (`bom1`), set in `vercel.json`; change it if your Supabase project is elsewhere. Then update the Supabase Site URL.

**Install on your phone:** open the site → Share → *Add to Home Screen* (iOS) or ⋮ → *Install app* (Android). The app shows an install card with the steps too.

## Offline

Open the app once with signal; after that it works with none. Everything is saved on the phone first and sent when there's a connection.

| Works offline | Needs a connection (by design) |
| --- | --- |
| Opening the app on any day; Home, past days, Streak, Progress, PRs, Body | First open on a new phone (nothing saved yet) |
| Logging sets, weights, ticks; Finish workout | Sign in / sign up, password, Google sign-in |
| Body weight: log, edit, delete | Profile (name, timezone) |
| Routine: reorder, rename days, add/remove/undo, add from library | Admin portal, onboarding |
| Exercises: create, edit, delete — photos wait on the phone until uploaded | Push reminders |

How it works (`src/features/local/`):

- **Copy on the phone** — `GET /api/replica` returns the user's training data (small: about 12 KB after a few weeks of logging), kept in `localStorage`. Later fetches send `?since=<cursor>` and get only the exercise logs written since (`merge.ts` merges them); everything else is small and sent whole.
- **Screens** are client views computed from that copy (`derive.ts` — the same rules as the SQL in `dashboard_stats` / `lift_points` / `trained_dates`, unit-tested), so they're right offline and on a new day. "Today" is computed on the phone in the user's timezone.
- **Change queue** (`ops.ts`, `store.ts`) — every change is an op applied to the copy at once and queued in `localStorage`; sent in order, one at a time, retried with backoff. Every op is idempotent (new exercises and routine items get their ids on the phone), so a resend is harmless. Same-key changes coalesce (the latest sets of an exercise, the latest day name…).
- **Failures** — no signal or a server error: kept and retried, never lost (a change that keeps failing moves behind the others, except a new exercise, which nothing may overtake). A real refusal (e.g. a duplicate name made on another device): dropped, a toast says so, and the server's version is loaded.
- **Tabs** — `localStorage` is the shared queue; one tab sends (Web Locks), the others follow through `storage` events.
- **Photos** picked offline wait in IndexedDB (`photos.ts`) and show from there until uploaded.
- **Pages** — the service worker (`src/app/sw.js/route.ts`) keeps each page's shell, so any page opens offline; a URL with a new query (another day `/day?date=…`, month, exercise) uses the same shell. After each deploy it fetches the main pages ahead of time *and the scripts/styles they list*, so a page never opened online still loads offline. Photos are cached once seen.
- **Conflicts** between devices: the last change sent wins (one person, one account — kept simple).
- **Sign-out** clears the data, photos and pages kept on the phone, after warning if changes haven't been sent yet.

## CI/CD

- **CI** — [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push to `main`: lint → typecheck → unit tests (`npm test`: streak, PRs, and the offline copy's stats, changes and merge) → production build.
- **CD** — Vercel's GitHub integration: every push to `main` deploys to production, every PR gets a preview URL. `main` is protected, so a PR can only be merged (and deployed) once CI passes.
- **Database changes** are not auto-applied: add a new file in `supabase/migrations/` and run it in the Supabase SQL Editor before merging code that needs it.

## Admin portal

`/admin` (linked from Profile for admins; everyone else gets the "not found" page) shows user counts and every account — **account info and activity counts only**, never workouts, routines or body weight. Admins can send a password-reset email, disable/enable, delete, and grant/remove admin.

1. Make yourself the first admin in the SQL Editor:
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
2. For disable / delete / admin rights, add `SUPABASE_SECRET_KEY` (Project Settings → API Keys → **Secret** key) to `.env.local` and to Vercel's environment variables. It is server-only — never prefix it with `NEXT_PUBLIC_`. Without it the portal still works read-only, and reset emails still work.

Notes: a disabled user's open session can last up to an hour (until its token expires); admins can't disable, delete or demote themselves.

## Google sign-in

1. **Google Cloud Console → Google Auth Platform**: create a *Web application* OAuth client with
   - Authorized JavaScript origin: your site URL
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
   and publish the app (Audience → Publish).
2. **Supabase → Authentication → Sign In / Providers → Google**: enable, paste the client ID and secret.

The button sends users to Google and back to `/auth/callback`. A Google account with the same email as an existing password account signs in to that account.

## Password reset

Login → *Forgot password?* emails a link (Supabase's built-in email: ~2 emails/hour per project on the free tier). The link lands on `/recover`, which signs the user in from the link and sends them to `/password` to choose a new one — it works on any device, not only the one that asked. Signed-in users can change their password from Profile.

## Project structure

```
src/
  app/                 routes — (app) = signed-in shell, (auth) = login/signup,
                       api/replica (data for the phone), photos/ (cached photos), sw.js (service worker)
  components/          shared UI (ui/, layout/, charts/, icons)
  features/            feature modules: dashboard, workout, day, routine, progress, streak, body,
                       auth, onboarding, admin, pwa (each with its components + Server Actions)
    local/             offline: the copy on the phone, change queue, derived stats, photos
  lib/                 pure logic: dates, streak, records, formatting; supabase clients
  services/            data access (server-only, per-request memoised)
  schemas/             Zod validation for every Server Action
  types/               database + domain types
  proxy.ts             session refresh + auth gate (Next 16's replacement for middleware)
supabase/migrations/   SQL schema + RLS
```

## Key decisions

- **Streak logic** (`src/lib/streak.ts`): a day is *trained* (any exercise ticked or workout finished), *rest* (weekday has no exercises in your routine), *missed* (planned workout day with nothing logged), or *today* (pending — never counts as missed until it's over). Rest days keep a streak alive; only a missed workout day resets it. Uses the *current* routine for past days.
- **"Today"** is computed in the user's timezone (stored on the profile, captured at sign-up, editable in Profile).
- **Security:** every table has RLS scoped to `auth.uid()`; composite foreign keys stop a row from referencing another user's workout/exercise; every Server Action re-verifies the session (`getClaims`) and validates input with Zod. Photos are in a private bucket under `<user_id>/…`, served through `/photos/<path>` (checks the session; cacheable, as a replaced photo gets a new path).
- **Minimal dependencies:** the progress chart is a ~80-line SVG component instead of a chart library; forms are plain React state with checks that mirror the Zod schemas (so they work offline); the server re-validates with Zod.
- **Logging UX** (phones first, 44 px touch targets, down to 375 px wide): every set gets a weight and reps, pre-filled from last session, with big ±2.5 kg steppers next to the field. Typing a new weight or reps also changes the later unticked sets that matched it (decided when the field is entered; steppers change one set). "Use best" fills the remaining sets with your PR, with Undo. 0 kg reads as bodyweight (`BW×20`). A finished workout folds into a summary (exercises, sets, PRs). Changes show at once and are queued (see *Offline*). A page loader bar shows only if a page takes more than a moment.
- **Routine reordering:** on touch, hold a row's grip (250 ms) before dragging, so scrolling the list never moves a row.
- **Charts:** y-axis on round kg steps (1 / 2.5 / 5 / 10 …); a trend note until 3 sessions.
- **Types:** `src/types/database.ts` mirrors the schema; regenerate with `npx supabase gen types typescript --project-id <id> > src/types/database.ts` after schema changes.
