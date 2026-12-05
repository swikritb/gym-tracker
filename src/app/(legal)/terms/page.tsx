import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of service</h1>
      <p>Last updated 6 December 2026.</p>
      <ul>
        <li>RepsLift is free and provided as is, without guarantees. It may change or stop at any time.</li>
        <li>It’s a tracking tool, not medical or training advice. Train safely and check with a professional when unsure.</li>
        <li>Keep your sign-in details to yourself. You’re responsible for what you upload; don’t upload anything illegal or that isn’t yours.</li>
        <li>Admins may disable or delete accounts that misuse the app.</li>
        <li>
          How your data is handled is described in the{" "}
          <a href="/privacy" className="text-text underline underline-offset-4 hover:text-accent">
            privacy policy
          </a>
          .
        </li>
      </ul>
    </>
  );
}
