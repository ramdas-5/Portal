import { profile, sectionMeta, totalSkills } from "@/data/portfolio";
import { interactions } from "@/data/world";

/* ================================================================== */
/*  ISLAND NPCs                                                       */
/*  Friendly islanders wander all over the island. Walk up to one,    */
/*  press F, and ask them about Ramdas.                               */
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
  /** Character model id from `characterModels` in data/world.ts. */
  model: "feminine" | "medium" | "large" | "small";
  /** Skin id from `characterSkins` in data/world.ts. */
  skin: "cyborg" | "adventurer" | "skater-feminine" | "skater-masculine" | "criminal";
  /** Walk speed. Each NPC starts at a random spot and roams the whole map. */
  speed: number;
  greeting: string;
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
      "Explore freely. Press E at a glowing beacon to open a portfolio section, press F near an islander to talk, press V to switch camera views, and press Ctrl to crouch and move through small passages. Press Esc to pause or free the mouse.",
  },
];

export const npcs: NpcDefinition[] = [
  {
    id: "npc-ramdas",
    name: "Ramdas",
    role: "Full Stack Developer",
    model: "medium",
    skin: "adventurer",
    speed: 2.1,
    greeting: "Hello! I'm Ramdas. Ask me anything about my work.",
  },
  {
    id: "npc-plaza",
    name: "Mira",
    role: "Island Guide",
    model: "feminine",
    skin: "skater-feminine",
    speed: 2.3,
    greeting: "I love walking around the plaza. Need directions?",
  },
  {
    id: "npc-skills",
    name: "Taro",
    role: "Terrace Tinkerer",
    model: "large",
    skin: "skater-masculine",
    speed: 2.0,
    greeting: "I roam the terrace and the hills. Want to know about Ramdas?",
  },
  {
    id: "npc-projects",
    name: "Nila",
    role: "Plaza Builder",
    model: "small",
    skin: "criminal",
    speed: 2.4,
    greeting: "I explore the whole island. Ask me anything!",
  },
  {
    id: "npc-education",
    name: "Master Orin",
    role: "Academy Scholar",
    model: "medium",
    skin: "adventurer",
    speed: 2.0,
    greeting: "I walk the paths near the Academy. What would you like to know?",
  },
  {
    id: "npc-achievements",
    name: "Sera",
    role: "Garden Keeper",
    model: "feminine",
    skin: "cyborg",
    speed: 2.2,
    greeting: "I take long walks around the garden. Ask me anything.",
  },
  {
    id: "npc-contact",
    name: "Lake Warden",
    role: "Mirror Lake Guide",
    model: "large",
    skin: "adventurer",
    speed: 2.1,
    greeting: "I walk around the lake. You can find every way to reach Ramdas.",
  },
  {
    id: "npc-courier",
    name: "Pip",
    role: "Sky Courier",
    model: "small",
    skin: "adventurer",
    speed: 2.6,
    greeting: "I run messages across the island. Need help?",
  },
  {
    id: "npc-watcher",
    name: "Luna",
    role: "Cloud Watcher",
    model: "feminine",
    skin: "adventurer",
    speed: 2.1,
    greeting: "I watch the clouds from every corner. Ask me a question.",
  },
  {
    id: "npc-warden",
    name: "Bram",
    role: "Bridge Warden",
    model: "medium",
    skin: "criminal",
    speed: 2.0,
    greeting: "I keep the bridges safe. Do you want to know about Ramdas?",
  },
];

export function findNpc(id: string | null): NpcDefinition | null {
  if (!id) return null;
  return npcs.find((npc) => npc.id === id) ?? null;
}
