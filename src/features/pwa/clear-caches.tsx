"use client";

import { useEffect } from "react";
import { clearAppCaches } from "@/lib/pwa";

/** On signed-out pages: no previous account's pages may stay cached on this phone. */
export function ClearCaches() {
  useEffect(() => {
    void clearAppCaches().catch(() => {});
  }, []);
  return null;
}
