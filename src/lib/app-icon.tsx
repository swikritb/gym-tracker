/** Barbell mark on the app background, drawn with plain boxes so next/og can render it. */
export function AppIconArt({ size, padding = 0 }: { size: number; padding?: number }) {
  const s = (size - padding * 2) / 100; // scale from a 100-unit design
  const lime = "#c8ff3a";
  const plate = (h: number) => ({ width: 9 * s, height: h * s, background: lime, borderRadius: 2 * s });
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "#0a0b0a",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 4 * s,
      }}
    >
      <div style={plate(26)} />
      <div style={plate(48)} />
      <div style={{ width: 30 * s, height: 7 * s, background: lime, borderRadius: 2 * s }} />
      <div style={plate(48)} />
      <div style={plate(26)} />
    </div>
  );
}
