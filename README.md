# Repline — personal gym tracker

Plan your weekly split, log the weight for each exercise in two taps, track personal records, and keep a **schedule-aware streak** (rest days never break it). Built mobile-first as an installable web app.

**Stack:** Next.js 16 (App Router, Cache Components, Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (Auth + Postgres + Storage, RLS) · Zod · Vercel

## Setup

### 1. Supabase (free tier)

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. **SQL Editor** → paste and run [`supabase/migrations/20261203000000_init.sql`](supabase/migrations/20261203000000_init.sql).
   This creates the tables, Row Level Security policies, the sign-up trigger and the private `exercise-images` storage bucket.
3. **Authentication → URL Configuration**: set *Site URL* to your deployed URL (and add `http://localhost:3000` to *Redirect URLs*).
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

Import the repo in Vercel, add the two `NEXT_PUBLIC_SUPABASE_*` env vars, deploy. Then update the Supabase Site URL.

**Install on your phone:** open the site → Share → *Add to Home Screen* (iOS) or ⋮ → *Install app* (Android).

## CI/CD

- **CI** — [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push to `main`: lint → typecheck → unit tests (`npm test`: streak + PR logic) → production build.
- **CD** — Vercel's GitHub integration: every push to `main` deploys to production, every PR gets a preview URL. `main` is protected, so a PR can only be merged (and deployed) once CI passes.
- **Database changes** are not auto-applied: add a new file in `supabase/migrations/` and run it in the Supabase SQL Editor before merging code that needs it.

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
