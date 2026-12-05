# RepsLift — personal gym tracker

Plan your weekly split, log the weight for each exercise in two taps, track personal records and body weight, and keep a **schedule-aware streak** (rest days never break it). Includes password reset and a small admin portal. Built mobile-first as an installable web app.

**Stack:** Next.js 16 (App Router, Cache Components, Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (Auth + Postgres + Storage, RLS) · Zod · Vercel

## Setup

### 1. Supabase (free tier)

1. Create a project at [supabase.com](https://supabase.com/dashboard) in **South Asia (Mumbai)** — the same region as the Vercel functions (`bom1` in [`vercel.json`](vercel.json)). Keep the app and database in one region: every page makes several database calls, and each one crossing regions adds 100–200 ms.
2. **SQL Editor** → run each file in [`supabase/migrations/`](supabase/migrations/) in order:
   - `20261203000000_init.sql` — tables, Row Level Security, sign-up trigger, private `exercise-images` bucket.
   - `20261204000000_body_weight_admin.sql` — body weight table, admin flag and admin functions.
   - `20261205000000_admin_not_disabled.sql` — a disabled admin loses admin rights straight away.
   - `20261206000000_google_names.sql` — new Google accounts get their name from Google.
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

**Install on your phone:** open the site → Share → *Add to Home Screen* (iOS) or ⋮ → *Install app* (Android).

## CI/CD

- **CI** — [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push to `main`: lint → typecheck → unit tests (`npm test`: streak + PR logic) → production build.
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
  app/                 routes — (app) = signed-in shell, (auth) = login/signup
  components/          shared UI (ui/, layout/, charts/, icons)
  features/            feature modules: dashboard, workout, routine, progress, streak, auth
                       (each with its components + Server Actions)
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
- **Security:** every table has RLS scoped to `auth.uid()`; composite foreign keys stop a row from referencing another user's workout/exercise; every Server Action re-verifies the session (`getClaims`) and validates input with Zod. Photos are in a private bucket under `<user_id>/…`, served via short-lived signed URLs.
- **Minimal dependencies:** the progress chart is a ~80-line SVG component instead of a chart library; forms use Server Actions + `useActionState` + Zod rather than a form library (the forms are small).
- **Logging UX:** weight input on every row with ±2.5 kg steppers; weights auto-save (debounced) and ticking an exercise saves immediately with optimistic UI. Reps are taken from the exercise's target.
- **Types:** `src/types/database.ts` mirrors the schema; regenerate with `npx supabase gen types typescript --project-id <id> > src/types/database.ts` after schema changes.
