/* ------------------------------------------------------------------ */
/*  Central asset configuration + character registry                   */
/*  Every playable character, pet and furniture asset path lives here. */
/*  Assets inspected from the provided Kenney kits (see README).       */
/* ------------------------------------------------------------------ */

export const ASSET_PATHS = {
  building: "/models/skyloft.glb",
  characters: {
    protagonistDir: "/models/character",
    blockyDir: "/models/blocky",
    miniDir: "/models/mini",
  },
  petsDir: "/models/pets",
  furnitureDir: "/models/furniture",
  protagonistAnimations: {
    idle: "/models/character/idle.glb",
    walk: "/models/character/walk.glb",
    run: "/models/character/run.glb",
    jump: "/models/character/jump.glb",
  },
} as const;

export type CharacterCategory = "protagonist" | "blocky" | "mini";

export interface CharacterEmbeddedAnimations {
  idle?: string;
  walk?: string;
  run?: string;
  jump?: string;
}

export interface CharacterDefinition {
  id: string;
  name: string;
  category: CharacterCategory;
  /** Human readable tag shown on the selection card. */
  tag: string;
  modelUrl: string;
  /**
   * Visual height in world units. The collider, camera and interaction
   * heights are derived from this value, so each model keeps its own
   * proportions instead of sharing one fixed capsule.
   */
  height: number;
  /** Capsule radius (world units). */
  capsuleRadius: number;
  /** Extra vertical offset applied to the model so feet touch the ground. */
  groundOffset: number;
  /** Yaw rotation added to align the model's forward axis with movement. */
  modelYawOffset: number;
  /** Movement speed multiplier (relative to the base world tuning). */
  speedScale: number;
  /** Where the animation clips come from. */
  animationMode: "external" | "embedded";
  /** Clip names inside the model GLB when animationMode is "embedded". */
  embeddedAnimations?: CharacterEmbeddedAnimations;
  /** Accent colour used in the character selection UI. */
  accent: string;
  description: string;
  /** Whether the asset can be used as a playable / NPC character. */
  compatible: boolean;
  /** Exact reason when an asset cannot be used as a character. */
  incompatibleReason?: string;
  /** Optional texture override used by the protagonist outfit picker. */
  usesSkins?: boolean;
}

const PROTAGONIST_DEFS: CharacterDefinition[] = [
  {
    id: "protagonist-feminine",
    name: "Nova",
    category: "protagonist",
    tag: "Protagonist · Agile",
    modelUrl: `${ASSET_PATHS.characters.protagonistDir}/character-feminine.glb`,
    height: 1.72,
    capsuleRadius: 0.36,
    groundOffset: 0,
    modelYawOffset: 0,
    speedScale: 1.06,
    animationMode: "external",
    accent: "#5ee7ff",
    description: "Light on her feet. The fastest sprinter of the original crew.",
    compatible: true,
    usesSkins: true,
  },
  {
    id: "protagonist-medium",
    name: "Atlas",
    category: "protagonist",
    tag: "Protagonist · Balanced",
    modelUrl: `${ASSET_PATHS.characters.protagonistDir}/character-medium.glb`,
    height: 1.88,
    capsuleRadius: 0.38,
    groundOffset: 0,
    modelYawOffset: 0,
    speedScale: 1,
    animationMode: "external",
    accent: "#a78bfa",
    description: "The all-round explorer. Balanced height, reach and speed.",
    compatible: true,
    usesSkins: true,
  },
  {
    id: "protagonist-large",
    name: "Boulder",
    category: "protagonist",
    tag: "Protagonist · Strong",
    modelUrl: `${ASSET_PATHS.characters.protagonistDir}/character-large.glb`,
    height: 1.84,
    capsuleRadius: 0.43,
    groundOffset: 0,
    modelYawOffset: 0,
    speedScale: 0.94,
    animationMode: "external",
    accent: "#fbbf24",
    description: "Broad shoulders and steady steps. Built for heavy terrain.",
    compatible: true,
    usesSkins: true,
  },
  {
    id: "protagonist-small",
    name: "Pip",
    category: "protagonist",
    tag: "Protagonist · Compact",
    modelUrl: `${ASSET_PATHS.characters.protagonistDir}/character-small.glb`,
    height: 1.5,
    capsuleRadius: 0.33,
    groundOffset: 0,
    modelYawOffset: 0,
    speedScale: 1.1,
    animationMode: "external",
    accent: "#34d399",
    description: "Small, quick and hard to block. Fits through tight spaces.",
    compatible: true,
    usesSkins: true,
  },
];

const BLOCKY_NAMES: [string, string, string][] = [
  ["a", "Scout", "#60a5fa"],
  ["b", "Pilot", "#f472b6"],
  ["c", "Ranger", "#4ade80"],
  ["d", "Cadet", "#facc15"],
  ["e", "Tinker", "#fb923c"],
  ["f", "Archer", "#a78bfa"],
  ["g", "Viking", "#f87171"],
  ["h", "Nomad", "#38bdf8"],
  ["i", "Miner", "#fbbf24"],
  ["j", "Captain", "#c084fc"],
  ["k", "Rogue", "#2dd4bf"],
  ["l", "Medic", "#f9a8d4"],
  ["m", "Scholar", "#818cf8"],
  ["n", "Diver", "#22d3ee"],
  ["o", "Runner", "#86efac"],
  ["p", "Guard", "#fde047"],
  ["q", "Chef", "#fdba74"],
  ["r", "Explorer", "#67e8f9"],
];

const BLOCKY_DEFS: CharacterDefinition[] = BLOCKY_NAMES.map(([letter, name, accent]) => ({
  id: `blocky-${letter}`,
  name,
  category: "blocky" as const,
  tag: "Blocky · Built-in clips",
  modelUrl: `${ASSET_PATHS.characters.blockyDir}/character-${letter}.glb`,
  height: 1.8,
  capsuleRadius: 0.42,
  groundOffset: 0,
  modelYawOffset: 0,
  speedScale: 1,
  animationMode: "embedded" as const,
  embeddedAnimations: { idle: "idle", walk: "walk", run: "sprint" },
  accent,
  description: "Chunky block-style adventurer with idle, walk and sprint clips.",
  compatible: true,
}));

const MINI_DEFS_DATA: [string, string, string][] = [
  ["character-alien", "Zorg", "#a3e635"],
  ["character-female-a", "Ada", "#f472b6"],
  ["character-female-b", "Bea", "#fb7185"],
  ["character-female-c", "Cleo", "#c084fc"],
  ["character-female-d", "Dara", "#f0abfc"],
  ["character-female-e", "Esha", "#fda4af"],
  ["character-female-f", "Faye", "#fdba74"],
  ["character-knight", "Sir Bramble", "#facc15"],
  ["character-male-a", "Max", "#60a5fa"],
  ["character-male-b", "Ben", "#38bdf8"],
  ["character-male-c", "Cid", "#2dd4bf"],
  ["character-male-d", "Dan", "#34d399"],
  ["character-male-e", "Eli", "#86efac"],
  ["character-male-f", "Finn", "#a3e635"],
  ["character-male-g", "Gus", "#fbbf24"],
  ["character-raider", "Rook", "#f87171"],
  ["character-robot", "Unit-7", "#22d3ee"],
  ["character-soldier", "Major", "#94a3b8"],
  ["character-worker", "Wrench", "#fb923c"],
  ["character-zombie", "Shamble", "#84cc16"],
];

const MINI_DEFS: CharacterDefinition[] = MINI_DEFS_DATA.map(([file, name, accent]) => ({
  id: `mini-${file.replace("character-", "")}`,
  name,
  category: "mini" as const,
  tag: "Mini · Built-in clips",
  modelUrl: `${ASSET_PATHS.characters.miniDir}/${file}.glb`,
  height: 1.28,
  capsuleRadius: 0.3,
  groundOffset: 0,
  modelYawOffset: 0,
  speedScale: 1.12,
  animationMode: "embedded" as const,
  embeddedAnimations: { idle: "idle", walk: "walk", run: "sprint", jump: "jump" },
  accent,
  description: "Compact mini character. Small collider, fast feet, full animation set.",
  compatible: true,
}));

/** Assets from the kits that are props (not characters) and why they are excluded. */
export const INCOMPATIBLE_CHARACTER_ASSETS: { file: string; reason: string }[] = [
  {
    file: "kenney_mini-characters/aid-*.glb, item-*.glb, shield-*.glb, weapon-*.glb, wheelchair-*.glb",
    reason: "Accessory / prop meshes. They have no character body, rig or locomotion animations.",
  },
];

export const CHARACTERS: CharacterDefinition[] = [
  ...PROTAGONIST_DEFS,
  ...BLOCKY_DEFS,
  ...MINI_DEFS,
];

export const DEFAULT_CHARACTER_ID = "protagonist-feminine";

export function getCharacter(id: string | null | undefined): CharacterDefinition {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function charactersByCategory(category: CharacterCategory | "all"): CharacterDefinition[] {
  if (category === "all") return CHARACTERS;
  return CHARACTERS.filter((character) => character.category === category);
}

/** NPCs use the embedded-animation models (blocky + mini) for simple reliable playback. */
export const NPC_CHARACTER_IDS = CHARACTERS.filter(
  (character) => character.category !== "protagonist",
).map((character) => character.id);

/* ------------------------------ pets ------------------------------- */

export interface PetDefinition {
  id: string;
  name: string;
  modelUrl: string;
  /** Target visual height in world units. */
  height: number;
  /** Target walk speed (world units/s). */
  walkSpeed: number;
  accent: string;
}

const PET_DATA: [string, string, number, number, string][] = [
  ["cat", "Mochi", 0.5, 1.0, "#fb923c"],
  ["dog", "Biscuit", 0.72, 1.25, "#fbbf24"],
  ["bunny", "Clover", 0.46, 1.15, "#f9a8d4"],
  ["hamster", "Nibbles", 0.3, 0.8, "#fdba74"],
  ["fox", "Ember", 0.6, 1.2, "#f87171"],
  ["parrot", "Kiki", 0.42, 1.0, "#34d399"],
  ["penguin", "Waddles", 0.5, 0.75, "#60a5fa"],
  ["chick", "Peep", 0.28, 0.9, "#fde047"],
  ["mouse", "Pip", 0.24, 0.9, "#c084fc"],
  ["squirrel", "Nutmeg", 0.42, 1.1, "#a78bfa"],
  ["pig", "Truffle", 0.55, 0.85, "#f9a8d4"],
  ["koala", "Euca", 0.55, 0.8, "#94a3b8"],
];

export const PETS: PetDefinition[] = PET_DATA.map(([id, name, height, walkSpeed, accent]) => ({
  id,
  name,
  modelUrl: `${ASSET_PATHS.petsDir}/animal-${id}.glb`,
  height,
  walkSpeed,
  accent,
}));

export function getPet(id: string): PetDefinition | undefined {
  return PETS.find((pet) => pet.id === id);
}

/* --------------------------- furniture ----------------------------- */

/** Scale applied to every Kenney furniture-kit model so it matches a 1.8u tall person. */
export const FURNITURE_SCALE = 1.8;

/**
 * Per-model scale overrides. The Kenney bed meshes are modelled much larger
 * than the rest of the kit, so they get their own scale to fit real bedrooms.
 */
export const FURNITURE_SCALE_OVERRIDES: Record<string, number> = {
  bedSingle: 1.05,
  bedDouble: 1.3,
  bedBunk: 1.2,
};

/** Final world scale for a furniture asset. */
export function furnitureScale(id: string): number {
  return FURNITURE_SCALE_OVERRIDES[id] ?? FURNITURE_SCALE;
}

export interface FurnitureAsset {
  id: string;
  name: string;
  modelUrl: string;
  /** Unscaled model dimensions (from the GLB bounds). */
  w: number;
  d: number;
  h: number;
  /** True for pieces that block walking (adds a collider). */
  solid: boolean;
  /** Placement hint used by the procedural interior generator. */
  slot: "floor" | "wall" | "surface" | "decor";
}

type FurnRow = [string, string, number, number, number, boolean, FurnitureAsset["slot"]];

const FURNITURE_ROWS: FurnRow[] = [
  ["bedSingle", "Single Bed", 1.62, 1.89, 0.51, true, "wall"],
  ["bedDouble", "Double Bed", 1.62, 1.91, 0.51, true, "wall"],
  ["bedBunk", "Bunk Bed", 1.62, 1.89, 0.98, true, "wall"],
  ["sideTable", "Bedside Table", 0.53, 0.22, 0.38, true, "wall"],
  ["sideTableDrawers", "Drawer Cabinet", 0.53, 0.39, 0.38, true, "wall"],
  ["bookcaseClosed", "Wardrobe", 0.4, 0.25, 0.85, true, "wall"],
  ["bookcaseClosedDoors", "Wardrobe", 0.56, 0.27, 0.85, true, "wall"],
  ["bookcaseClosedWide", "Wide Bookcase", 0.8, 0.25, 0.79, true, "wall"],
  ["lampRoundTable", "Table Lamp", 0.15, 0.18, 0.31, false, "surface"],
  ["pillow", "Pillow", 0.23, 0.09, 0.22, false, "decor"],
  ["loungeSofa", "Sofa", 0.98, 0.41, 0.46, true, "wall"],
  ["loungeDesignSofa", "Design Sofa", 1.12, 0.41, 0.4, true, "wall"],
  ["loungeChair", "Armchair", 0.49, 0.41, 0.46, true, "floor"],
  ["tableCoffee", "Coffee Table", 0.66, 0.4, 0.23, true, "floor"],
  ["tableCoffeeGlass", "Glass Table", 0.66, 0.4, 0.23, true, "floor"],
  ["table", "Dining Table", 0.84, 0.45, 0.33, true, "floor"],
  ["tableCloth", "Dining Table", 0.84, 0.45, 0.33, true, "floor"],
  ["chair", "Chair", 0.2, 0.2, 0.47, true, "floor"],
  ["chairCushion", "Cushioned Chair", 0.2, 0.2, 0.46, true, "floor"],
  ["chairModernCushion", "Modern Chair", 0.2, 0.2, 0.46, true, "floor"],
  ["stoolBar", "Bar Stool", 0.27, 0.23, 0.43, true, "floor"],
  ["cabinetTelevision", "TV Cabinet", 0.8, 0.25, 0.31, true, "wall"],
  ["televisionModern", "Television", 0.68, 0.13, 0.45, false, "surface"],
  ["rugRectangle", "Rug", 1.57, 0.92, 0.01, false, "decor"],
  ["rugRounded", "Rug", 1.57, 0.92, 0.01, false, "decor"],
  ["rugRound", "Round Rug", 0.92, 0.92, 0.01, false, "decor"],
  ["pottedPlant", "Potted Plant", 0.25, 0.29, 0.54, false, "decor"],
  ["plantSmall1", "Plant", 0.19, 0.19, 0.28, false, "surface"],
  ["plantSmall2", "Plant", 0.19, 0.19, 0.28, false, "surface"],
  ["lampRoundFloor", "Floor Lamp", 0.15, 0.18, 0.86, true, "wall"],
  ["kitchenCabinet", "Kitchen Cabinet", 0.43, 0.48, 0.45, true, "wall"],
  ["kitchenCabinetDrawer", "Kitchen Drawer", 0.43, 0.48, 0.45, true, "wall"],
  ["kitchenStove", "Stove", 0.43, 0.48, 0.45, true, "wall"],
  ["kitchenSink", "Sink", 0.43, 0.48, 0.49, true, "wall"],
  ["kitchenFridge", "Fridge", 0.43, 0.32, 0.92, true, "wall"],
  ["kitchenFridgeSmall", "Mini Fridge", 0.43, 0.32, 0.6, true, "wall"],
  ["kitchenBar", "Kitchen Bar", 0.43, 0.21, 0.42, true, "wall"],
  ["kitchenMicrowave", "Microwave", 0.29, 0.23, 0.18, false, "surface"],
  ["kitchenCoffeeMachine", "Coffee Machine", 0.27, 0.33, 0.3, false, "surface"],
  ["kitchenBlender", "Blender", 0.17, 0.13, 0.16, false, "surface"],
  ["toaster", "Toaster", 0.19, 0.1, 0.13, false, "surface"],
  ["desk", "Desk", 0.73, 0.56, 0.38, true, "wall"],
  ["chairDesk", "Office Chair", 0.48, 0.44, 0.42, true, "floor"],
  ["bookcaseOpen", "Bookshelf", 0.4, 0.25, 0.88, true, "wall"],
  ["lampSquareTable", "Desk Lamp", 0.12, 0.18, 0.29, false, "surface"],
  ["computerScreen", "Monitor", 0.39, 0.1, 0.29, false, "surface"],
  ["computerKeyboard", "Keyboard", 0.28, 0.12, 0.03, false, "surface"],
  ["trashcan", "Trash Can", 0.5, 0.44, 0.91, true, "wall"],
  ["coatRackStanding", "Coat Rack", 0.27, 0.27, 0.77, true, "wall"],
];

export const FURNITURE: Record<string, FurnitureAsset> = Object.fromEntries(
  FURNITURE_ROWS.map(([id, name, w, d, h, solid, slot]) => [
    id,
    { id, name, modelUrl: `${ASSET_PATHS.furnitureDir}/${id}.glb`, w, d, h, solid, slot },
  ]),
);

export function furnitureUrl(id: string): string {
  return `${ASSET_PATHS.furnitureDir}/${id}.glb`;
}
