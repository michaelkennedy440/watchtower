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

/** Hue (0..360) that drifts over time and shifts along the trail so the stream shows changing colors. */
export function hueAt(now: number, index: number): number {
  return (((now * 0.06 + index * 7) % 360) + 360) % 360;
}
