import type { Vec3 } from "@/types";

/** Tiny className joiner (keeps the bundle free of extra dependencies). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential smoothing factor. */
export function dampFactor(rate: number, delta: number): number {
  return 1 - Math.exp(-rate * delta);
}

/** Shortest signed angular difference from `from` to `to` in (-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Smoothly rotates `current` toward `target` along the shortest arc. */
export function dampAngle(current: number, target: number, rate: number, delta: number): number {
  return current + angleDelta(current, target) * dampFactor(rate, delta);
}

/** Cubic ease-in-out on [0, 1]. */
export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

/** Format a world position for debugging. */
export function formatVec(v: Vec3, digits = 2): string {
  return `(${v.map((n) => n.toFixed(digits)).join(", ")})`;
}

/** Convert a hex colour to an "r, g, b" string for rgba() usage. */
export function hexToRgb(hex: string): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

/** Project a world X/Z position onto the minimap as percentages. */
export function projectToMinimap(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { left: number; top: number } {
  const left = ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 100;
  const top = ((z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * 100;
  return { left, top };
}
