import type {
  ContentEntry,
  SectionId,
  SectionMeta,
  SkillGroup,
  SocialLink,
} from "@/types";

/* ================================================================== */
/*  PORTFOLIO CONTENT — edit everything visitors read on the panels   */
/*  in this single file. Entries marked `isPlaceholder: true` are      */
/*  intentionally empty slots: no facts have been invented for you.   */
/* ================================================================== */

export interface Profile {
  /** Display name (derived from the portfolio domain — adjust if you prefer another). */
  name: string;
  initials: string;
  role: string;
  tagline: string;
  /** Short introduction used on the welcome screen. */
  intro: string;
  /** Paragraphs for the About Me panel. */
  about: string[];
  /** Clearly-marked note rendered in the About panel while details are missing. */
  aboutPlaceholderNote: string;
  portfolio: SocialLink;
  linkedin: SocialLink;
  contactIntro: string;
  contactPlaceholderNote: string;
}

export const profile: Profile = {
  name: "Ramdas Hembram",
  initials: "RH",
  role: "Full Stack Developer",
  tagline: "Step Into My World.",
  intro:
    "I'm Ramdas Hembram, a Full Stack Developer. I build complete web applications — polished interfaces on the front end, dependable APIs, data and infrastructure behind them.",
  about: [
    "I'm Ramdas Hembram, a Full Stack Developer. I work across the whole stack: designing responsive, accessible interfaces and building the APIs, data models and deployment pipelines that power them.",
    "PORTAL is my portfolio reimagined as a place. Instead of scrolling a page, you step onto a floating island and discover each part of my professional story at its own landmark — from the central plaza to the academy on the hill.",
  ],
  aboutPlaceholderNote:
    "Personal story, location, current role details and interests haven't been added yet. Fill them in at data/portfolio.ts → profile.about.",
  portfolio: {
    label: "Portfolio",
    handle: "ramdashembram.vercel.app",
    url: "https://ramdashembram.vercel.app",
  },
  linkedin: {
    label: "LinkedIn",
    handle: "linkedin.com/in/dev-ramdas-",
    url: "https://www.linkedin.com/in/dev-ramdas-",
  },
  contactIntro:
    "Have a role, a project or an idea worth building? Reach out through any of the channels below — I'd be glad to hear from you.",
  contactPlaceholderNote:
    "Email and location are placeholders. Add your real contact details at data/portfolio.ts → contactFields.",
};

/* --------------------------- sections ----------------------------- */

export const sectionOrder: SectionId[] = [
  "about",
  "skills",
  "projects",
  "education",
  "achievements",
  "contact",
];

export const sectionMeta: Record<SectionId, SectionMeta> = {
  about: {
    id: "about",
    index: 1,
    title: "About Me",
    kicker: "Welcome",
    navLabel: "About Me",
    description: "Who I am and how I think about building for the web.",
    accent: "#5ee7ff",
    icon: "user",
  },
  skills: {
    id: "skills",
    index: 2,
    title: "Skills",
    kicker: "Toolkit",
    navLabel: "Skills",
    description: "26 technologies I use across the stack.",
    accent: "#a78bfa",
    icon: "cpu",
  },
  projects: {
    id: "projects",
    index: 3,
    title: "Projects",
    kicker: "Selected Work",
    navLabel: "Projects",
    description: "Things I've designed, built and shipped.",
    accent: "#fbbf24",
    icon: "folder",
  },
  education: {
    id: "education",
    index: 4,
    title: "Education",
    kicker: "Foundation",
    navLabel: "Education",
    description: "Academic background and learning path.",
    accent: "#34d399",
    icon: "graduation",
  },
  achievements: {
    id: "achievements",
    index: 5,
    title: "Achievements",
    kicker: "Milestones",
    navLabel: "Achievements",
    description: "Awards, certifications and moments of pride.",
    accent: "#fb7185",
    icon: "trophy",
  },
  contact: {
    id: "contact",
    index: 6,
    title: "Contact",
    kicker: "Say Hello",
    navLabel: "Contact",
    description: "Ways to reach me and follow my work.",
    accent: "#60a5fa",
    icon: "mail",
  },
};

/* ---------------------------- skills ------------------------------ */

export const skillGroups: SkillGroup[] = [
  {
    id: "languages",
    title: "Languages",
    icon: "braces",
    items: ["TypeScript", "JavaScript"],
  },
  {
    id: "frontend",
    title: "Frontend & UI",
    icon: "layout",
    items: [
      "React",
      "Next.js",
      "Vite",
      "Tailwind CSS",
      "Bootstrap",
      "shadcn/ui",
      "Redux Toolkit",
      "Zustand",
      "Storybook",
    ],
  },
  {
    id: "backend",
    title: "Backend",
    icon: "server",
    items: [
      "Node.js",
      "Express",
      "NestJS",
      "FastAPI",
      "Spring Boot",
      "Django",
      "Flask",
      "PHP",
    ],
  },
  {
    id: "databases",
    title: "Databases",
    icon: "database",
    items: ["PostgreSQL", "MySQL", "MongoDB"],
  },
  {
    id: "tooling",
    title: "DevOps, Design & Tooling",
    icon: "tool",
    items: ["Docker", "Kubernetes", "GitHub Actions", "Figma"],
  },
];

export const totalSkills = skillGroups.reduce((sum, group) => sum + group.items.length, 0);

/* ------------------- placeholder-only collections ----------------- */
/*  Replace the placeholder entries below with real facts about you.  */
/*  No projects, qualifications or awards were provided, so they are  */
/*  left clearly empty rather than invented.                          */

export const projects: ContentEntry[] = [
  {
    title: "Project Slot 01",
    meta: "Placeholder",
    detail:
      "Add a real project here: its name, what it does, the problem it solves and the stack you used.",
    tags: ["Add", "your", "tech stack"],
    isPlaceholder: true,
    editPath: "projects[0]",
  },
  {
    title: "Project Slot 02",
    meta: "Placeholder",
    detail:
      "Add a second project: a short pitch, your role, and a link to a live demo or repository.",
    tags: ["Add", "your", "tech stack"],
    isPlaceholder: true,
    editPath: "projects[1]",
  },
  {
    title: "Project Slot 03",
    meta: "Placeholder",
    detail:
      "Add a third project — side projects, open-source contributions and client work all fit here.",
    tags: ["Add", "your", "tech stack"],
    isPlaceholder: true,
    editPath: "projects[2]",
  },
];

export const education: ContentEntry[] = [
  {
    title: "Degree / Program",
    meta: "Institution · Start year — End year",
    detail:
      "Add your qualification here: the degree or program, the institution, the years and any relevant coursework or honours.",
    isPlaceholder: true,
    editPath: "education[0]",
  },
  {
    title: "Certification / Course",
    meta: "Provider · Year",
    detail:
      "Add a certification, bootcamp or course that shaped your skills. Remove this slot if it doesn't apply.",
    isPlaceholder: true,
    editPath: "education[1]",
  },
];

export const achievements: ContentEntry[] = [
  {
    title: "Award / Achievement",
    meta: "Issuer or context · Year",
    detail:
      "Add an award, competition result, certification milestone or community contribution you're proud of.",
    isPlaceholder: true,
    editPath: "achievements[0]",
  },
  {
    title: "Recognition / Milestone",
    meta: "Issuer or context · Year",
    detail:
      "Add a second milestone — e.g. an open-source contribution, a hackathon result or a speaking engagement.",
    isPlaceholder: true,
    editPath: "achievements[1]",
  },
  {
    title: "Highlight",
    meta: "Context · Year",
    detail:
      "Add anything else worth celebrating. Every entry is optional and fully configurable.",
    isPlaceholder: true,
    editPath: "achievements[2]",
  },
];

/* --------------------------- contact ------------------------------ */

export const contactFields: Array<{
  label: string;
  value: string | null;
  href?: string;
  isPlaceholder: boolean;
  placeholderHint?: string;
}> = [
  {
    label: "Email",
    value: null,
    isPlaceholder: true,
    placeholderHint: "Add your email in data/portfolio.ts → contactFields[0].value",
  },
  {
    label: "Location",
    value: null,
    isPlaceholder: true,
    placeholderHint: "Add your location in data/portfolio.ts → contactFields[1].value",
  },
];

/* ------------------------- world copy ----------------------------- */

export const uiCopy = {
  loading: {
    title: "PORTAL",
    eyebrow: "Initializing experience",
    subtitle: "Step Into My World.",
    statuses: [
      "Initializing portal core",
      "Materializing the floating island",
      "Summoning the explorer",
      "Calibrating beacons",
    ],
  },
  welcome: {
    eyebrow: "Interactive 3D Portfolio",
    introFallback: "Explore my world — walk up to the glowing beacons to discover each section.",
    controls: [
      { keys: ["W", "A", "S", "D"], label: "Move" },
      { keys: ["Shift"], label: "Run" },
      { keys: ["Space"], label: "Jump" },
      { keys: ["Ctrl"], label: "Crouch (toggle)" },
      { keys: ["Click"], label: "Mouse look (auto-locked)" },
      { keys: ["V"], label: "View · 3rd / 1st / 2nd" },
      { keys: ["E"], label: "Interact / close panel" },
      { keys: ["F"], label: "Talk to NPC" },
      { keys: ["Esc"], label: "Free mouse / Pause" },
    ],
  },
  errors: {
    webglTitle: "This browser can't open the portal",
    webglBody:
      "PORTAL renders a real-time 3D world, which needs WebGL 2 and hardware acceleration. Try the latest version of Chrome, Edge, Firefox or Safari with hardware acceleration enabled.",
    runtimeTitle: "The portal failed to materialize",
    runtimeBody:
      "One of the 3D assets couldn't be loaded or rendered. This is usually a temporary network issue — try again, or reload the page.",
  },
  credits:
    "Sky Loft map: “The legend of zelda : sky word sword - sky loft” by H,yoshi (Sketchfab) · CC BY 4.0  •  Character: Kenney “Animated Characters Protagonists” · CC0",
} as const;
