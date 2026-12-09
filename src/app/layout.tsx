import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Background } from "@/components/layout/background";
import { PageLoader } from "@/components/layout/page-loader";
import { SPLASH_SCREENS, splashMedia, splashSize } from "@/lib/splash";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
// Only Geist (body text) is preloaded; the heading and mono faces load just after
// first paint, so they don't compete with the page's own CSS and JS on a cold start.
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
// The headings are wide (wdth 116), so swapping from the fallback mid-load made
// them jump. "optional" never swaps after first paint: if the font isn't ready in
// time it's used from the next page load on (it's cached by then).
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], preload: false, display: "optional" });

export const metadata: Metadata = {
  title: { default: "RepsLift", template: "%s · RepsLift" },
  description: "Plan your week, log your lifts, keep your streak.",
  applicationName: "RepsLift",
  appleWebApp: {
    capable: true,
    title: "RepsLift",
    statusBarStyle: "black-translucent",
    // Launch screen while the home-screen app starts (instead of a white flash).
    startupImage: SPLASH_SCREENS.map((s) => ({ url: `/splash/${splashSize(s)}`, media: splashMedia(s) })),
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0a0b0a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android: the page shrinks above the keyboard instead of being covered by it.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${archivo.variable}`}>
      <body className="min-h-dvh antialiased">
        <Background />
        {/* Reads the URL, so it waits for the page in Suspense. */}
        <Suspense fallback={null}>
          <PageLoader />
        </Suspense>
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
