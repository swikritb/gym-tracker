"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon } from "@/components/icons";
import { cn } from "./cn";

/** A small square exercise photo; shows a placeholder if it fails to load (deleted, offline). */
export function Photo({ src, size, className }: { src: string; size: number; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = cn("shrink-0 rounded-[3px] border border-line", className);
  if (failed === src) {
    return (
      <span role="img" aria-label="Photo unavailable" className={cn(box, "grid place-items-center bg-text/4 text-muted")} style={{ width: size, height: size }}>
        <ImageIcon size={Math.round(size / 2.4)} />
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      unoptimized
      onError={() => setFailed(src)}
      className={cn(box, "object-cover")}
      style={{ width: size, height: size }}
    />
  );
}
