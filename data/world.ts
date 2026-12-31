import type { InteractionPoint, SectionId, Vec3, ZoneDefinition } from "@/types";

/* ================================================================== */
/*  WORLD CONFIGURATION                                               */
/*  Everything that connects the 3D island to the portfolio lives     */
/*  here: where the player spawns, which landmark opens which         */
/*  section, how big each interaction radius is, and the tuning       */
/*  values for movement, the camera and physics.                      */
/*  Coordinates are in the building GLB's own units (Y is up).        */
/* ================================================================== */

export interface WorldConfig {
  buildingUrl: string;
  spawn: { position: Vec3; cameraYaw: number };
  /** Falling below this height (or leaving the world bounds) respawns the player. */
  killY: number;
  respawnBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  minimap: {
    src: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    aspect: number;
  };
  character: {
    url: string;
    skinUrl: string;
    animations: { idle: string; walk: string; run: string; jump: string };
    /** Target visual height in world units. */
    height: number;
    /** Capsule radius (world units). */
    capsuleRadius: number;
    /** Capsule half-height of the cylindrical section (world units). */
    capsuleHalfHeight: number;
    /** Rotation (radians) added so the model faces its movement direction. */
    modelYawOffset: number;
    /** Multiplier applied to the animation clip playback speed. */
    animationSpeed: number;
    /** Extra playback multiplier for the Run clip only, so the leg cadence keeps up with the run speed. */
    runAnimationBoost: number;
    /** Vertical scale of the character while fully crouched (1 = full height). */
    crouchHeightScale: number;
    /** Forward lean (radians) applied to the character while fully crouched. */
    crouchLean: number;
  };
  movement: {
    walkSpeed: number;
    runSpeed: number;
    /** Movement speed while crouched (running is disabled while crouched). */
    crouchSpeed: number;
    /** How quickly the crouch pose blends in / out (higher = snappier). */
    crouchTransitionRate: number;
    acceleration: number;
    deceleration: number;
    airControl: number;
    gravity: number;
    jumpHeight: number;
    turnSpeed: number;
    coyoteTime: number;
    jumpBufferTime: number;
    jumpCooldown: number;
    maxSlopeClimbDeg: number;
    minSlopeSlideDeg: number;
    autostepMaxHeight: number;
    autostepMinWidth: number;
    snapToGround: number;
    controllerOffset: number;
  };
  camera: {
    fov: number;
    near: number;
    far: number;
    targetHeight: number;
    /** Look-at height above the player's feet while crouched. */
    crouchTargetHeight: number;
    /** First-person eye height above the feet (standing / crouched). */
    firstPersonEyeHeight: number;
    firstPersonCrouchEyeHeight: number;
    /** First-person look up/down limit in radians. */
    firstPersonPitchLimit: number;
    /** Seconds for the camera to fly between view modes. */
    viewBlendSeconds: number;
    distance: number;
    minDistance: number;
    maxDistance: number;
    pitch: number;
    minPitch: number;
    maxPitch: number;
    mouseSensitivity: number;
    wheelSensitivity: number;
    collisionPadding: number;
    followSmooth: number;
    clampSmooth: number;
    expandSmooth: number;
    introBlendSeconds: number;
    returnBlendSeconds: number;
  };
  cinematic: {
    center: Vec3;
    radius: number;
    height: number;
    speed: number;
    startAngle: number;
    lookAt: Vec3;
  };
  /** Building mesh nodes that are decorative overlays / foliage and should not block the player. */
  collisionExcludeNodes: string[];
}

export const WORLD: WorldConfig = {
  buildingUrl: "/models/skyloft.glb",
  spawn: { position: [-9, 12.05, -8], cameraYaw: 0.51 },
  killY: -20,
  respawnBounds: { minX: -104, maxX: 156, minZ: -144, maxZ: 84 },
  minimap: {
    src: "/images/minimap.png",
    minX: -102,
    maxX: 154,
    minZ: -142,
    maxZ: 82,
    aspect: 1024 / 896,
  },
  character: {
    url: "/models/character/character.glb",
    skinUrl: "/models/character/skin.png",
    animations: {
      idle: "/models/character/idle.glb",
      walk: "/models/character/walk.glb",
      run: "/models/character/run.glb",
      jump: "/models/character/jump.glb",
    },
    // Kept short enough to pass under every arch, gate and tunnel on the island.
    height: 2.6,
    capsuleRadius: 0.45,
    capsuleHalfHeight: 0.85,
    modelYawOffset: 0,
    animationSpeed: 1.15,
    runAnimationBoost: 1.5,
    crouchHeightScale: 0.68,
    crouchLean: 0.16,
  },
  movement: {
    walkSpeed: 6.5,
    runSpeed: 18.5,
    crouchSpeed: 3.2,
    crouchTransitionRate: 14,
    acceleration: 46,
    deceleration: 58,
    airControl: 0.42,
    gravity: 36,
    jumpHeight: 2.7,
    turnSpeed: 13,
    coyoteTime: 0.12,
    jumpBufferTime: 0.14,
    jumpCooldown: 0.12,
    maxSlopeClimbDeg: 50,
    minSlopeSlideDeg: 58,
    autostepMaxHeight: 1.0,
    autostepMinWidth: 0.5,
    snapToGround: 0.7,
    controllerOffset: 0.12,
  },
  camera: {
    fov: 50,
    near: 0.3,
    far: 1400,
    targetHeight: 1.95,
    crouchTargetHeight: 1.35,
    firstPersonEyeHeight: 2.3,
    firstPersonCrouchEyeHeight: 1.55,
    firstPersonPitchLimit: 1.15,
    viewBlendSeconds: 0.5,
    distance: 15.5,
    minDistance: 7,
    maxDistance: 26,
    pitch: 0.32,
    minPitch: 0.04,
    maxPitch: 1.05,
    mouseSensitivity: 0.0042,
    wheelSensitivity: 0.012,
    collisionPadding: 0.6,
    followSmooth: 15,
    clampSmooth: 26,
    expandSmooth: 4.5,
    introBlendSeconds: 1.8,
    returnBlendSeconds: 1.3,
  },
  cinematic: {
    center: [18, 0, -36],
    radius: 158,
    height: 66,
    speed: 0.032,
    startAngle: 0.62,
    lookAt: [12, 8, -38],
  },
  collisionExcludeNodes: [
    // Tree canopies / foliage (alpha-blended) — walk underneath without snagging.
    "obj86_mat25_0",
    "obj66_mat38_0",
    "obj40_mat24_0",
    "obj71_mat36_0",
    // Thin overlay (mist / puddle decals) sitting 0.01 above the real ground.
    "obj76_mat19_0",
    // Tiny hanging debris under the island.
    "obj36_mat77_0",
    "obj38_mat71_0",
  ],
};

/* ------------------------------------------------------------------ */
/*  ROOM → SECTION MAPPING                                             */
/*  Each beacon sits on verified walkable ground of the existing       */
/*  building. Change coordinates / radius here to remap the sections.  */
/* ------------------------------------------------------------------ */

export const interactions: InteractionPoint[] = [
  {
    id: "landmark-about",
    section: "about",
    landmark: "Central Plaza",
    hint: "Start here — who I am and how I build.",
    position: [-11.5, 11.78, -12.5],
    approach: [-9.5, 12.05, -9.2],
    approachYaw: 0.545,
    radius: 6.5,
  },
  {
    id: "landmark-skills",
    section: "skills",
    landmark: "Artisan's Terrace",
    hint: "26 technologies across the stack.",
    position: [43.5, 3.98, -11.5],
    approach: [40.5, 4.05, -8.0],
    approachYaw: -0.71,
    radius: 6.0,
  },
  {
    id: "landmark-projects",
    section: "projects",
    landmark: "Makers' Plaza",
    hint: "Things I've designed, built and shipped.",
    position: [9, 0.04, 48],
    approach: [9, 0.15, 53.2],
    approachYaw: 0.0,
    radius: 6.5,
  },
  {
    id: "landmark-education",
    section: "education",
    landmark: "The Academy",
    hint: "Academic background and learning path.",
    position: [-66, 22.9, -86],
    approach: [-66, 23.0, -81.6],
    approachYaw: 0.0,
    radius: 6.5,
  },
  {
    id: "landmark-achievements",
    section: "achievements",
    landmark: "Legacy Garden",
    hint: "Milestones, awards and moments of pride.",
    position: [74, -1.36, 48.8],
    approach: [74, -1.2, 53.2],
    approachYaw: 0.0,
    radius: 6.5,
  },
  {
    id: "landmark-contact",
    section: "contact",
    landmark: "Mirror Lake",
    hint: "Ways to reach me and follow my work.",
    position: [72, -6.84, -58],
    approach: [69.5, -6.65, -52.8],
    approachYaw: -0.448,
    radius: 6.5,
  },
];

/** Interaction points indexed by section (every section has exactly one beacon). */
export const interactionBySection: Record<SectionId, InteractionPoint> = interactions.reduce(
  (acc, point) => {
    acc[point.section] = point;
    return acc;
  },
  {} as Record<SectionId, InteractionPoint>,
);

export const interactionById: Record<string, InteractionPoint> = interactions.reduce(
  (acc, point) => {
    acc[point.id] = point;
    return acc;
  },
  {} as Record<string, InteractionPoint>,
);

/* ------------------------------------------------------------------ */
/*  NAMED AREAS (HUD location indicator)                               */
/* ------------------------------------------------------------------ */

export const zones: ZoneDefinition[] = [
  { id: "zone-about", name: "Central Plaza", center: [-11.5, -12.5], radius: 17, section: "about" },
  {
    id: "zone-skills",
    name: "Artisan's Terrace",
    center: [43.5, -11.5],
    radius: 13,
    section: "skills",
  },
  { id: "zone-contact", name: "Mirror Lake", center: [72, -58], radius: 26, section: "contact" },
  {
    id: "zone-projects",
    name: "Makers' Plaza",
    center: [9, 48],
    radius: 17,
    section: "projects",
  },
  {
    id: "zone-achievements",
    name: "Legacy Garden",
    center: [74, 48.8],
    radius: 13,
    section: "achievements",
  },
  { id: "zone-education", name: "The Academy", center: [-66, -86], radius: 24, section: "education" },
];

export const WILD_ZONE: ZoneDefinition = {
  id: "zone-wilds",
  name: "Sky Loft",
  center: [0, 0],
  radius: 0,
};

/* --------------------------- helpers ------------------------------ */

/** Returns true when the point is inside the respawn boundary. */
export function isInsideWorld(x: number, z: number): boolean {
  const b = WORLD.respawnBounds;
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export const spawnPosition: Vec3 = WORLD.spawn.position;

/* ------------------------------------------------------------------ */
/*  EXPLORER CHARACTER OPTIONS                                         */
/*  Players can pick any body shape and outfit in the pause menu.      */
/* ------------------------------------------------------------------ */

export interface CharacterModelOption {
  id: string;
  label: string;
  url: string;
}

export interface CharacterSkinOption {
  id: string;
  label: string;
  url: string;
}

export const characterModels: CharacterModelOption[] = [
  { id: "feminine", label: "Feminine", url: "/models/character/character.glb" },
  { id: "medium", label: "Medium", url: "/models/character/character-medium.glb" },
  { id: "large", label: "Large", url: "/models/character/character-large.glb" },
  { id: "small", label: "Small", url: "/models/character/character-small.glb" },
];

export const characterSkins: CharacterSkinOption[] = [
  { id: "cyborg", label: "Cyborg", url: "/models/character/skin.png" },
  { id: "adventurer", label: "Adventurer", url: "/models/character/adventurer.png" },
  { id: "skater-feminine", label: "Skater F", url: "/models/character/skater-feminine.png" },
  { id: "skater-masculine", label: "Skater M", url: "/models/character/skater-masculine.png" },
  { id: "criminal", label: "Criminal", url: "/models/character/criminal-masculine.png" },
];

export const DEFAULT_CHARACTER_MODEL = characterModels[0].id;
export const DEFAULT_CHARACTER_SKIN = characterSkins[0].id;
