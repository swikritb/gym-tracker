import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono } from "next/font/google";
import { Background } from "@/components/layout/background";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
// Only Geist (body text) is preloaded; the heading and mono faces load just after
// first paint, so they don't compete with the page's own CSS and JS on a cold start.
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], preload: false });

export const metadata: Metadata = {
  title: { default: "RepsLift", template: "%s · RepsLift" },
  description: "Plan your week, log your lifts, keep your streak.",
  applicationName: "RepsLift",
  appleWebApp: { capable: true, title: "RepsLift", statusBarStyle: "black-translucent" },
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
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
