import type { Vec3 } from "@/types";

/* ------------------------------------------------------------------ */
/*  PHYSICS JUMP PADS                                                  */
/*  Walking onto a pad applies an upward velocity impulse (plus a      */
/*  small forward push toward the rooftop). The player travels through */
/*  the air under normal gravity — no teleporting.                     */
/*                                                                     */
/*  Each pad sits on the ground beside one of the four real Skyloft    */
/*  houses and launches the player onto that building's roof.          */
/*  Positions / velocities were verified against the map collision     */
/*  trimesh with the largest character capsule.                        */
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
    position: [-23, 1.3, 1],
    radius: 1.0,
    launchVelocity: 31,
    // Plaza Cottage: launch north from the plaza below onto the flat roof.
    forward: [0, -1],
    forwardSpeed: 7,
    cooldown: 0.8,
    target: "Plaza Cottage roof",
    color: "#5ee7ff",
  },
  {
    id: "pad-garden",
    position: [88, -1.41, 41],
    radius: 1.0,
    launchVelocity: 28.5,
    // Garden Study: launch north-west from the garden courtyard onto the roof.
    forward: [-0.625, -0.781],
    forwardSpeed: 7.2,
    cooldown: 0.8,
    target: "Garden Study roof",
    color: "#34d399",
  },
  {
    id: "pad-teal",
    position: [88.5, 4.69, -11.5],
    radius: 1.0,
    launchVelocity: 27.5,
    // Terrace Study: launch east from the Artisan's Terrace onto the round roof.
    forward: [0.9566, 0.2917],
    forwardSpeed: 9.2,
    cooldown: 0.8,
    target: "Terrace Study roof",
    color: "#2dd4bf",
  },
  {
    id: "pad-red",
    position: [45, 1.25, -39.5],
    radius: 1.0,
    launchVelocity: 30,
    // Round Hill House: launch east from the plaza path onto its domed roof.
    forward: [0.9975, 0.0704],
    forwardSpeed: 7.6,
    cooldown: 0.8,
    target: "Round Hill House roof",
    color: "#f87171",
  },
  {
    id: "pad-hall",
    position: [-20.5, 11.7, -37],
    radius: 1.0,
    launchVelocity: 24,
    // Central Hall: launch east from the plaza onto its lower roof terrace.
    forward: [1, 0],
    forwardSpeed: 7.5,
    cooldown: 0.8,
    target: "Central Hall roof",
    color: "#f472b6",
  },
  {
    id: "pad-academy",
    position: [-56, 12.4, -108],
    radius: 1.0,
    launchVelocity: 30,
    // The Academy (Education area): launch north onto the hall roof.
    forward: [0, -1],
    forwardSpeed: 9,
    cooldown: 0.8,
    target: "Academy hall roof",
    color: "#60a5fa",
  },
  {
    id: "pad-south-tower",
    position: [23.8, 4.88, 67.8],
    radius: 1.0,
    launchVelocity: 36.3,
    // Tall south tower beside Makers' Plaza: launch north onto its roof.
    forward: [0.0274, -0.9996],
    forwardSpeed: 7.2,
    cooldown: 0.8,
    target: "South tower roof",
    color: "#fbbf24",
  },
  {
    id: "pad-high-tower",
    position: [115.3, 17.12, -46.3],
    radius: 1.0,
    launchVelocity: 48,
    // Tallest structure on the east side: launch north onto its high roof.
    forward: [0, -1],
    forwardSpeed: 12,
    cooldown: 0.8,
    target: "East high tower roof",
    color: "#818cf8",
  },
  {
    id: "pad-academy-top",
    position: [-52.3, 12.38, -75.2],
    radius: 1.0,
    launchVelocity: 29.4,
    // Tall Academy building: launch north-west onto the top roof where the
    // Education landmark point sits.
    forward: [-0.7071, -0.7071],
    forwardSpeed: 2.3,
    cooldown: 0.8,
    target: "Academy top roof",
    color: "#38bdf8",
  },
  {
    id: "pad-lodge",
    position: [-13.75, 0, 43.75],
    radius: 1.0,
    launchVelocity: 19.5,
    // Hill Lodge: launch west from the path onto its roof.
    forward: [-0.9848, -0.1738],
    forwardSpeed: 5.1,
    cooldown: 0.8,
    target: "Hill Lodge roof",
    color: "#fbbf24",
  },
];
