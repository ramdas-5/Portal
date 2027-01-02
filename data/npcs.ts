import { profile, sectionMeta, totalSkills } from "@/data/portfolio";
import { interactions } from "@/data/world";

/* ================================================================== */
/*  ISLAND NPCs                                                       */
/*  Friendly islanders explore the whole island using pathfinding.    */
/*  Walk up to one and press E (or F) to start a conversation.        */
/* ================================================================== */

export interface NpcQuestion {
  id: string;
  question: string;
  answer: string;
}

export interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  /** Character registry id (see data/assets.ts). Uses embedded-animation models. */
  characterId: string;
  /** Base walk speed (world units/s). */
  speed: number;
  /** Optional faster run speed used when crossing long distances. */
  runSpeed?: number;
  greeting: string;
  /** Optional NPC-specific questions appended to the shared list. */
  questions?: NpcQuestion[];
}

const landmarkList = interactions
  .map((point) => `${point.landmark} (${sectionMeta[point.section].title})`)
  .join(", ");

/** Questions every NPC can answer. Edit answers here. */
export const npcQuestions: NpcQuestion[] = [
  {
    id: "who",
    question: "Who is Ramdas?",
    answer: `${profile.name} is a ${profile.role}. ${profile.about[0]}`,
  },
  {
    id: "done",
    question: "What has he done?",
    answer: `He has built full-stack web applications across the whole stack. He works with ${totalSkills} technologies: TypeScript, React, Next.js, Node.js, databases, Docker and more. Visit the Skills beacon at the Artisan's Terrace and the Projects beacon at Makers' Plaza to see the details.`,
  },
  {
    id: "contact",
    question: "How can I contact him?",
    answer: `${profile.contactIntro} Portfolio: ${profile.portfolio.url} · LinkedIn: ${profile.linkedin.url}. You can also walk to the Mirror Lake beacon for the Contact section.`,
  },
  {
    id: "map",
    question: "Where can I find the details on the map?",
    answer: `Look for the glowing beacons on the island: ${landmarkList}. Walk up to a beacon and press E to open that section. Press Q at any time to open Quick Nav and jump to a landmark.`,
  },
  {
    id: "explore",
    question: "What can I do on this island?",
    answer:
      "Explore freely. Press E at a glowing beacon to open a portfolio section, press E (or F) near an islander to talk, press V to switch camera views, and press Ctrl to crouch. The houses are open — walk through the doors, and use the glowing jump pads to launch onto the rooftops. Press Esc to pause or free the mouse.",
  },
  {
    id: "houses",
    question: "Can I go inside the houses?",
    answer:
      "Yes. Every house on the island has an open doorway and a furnished room. Walk straight through the door. Stand on a glowing jump pad beside a tall house to launch onto its roof.",
  },
];

export const npcs: NpcDefinition[] = [
  {
    id: "npc-plaza",
    name: "Mira",
    role: "Plaza Guide",
    characterId: "mini-female-a",
    speed: 2.5,
    runSpeed: 4.6,
    greeting: "I love walking around the plaza. Need directions?",
  },
  {
    id: "npc-skills",
    name: "Taro",
    role: "Terrace Tinkerer",
    characterId: "blocky-b",
    speed: 2.0,
    runSpeed: 4.0,
    greeting: "I roam the terrace and the hills. Want to know about Ramdas?",
  },
  {
    id: "npc-projects",
    name: "Nila",
    role: "Plaza Builder",
    characterId: "mini-female-b",
    speed: 2.6,
    runSpeed: 4.8,
    greeting: "I explore the whole island. Ask me anything!",
  },
  {
    id: "npc-education",
    name: "Master Orin",
    role: "Academy Scholar",
    characterId: "blocky-m",
    speed: 2.0,
    runSpeed: 4.0,
    greeting: "I walk the paths near the Academy. What would you like to know?",
  },
  {
    id: "npc-achievements",
    name: "Sera",
    role: "Garden Keeper",
    characterId: "mini-female-c",
    speed: 2.4,
    runSpeed: 4.4,
    greeting: "I take long walks around the garden. Ask me anything.",
  },
  {
    id: "npc-contact",
    name: "Lake Warden",
    role: "Mirror Lake Guide",
    characterId: "blocky-k",
    speed: 2.1,
    runSpeed: 4.2,
    greeting: "I walk around the lake. You can find every way to reach Ramdas.",
  },
  {
    id: "npc-courier",
    name: "Pip",
    role: "Sky Courier",
    characterId: "mini-male-a",
    speed: 2.8,
    runSpeed: 5.0,
    greeting: "I run messages across the island. Need help?",
  },
  {
    id: "npc-watcher",
    name: "Luna",
    role: "Cloud Watcher",
    characterId: "mini-female-d",
    speed: 2.2,
    runSpeed: 4.2,
    greeting: "I watch the clouds from every corner. Ask me a question.",
  },
  {
    id: "npc-warden",
    name: "Bram",
    role: "Bridge Warden",
    characterId: "blocky-h",
    speed: 2.0,
    runSpeed: 4.0,
    greeting: "I keep the bridges safe. Do you want to know about Ramdas?",
  },
  {
    id: "npc-robot",
    name: "Caretaker",
    role: "House Keeper",
    characterId: "mini-robot",
    speed: 1.9,
    runSpeed: 3.8,
    greeting: "Beep. Welcome. The houses are open. The pets are friendly.",
  },
  {
    id: "npc-knight",
    name: "Sir Bramble",
    role: "Roof Watch",
    characterId: "mini-knight",
    speed: 2.0,
    runSpeed: 4.0,
    greeting: "I patrol the plazas. Try the jump pads to reach the rooftops!",
  },
  {
    id: "npc-gardener",
    name: "Asha",
    role: "Herb Grower",
    characterId: "mini-female-e",
    speed: 2.3,
    runSpeed: 4.3,
    greeting: "The hills are full of paths. Ask me anything.",
  },
  {
    id: "npc-baker",
    name: "Tali",
    role: "Village Baker",
    characterId: "mini-female-f",
    speed: 2.4,
    runSpeed: 4.5,
    greeting: "I walk from house to house. Every house is full now!",
  },
  {
    id: "npc-ferryman",
    name: "Bero",
    role: "Sky Ferryman",
    characterId: "mini-male-b",
    speed: 2.6,
    runSpeed: 4.8,
    greeting: "I know every corner of the island. Need a tip?",
  },
  {
    id: "npc-scholar",
    name: "Cato",
    role: "Roof Scholar",
    characterId: "mini-male-c",
    speed: 2.1,
    runSpeed: 4.1,
    greeting: "Use the jump pads near the tall houses to reach the roofs.",
  },
  {
    id: "npc-runner",
    name: "Dax",
    role: "Path Runner",
    characterId: "mini-male-d",
    speed: 2.8,
    runSpeed: 5.2,
    greeting: "I run the whole island. Want to know about Ramdas?",
  },
  {
    id: "npc-scout",
    name: "Eli",
    role: "Hill Scout",
    characterId: "mini-male-e",
    speed: 2.5,
    runSpeed: 4.6,
    greeting: "I watch the paths from the hills. Ask me a question.",
  },
  {
    id: "npc-angler",
    name: "Finn",
    role: "Lake Angler",
    characterId: "mini-male-f",
    speed: 2.2,
    runSpeed: 4.2,
    greeting: "I walk beside the water. The lake is a calm place.",
  },
  {
    id: "npc-guide",
    name: "Arlo",
    role: "Island Guide",
    characterId: "blocky-a",
    speed: 2.2,
    runSpeed: 4.2,
    greeting: "Welcome! I can point you to every landmark.",
  },
  {
    id: "npc-ranger",
    name: "Rhea",
    role: "Terrace Ranger",
    characterId: "blocky-c",
    speed: 2.3,
    runSpeed: 4.4,
    greeting: "I keep watch over the terraces. Ask me anything.",
  },
  {
    id: "npc-tinkerer",
    name: "Tink",
    role: "Pad Tinkerer",
    characterId: "blocky-e",
    speed: 2.1,
    runSpeed: 4.1,
    greeting: "I look after the jump pads near the tall houses.",
  },
  {
    id: "npc-guard",
    name: "Vik",
    role: "Island Guard",
    characterId: "blocky-g",
    speed: 2.0,
    runSpeed: 4.0,
    greeting: "All paths are safe. Do you want to know about Ramdas?",
  },
];

export function findNpc(id: string | null): NpcDefinition | null {
  if (!id) return null;
  return npcs.find((npc) => npc.id === id) ?? null;
}

/** Shared + per-NPC questions for a conversation. */
export function questionsForNpc(npc: NpcDefinition): NpcQuestion[] {
  return [...(npc.questions ?? []), ...npcQuestions];
}
