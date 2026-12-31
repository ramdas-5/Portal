import type { Vec3 } from "@/types";

/* ------------------------------------------------------------------ */
/*  PHYSICS JUMP PADS                                                  */
/*  Walking onto a pad applies an upward velocity impulse (plus a      */
/*  small forward push toward the rooftop). The player travels through */
/*  the air under normal gravity — no teleporting.                     */
/* ------------------------------------------------------------------ */

export interface JumpPadDefinition {
  id: string;
  /** Pad centre on the ground (world units). */
  position: Vec3;
  /** Trigger radius on the XZ plane. */
  radius: number;
  /** Upward launch velocity (units/s). Gravity is 36 u/s². */
  launchVelocity: number;
  /** Horizontal direction of the forward push (unit XZ vector). */
  forward: [number, number];
  /** Horizontal speed added on launch (units/s). */
  forwardSpeed: number;
  /** Seconds before the same pad can trigger again. */
  cooldown: number;
  /** Name of the elevated area this pad reaches (shown on the HUD). */
  target: string;
  color: string;
}

export const JUMP_PADS: JumpPadDefinition[] = [
  {
    id: "pad-plaza",
    position: [-17, 11.74, -17],
    radius: 1.0,
    launchVelocity: 18,
    // Toward the Plaza Cottage roof (centre -18, -11).
    forward: [-0.16, 0.99],
    forwardSpeed: 5,
    cooldown: 0.8,
    target: "Plaza Cottage roof",
    color: "#5ee7ff",
  },
  {
    id: "pad-makers",
    position: [11, 0, 67],
    radius: 1.0,
    launchVelocity: 18,
    // Toward the Makers' House roof (centre 11, 61).
    forward: [0, -1],
    forwardSpeed: 5,
    cooldown: 0.8,
    target: "Makers' House roof",
    color: "#a78bfa",
  },
  {
    id: "pad-academy",
    position: [-42, 12.38, -114],
    radius: 1.0,
    launchVelocity: 18,
    // Toward the Academy House roof (centre -42, -108).
    forward: [0, 1],
    forwardSpeed: 5,
    cooldown: 0.8,
    target: "Academy House roof",
    color: "#fbbf24",
  },
  {
    id: "pad-garden",
    position: [72, -1.42, 49.5],
    radius: 1.0,
    launchVelocity: 17.5,
    // Toward the Garden Lodge roof (centre 72, 44).
    forward: [0, -1],
    forwardSpeed: 5,
    cooldown: 0.8,
    target: "Garden Lodge roof",
    color: "#34d399",
  },
];
