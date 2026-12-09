import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RepsLift — Gym tracker",
    short_name: "RepsLift",
    description: "Plan your week, log your lifts, keep your streak.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0b0a",
    theme_color: "#0a0b0a",
    // Long-press the home-screen icon.
    shortcuts: [
      { name: "Today's workout", short_name: "Workout", url: "/", icons: [{ src: "/icons/192", sizes: "192x192" }] },
      { name: "Log body weight", short_name: "Body weight", url: "/body", icons: [{ src: "/icons/192", sizes: "192x192" }] },
      { name: "Streak", short_name: "Streak", url: "/streak", icons: [{ src: "/icons/192", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
