import {
  Braces,
  Cpu,
  Database,
  FolderKanban,
  GraduationCap,
  LayoutTemplate,
  Mail,
  Server,
  Trophy,
  User,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { IconKey, SkillGroupIcon } from "@/types";

const SECTION_ICONS: Record<IconKey, LucideIcon> = {
  user: User,
  cpu: Cpu,
  folder: FolderKanban,
  graduation: GraduationCap,
  trophy: Trophy,
  mail: Mail,
};

const SKILL_ICONS: Record<SkillGroupIcon, LucideIcon> = {
  braces: Braces,
  layout: LayoutTemplate,
  server: Server,
  database: Database,
  tool: Wrench,
};

export function SectionIcon({
  icon,
  className,
  style,
}: {
  icon: IconKey;
  className?: string;
  style?: CSSProperties;
}) {
  const Icon = SECTION_ICONS[icon];
  return <Icon className={className} style={style} aria-hidden="true" />;
}

export function SkillIcon({
  icon,
  className,
  style,
}: {
  icon: SkillGroupIcon;
  className?: string;
  style?: CSSProperties;
}) {
  const Icon = SKILL_ICONS[icon];
  return <Icon className={className} style={style} aria-hidden="true" />;
}
