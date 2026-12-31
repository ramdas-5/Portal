/* ------------------------------------------------------------------ */
/*  Shared types for PORTAL                                            */
/* ------------------------------------------------------------------ */

export type SectionId =
  | "about"
  | "skills"
  | "projects"
  | "education"
  | "achievements"
  | "contact";

export type Phase = "loading" | "welcome" | "select" | "playing";

/** Camera perspective: behind the explorer, through their eyes, or in front facing them. */
export type ViewMode = "third" | "first" | "second";

export type Vec3 = [number, number, number];

export type IconKey = "user" | "cpu" | "folder" | "graduation" | "trophy" | "mail";

export type SkillGroupIcon = "braces" | "layout" | "server" | "database" | "tool";

/** Presentation metadata for one portfolio section (content lives in data/portfolio.ts). */
export interface SectionMeta {
  id: SectionId;
  /** 1-based order shown in the UI, e.g. "01". */
  index: number;
  title: string;
  /** Small uppercase label above the title. */
  kicker: string;
  /** Short label used in navigation lists. */
  navLabel: string;
  /** One-line description used by Quick Nav and room prompts. */
  description: string;
  /** Accent colour (hex) used in 3D markers and UI. */
  accent: string;
  icon: IconKey;
}

/** A landmark in the 3D world that opens a portfolio section. */
export interface InteractionPoint {
  id: string;
  section: SectionId;
  /** Display name of the physical place (e.g. "The Academy"). */
  landmark: string;
  /** Short line shown in prompts and Quick Nav. */
  hint: string;
  /** World-space ground point of the beacon (x, y, z). */
  position: Vec3;
  /** Where the character is placed when fast-travelling here. Must be inside `radius`. */
  approach: Vec3;
  /** Camera yaw (radians) on arrival, chosen so the beacon is in front of the player. */
  approachYaw: number;
  /** Proximity radius in world units. */
  radius: number;
}

/** A named area used for the HUD indicator. */
export interface ZoneDefinition {
  id: string;
  name: string;
  center: [number, number];
  radius: number;
  section?: SectionId;
}

export interface TeleportRequest {
  nonce: number;
  position: Vec3;
  cameraYaw: number;
  /** Optional label shown while the fade transition plays. */
  label?: string;
}

/* ----------------------------- content ---------------------------- */

export interface SocialLink {
  label: string;
  handle: string;
  url: string;
}

export interface ContactField {
  label: string;
  value: string | null;
  href?: string;
  isPlaceholder: boolean;
  placeholderHint?: string;
}

export interface SkillGroup {
  id: string;
  title: string;
  icon: SkillGroupIcon;
  items: string[];
}

/** A configurable content entry that may still be a placeholder. */
export interface ContentEntry {
  /** Short title, e.g. "Project Slot 01". */
  title: string;
  /** Supporting line: institution, issuer, year, etc. */
  meta: string;
  /** Body copy. */
  detail: string;
  /** Bullet-style highlights. */
  points?: string[];
  /** Tags / stack. */
  tags?: string[];
  /** Optional external link. */
  link?: { label: string; url: string };
  /** True while the entry is a placeholder that the owner should replace. */
  isPlaceholder?: boolean;
  /** Where to edit this entry (shown on placeholders). */
  editPath?: string;
}
