import { PointerSpotlight } from "./pointer-spotlight";

/** Fixed blueprint-grid background. Pure CSS; the spotlight only runs on hover-capable devices. */
export function Background() {
  return (
    <div className="bg-blueprint" aria-hidden="true">
      <div className="glow" />
      <div className="grid-lines" />
      <div className="spot" />
      <div className="vignette" />
      <PointerSpotlight />
    </div>
  );
}
