/**
 * iPhone launch screens for the home-screen app. iOS only shows one whose pixel
 * size matches the phone exactly, so there's one per screen size (portrait).
 * [CSS width, CSS height, pixel ratio]
 */
export const SPLASH_SCREENS = [
  [320, 568, 2], // SE (1st gen)
  [375, 667, 2], // 6/7/8, SE (2nd/3rd gen)
  [414, 736, 3], // 6/7/8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14, 16e
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [430, 932, 3], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [420, 912, 3], // Air
] as const;

/** "1170x2532" — the image's size in pixels, used as its URL. */
export const splashSize = ([w, h, r]: (typeof SPLASH_SCREENS)[number]) => `${w * r}x${h * r}`;

export const splashMedia = ([w, h, r]: (typeof SPLASH_SCREENS)[number]) =>
  `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`;
