import { ImageResponse } from "next/og";
import { AppIconArt } from "@/lib/app-icon";

const VARIANTS = {
  "192": { size: 192, padding: 24 },
  "512": { size: 512, padding: 64 },
  // Maskable icons need a larger safe zone (Android crops to a circle/squircle).
  maskable: { size: 512, padding: 120 },
} as const;

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const config = VARIANTS[variant as keyof typeof VARIANTS];
  if (!config) return new Response("Not found", { status: 404 });
  return new ImageResponse(<AppIconArt size={config.size} padding={config.padding} />, { width: config.size, height: config.size });
}
