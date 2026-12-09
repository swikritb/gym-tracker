import { ImageResponse } from "next/og";
import { AppIconArt } from "@/lib/app-icon";
import { SPLASH_SCREENS, splashSize } from "@/lib/splash";

const SIZES = new Set(SPLASH_SCREENS.map(splashSize));

export function generateStaticParams() {
  return [...SIZES].map((size) => ({ size }));
}

/** Dark screen with the barbell mark in the middle, shown while the home-screen app starts. */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const [width, height] = size.split("x").map(Number) as [number, number];
  const mark = Math.round(width * 0.28);
  return new ImageResponse(
    <div style={{ width, height, background: "#0a0b0a", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <AppIconArt size={mark} />
    </div>,
    { width, height },
  );
}
