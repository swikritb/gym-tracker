import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Exercise photos are uploaded through a Server Action.
      bodySizeLimit: "5mb",
    },
  },
  // Past days moved to /day?date=… (one offline copy of the page serves every day).
  async redirects() {
    return [{ source: "/day/:date", destination: "/day?date=:date", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No other site may embed the app in a frame (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Photo upload uses the file picker, which needs none of these.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
