"use client";

import { ArrowUpRight, Globe, Info, Map as MapIcon, X } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  achievements,
  contactFields,
  education,
  profile,
  projects,
  sectionMeta,
  skillGroups,
  totalSkills,
} from "@/data/portfolio";
import { interactionBySection } from "@/data/world";
import { hexToRgb, pad2 } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";
import type { ContentEntry, SectionId, SocialLink } from "@/types";
import { SectionIcon, SkillIcon } from "@/components/ui/SectionIcon";

/* ----------------------------- atoms ------------------------------ */

function PlaceholderBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-amber-200">
      Placeholder
    </span>
  );
}

function PlaceholderNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.055] px-4 py-3.5 text-[13px] leading-relaxed text-amber-50/80">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

function LinkCard({ link, accent, variant = "light" }: { link: SocialLink; accent: string; variant?: "light" | "accent" }) {
  const isLinkedIn = link.label.toLowerCase().includes("linkedin");
  const rgb = hexToRgb(accent);
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.055]"
      style={variant === "accent" ? { borderColor: `rgba(${rgb}, 0.3)` } : undefined}
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm font-bold"
        style={{
          background: `rgba(${rgb}, 0.12)`,
          borderColor: `rgba(${rgb}, 0.28)`,
          color: accent,
        }}
      >
        {isLinkedIn ? <span className="font-display text-[13px] font-extrabold tracking-tight">in</span> : <Globe className="h-[18px] w-[18px]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500">
          {link.label}
        </span>
        <span className="mt-0.5 block break-words font-mono text-[11px] leading-snug text-slate-200 transition-colors group-hover:text-white sm:text-[13px]">
          {link.handle}
        </span>
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
    </a>
  );
}

function EntryCard({ entry, index }: { entry: ContentEntry; index: number }) {
  return (
    <article className="relative rounded-2xl border border-white/[0.08] bg-white/[0.028] p-5 transition-colors duration-200 hover:border-white/[0.14] hover:bg-white/[0.04]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">
            {pad2(index + 1)}
          </div>
          <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-white">
            {entry.title}
          </h3>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
            {entry.meta}
          </p>
        </div>
        {entry.isPlaceholder && <PlaceholderBadge />}
      </div>

      <p className="mt-3.5 text-sm leading-relaxed text-slate-400">{entry.detail}</p>

      {entry.points && entry.points.length > 0 && (
        <ul className="mt-3.5 space-y-1.5">
          {entry.points.map((point) => (
            <li key={point} className="flex gap-2 text-sm leading-relaxed text-slate-300">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
              {point}
            </li>
          ))}
        </ul>
      )}

      {entry.tags && entry.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {entry.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {entry.link && (
        <a
          href={entry.link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300 transition-colors hover:text-cyan-100"
        >
          {entry.link.label}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      )}

      {entry.isPlaceholder && entry.editPath && (
        <p className="mt-4 border-t border-white/[0.06] pt-3 font-mono text-[10px] leading-relaxed text-slate-500">
          Edit in <span className="text-slate-300">data/portfolio.ts</span> →{" "}
          <span className="text-cyan-300/80">{entry.editPath}</span>
        </p>
      )}
    </article>
  );
}

/* --------------------------- section bodies ----------------------- */

function AboutBody({ accent }: { accent: string }) {
  const rgb = hexToRgb(accent);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em]"
          style={{ background: `rgba(${rgb}, 0.12)`, color: accent, border: `1px solid rgba(${rgb}, 0.35)` }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
          {profile.role}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
          {profile.name}
        </span>
      </div>

      <div className="space-y-4 text-[15px] leading-[1.75] text-slate-300">
        {profile.about.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <PlaceholderNote>{profile.aboutPlaceholderNote}</PlaceholderNote>

      <div>
        <h3 className="font-mono text-[10px] uppercase tracking-[0.26em] text-slate-500">
          Find me online
        </h3>
        <div className="mt-3 grid gap-3">
          <LinkCard link={profile.portfolio} accent={accent} />
          <LinkCard link={profile.linkedin} accent={accent} />
        </div>
      </div>
    </div>
  );
}

function SkillsBody({ accent }: { accent: string }) {
  const rgb = hexToRgb(accent);
  return (
    <div className="space-y-5">
      <div
        className="flex items-center justify-between gap-4 rounded-2xl border px-5 py-4"
        style={{ borderColor: `rgba(${rgb}, 0.25)`, background: `rgba(${rgb}, 0.06)` }}
      >
        <div>
          <div className="font-display text-4xl font-bold leading-none text-white">{totalSkills}</div>
          <div className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.24em] text-slate-500">
            Technologies
          </div>
        </div>
        <div className="text-right text-[13px] leading-relaxed text-slate-400">
          Across {skillGroups.length} groups
          <br />
          <span className="text-slate-500">From interface to infrastructure.</span>
        </div>
      </div>

      <div className="space-y-4">
        {skillGroups.map((group) => (
          <section
            key={group.id}
            className="rounded-2xl border border-white/[0.08] bg-white/[0.028] p-5"
          >
            <div className="flex items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ background: `rgba(${rgb}, 0.12)`, color: accent }}
              >
                <SkillIcon icon={group.icon} className="h-[18px] w-[18px]" />
              </span>
              <h3 className="font-display text-base font-semibold text-white">{group.title}</h3>
              <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
                {pad2(group.items.length)} items
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {group.items.map((item) => (
                <span
                  key={item}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[13px] font-medium text-slate-200 transition-all duration-150 hover:-translate-y-0.5 hover:border-violet-300/40 hover:bg-violet-300/10 hover:text-white"
                >
                  {item}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function ContactBody({ accent }: { accent: string }) {
  return (
    <div className="space-y-6">
      <p className="text-[15px] leading-[1.75] text-slate-300">{profile.contactIntro}</p>

      <div className="grid gap-3">
        <LinkCard link={profile.linkedin} accent={accent} variant="accent" />
        <LinkCard link={profile.portfolio} accent={accent} variant="accent" />
      </div>

      <div>
        <h3 className="font-mono text-[10px] uppercase tracking-[0.26em] text-slate-500">
          More ways to reach me
        </h3>
        <div className="mt-3 space-y-3">
          {contactFields.map((field) => (
            <div
              key={field.label}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.028] px-5 py-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-500">
                  {field.label}
                </div>
                {field.isPlaceholder && <PlaceholderBadge />}
              </div>
              {field.value ? (
                field.href ? (
                  <a
                    href={field.href}
                    className="mt-1.5 inline-flex items-center gap-1.5 text-[15px] font-medium text-white hover:text-cyan-200"
                  >
                    {field.value}
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                ) : (
                  <div className="mt-1.5 text-[15px] font-medium text-white">{field.value}</div>
                )
              ) : (
                <div className="mt-1.5 text-sm text-slate-400">Not added yet</div>
              )}
              {field.isPlaceholder && field.placeholderHint && (
                <p className="mt-2 font-mono text-[10px] leading-relaxed text-slate-500">
                  {field.placeholderHint}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <PlaceholderNote>{profile.contactPlaceholderNote}</PlaceholderNote>
    </div>
  );
}

function ProjectsBody() {
  return (
    <div className="space-y-5">
      <PlaceholderNote>
        No project details were provided, so nothing has been invented here. These slots are
        ready for your real work — swap them in at{" "}
        <span className="font-mono text-amber-100">data/portfolio.ts → projects</span>.
      </PlaceholderNote>
      <div className="space-y-4">
        {projects.map((entry, index) => (
          <EntryCard key={`${entry.title}-${index}`} entry={entry} index={index} />
        ))}
      </div>
    </div>
  );
}

function EducationBody() {
  return (
    <div className="space-y-5">
      <PlaceholderNote>
        No education details were provided, so this section is intentionally left as
        clearly-labelled placeholders. Add real qualifications at{" "}
        <span className="font-mono text-amber-100">data/portfolio.ts → education</span>.
      </PlaceholderNote>
      <div className="space-y-4">
        {education.map((entry, index) => (
          <EntryCard key={`${entry.title}-${index}`} entry={entry} index={index} />
        ))}
      </div>
    </div>
  );
}

function AchievementsBody() {
  return (
    <div className="space-y-5">
      <PlaceholderNote>
        No achievements or awards were provided, so nothing has been made up. Add your
        milestones at{" "}
        <span className="font-mono text-amber-100">data/portfolio.ts → achievements</span>.
      </PlaceholderNote>
      <div className="space-y-4">
        {achievements.map((entry, index) => (
          <EntryCard key={`${entry.title}-${index}`} entry={entry} index={index} />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ panel ----------------------------- */

function SectionBody({ section, accent }: { section: SectionId; accent: string }) {
  switch (section) {
    case "about":
      return <AboutBody accent={accent} />;
    case "skills":
      return <SkillsBody accent={accent} />;
    case "projects":
      return <ProjectsBody />;
    case "education":
      return <EducationBody />;
    case "achievements":
      return <AchievementsBody />;
    case "contact":
      return <ContactBody accent={accent} />;
  }
}

export function InfoPanel() {
  const section = usePortalStore((state) => state.activePanel);
  const closePanel = usePortalStore((state) => state.closePanel);
  const openQuickNav = usePortalStore((state) => state.openQuickNav);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!section) return;
    const timer = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(timer);
  }, [section]);

  if (!section) return null;

  const meta = sectionMeta[section];
  const accent = meta.accent;
  const rgb = hexToRgb(accent);
  const point = interactionBySection[section];

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex justify-end">
      {/* backdrop */}
      <button
        type="button"
        aria-label="Close panel"
        tabIndex={-1}
        onClick={closePanel}
        className="animate-fade-in absolute inset-0 cursor-default bg-[#02040c]/72 backdrop-blur-[5px]"
      />

      <aside
        key={section}
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-panel-title"
        className="animate-panel-in relative flex h-full w-full max-w-[640px] flex-col border-l bg-[linear-gradient(160deg,rgba(13,20,38,0.975)_0%,rgba(5,9,20,0.99)_100%)] shadow-[-40px_0_100px_-30px_rgba(0,0,0,0.9)]"
        style={{ borderColor: `rgba(${rgb}, 0.3)` }}
      >
        {/* accent edge glow */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-px"
          style={{ background: `linear-gradient(180deg, transparent, ${accent}, transparent)` }}
        />
        <div
          className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full opacity-30 blur-[90px]"
          style={{ background: accent }}
        />

        {/* header */}
        <header className="relative shrink-0 border-b border-white/[0.07] px-6 pb-5 pt-6 sm:px-9 sm:pb-6 sm:pt-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div
                className="flex items-center gap-3 font-mono text-[10px] font-semibold uppercase tracking-[0.28em]"
                style={{ color: accent }}
              >
                <span>{pad2(meta.index)}</span>
                <span className="h-px w-8" style={{ background: accent }} />
                <span>{meta.kicker}</span>
                {point && (
                  <>
                    <span className="text-slate-600">/</span>
                    <span className="truncate text-slate-400">{point.landmark}</span>
                  </>
                )}
              </div>
              <h2
                id="info-panel-title"
                className="mt-3 flex items-center gap-3 font-display text-3xl font-bold tracking-tight text-white sm:text-[2.1rem]"
              >
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: `rgba(${rgb}, 0.13)`, color: accent, border: `1px solid rgba(${rgb}, 0.25)` }}
                >
                  <SectionIcon icon={meta.icon} className="h-5 w-5" />
                </span>
                {meta.title}
              </h2>
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-400">
                {meta.description}
              </p>
            </div>

            <button
              ref={closeRef}
              type="button"
              onClick={closePanel}
              aria-label="Close panel (Esc)"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-all duration-200 hover:border-white/25 hover:bg-white/[0.09] hover:text-white"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* scrollable body */}
        <div className="portal-scroll relative min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-9 sm:py-7">
          <SectionBody section={section} accent={accent} />
        </div>

        {/* footer */}
        <footer className="relative flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.07] bg-[#050a16]/70 px-6 py-4 sm:px-9">
          <span className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500 sm:flex">
            <span className="kbd">Esc</span> Close
          </span>
          <div className="flex flex-1 items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={openQuickNav}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-200 transition-all duration-200 hover:border-cyan-300/35 hover:text-white"
            >
              <MapIcon className="h-4 w-4 text-cyan-300" />
              Quick Nav
            </button>
            <button
              type="button"
              onClick={closePanel}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-950 transition-all duration-200 hover:brightness-110"
              style={{ background: accent, boxShadow: `0 14px 34px -14px rgba(${rgb}, 0.8)` }}
            >
              Continue exploring
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
