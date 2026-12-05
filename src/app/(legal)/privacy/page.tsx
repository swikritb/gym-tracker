import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p>Last updated 6 December 2026.</p>
      <p>RepsLift is a free, personal gym tracker. This page explains what it stores and why.</p>

      <h2>What we store</h2>
      <ul>
        <li>Your account: email address, name and timezone.</li>
        <li>What you enter: your weekly routine, exercises and photos, workout logs, and body weight.</li>
        <li>If you sign in with Google: only your name and email address from your Google account. We never see your Google password.</li>
      </ul>

      <h2>How it’s used</h2>
      <p>
        Only to run the app for you — showing your routine, records, charts and streak. No ads, no tracking, and your data is never sold or shared for
        marketing.
      </p>

      <h2>Who can see it</h2>
      <p>
        Only you can see your workouts, routine, photos and body weight. App admins can see account details (name, email, sign-up and last sign-in dates, number
        of workouts) to manage accounts, but not your workout content.
      </p>

      <h2>Where it’s kept</h2>
      <p>Data is stored with Supabase (database, sign-in and photos) and the app is hosted on Vercel, both in their Mumbai (India) regions.</p>

      <h2>Deleting your data</h2>
      <p>Ask the app admin to delete your account. That permanently removes your account and everything in it, including photos.</p>

      <h2>Contact</h2>
      <p>Questions: contact the app admin at the support email shown on the Google sign-in screen.</p>
    </>
  );
}
