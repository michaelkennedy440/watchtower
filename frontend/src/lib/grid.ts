/** Brightness (0..1) for a grid cell at distance `d` px from the pointer: 1 at the pointer, 0 at `radius`. */
export function glow(d: number, radius: number): number {
  if (d >= radius) return 0;
  const t = 1 - d / radius;
  return t * t;
}

/** Alpha of a lit cell `age` ms after it lit, fading linearly over `decay` ms. */
export function fade(age: number, decay: number): number {
  return age >= decay ? 0 : 1 - age / decay;
}

/** Hue that drifts over time and along the trail, kept in a narrow cool band (pale blue-white) to match the theme. */
export function hueAt(now: number, index: number): number {
  return 215 + 25 * Math.sin(now * 0.002 + index * 0.35);
}
