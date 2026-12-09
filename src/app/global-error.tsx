"use client";

// Replaces the root layout when it fails, so it can't rely on the app's CSS or
// fonts: plain inline styles in the app's colours.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#0a0b0a",
          color: "#edefea",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <title>Something went wrong · RepsLift</title>
        <main role="alert" style={{ maxWidth: 360, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 24px", color: "#8f948c", fontSize: 15 }}>RepsLift couldn’t start. Check your connection and try again.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
            <button
              type="button"
              onClick={retry}
              style={{ minHeight: 48, padding: "0 20px", border: 0, borderRadius: 3, background: "#c8ff3a", color: "#0a0b0a", fontWeight: 600, fontSize: 15 }}
            >
              Try again
            </button>
            {/* A full page load on purpose: the app's own layout just failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                minHeight: 48,
                padding: "0 20px",
                display: "inline-flex",
                alignItems: "center",
                border: "1px solid #3a4036",
                borderRadius: 3,
                color: "#edefea",
                textDecoration: "none",
                fontSize: 15,
              }}
            >
              Go home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
