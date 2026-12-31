"use client";

import {
  ArrowDown,
  ChevronRight,
  Eye,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MousePointer2,
  Pause,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { findNpc } from "@/data/npcs";
import { sectionMeta } from "@/data/portfolio";
import { WILD_ZONE, WORLD, interactions, zones } from "@/data/world";
import { playerRuntime } from "@/lib/runtime";
import { hexToRgb, projectToMinimap } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";
import type { SectionId, ViewMode } from "@/types";
import { SectionIcon } from "@/components/ui/SectionIcon";

function BrandRings() {
  return (
    <svg viewBox="0 0 40 40" fill="none" className="h-6 w-6 text-cyan-300" aria-hidden="true">
      <circle cx="20" cy="20" r="17" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.4" />
      <path d="M20 3a17 17 0 0 1 15.6 10.3" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 37A17 17 0 0 1 4.4 26.7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <circle cx="20" cy="20" r="4.4" fill="currentColor" />
    </svg>
  );
}

function Minimap() {
  const openQuickNav = usePortalStore((state) => state.openQuickNav);
  const nearestId = usePortalStore((state) => state.nearestInteractionId);
  const arrowRef = useRef<SVGSVGElement>(null);
  const bounds = WORLD.minimap;

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const arrow = arrowRef.current;
      if (arrow) {
        const { left, top } = projectToMinimap(playerRuntime.x, playerRuntime.z, bounds);
        const deg =
          (Math.atan2(playerRuntime.viewDirX, -playerRuntime.viewDirZ) * 180) / Math.PI;
        arrow.style.left = `${left}%`;
        arrow.style.top = `${top}%`;
        arrow.style.transform = `translate(-50%, -50%) rotate(${deg}deg)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bounds]);

  return (
    <div className="pointer-events-auto w-[188px] sm:w-[212px]">
      <button
        type="button"
        onClick={openQuickNav}
        aria-label="Open quick navigation"
        className="group block w-full rounded-2xl glass-soft p-2 text-left transition-all duration-200 hover:border-cyan-300/35 hover:shadow-[0_0_38px_-14px_rgba(94,231,255,0.65)]"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1.5 pt-0.5">
          <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.24em] text-slate-400">
            <MapIcon className="h-3 w-3 shrink-0 text-cyan-300" />
            Island map
          </span>
          <span className="hidden whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500 transition-colors group-hover:text-cyan-200 sm:inline">
            Quick nav
          </span>
        </div>

        <div
          className="relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#0a1224]"
          style={{ aspectRatio: `${bounds.aspect}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bounds.src}
            alt="Top-down map of the floating island"
            className="absolute inset-0 h-full w-full object-cover opacity-90 saturate-[1.15] transition-transform duration-500 group-hover:scale-[1.03]"
            draggable={false}
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_38%,rgba(3,6,14,0.72)_100%)]" />
          <div className="pointer-events-none absolute inset-0 bg-cyan-950/10 mix-blend-multiply" />

          {/* beacon dots */}
          {interactions.map((point) => {
            const meta = sectionMeta[point.section];
            const pos = projectToMinimap(point.position[0], point.position[2], bounds);
            const active = nearestId === point.id;
            return (
              <span
                key={point.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-200"
                style={{
                  left: `${pos.left}%`,
                  top: `${pos.top}%`,
                  width: active ? 10 : 7,
                  height: active ? 10 : 7,
                  background: meta.accent,
                  boxShadow: `0 0 ${active ? 14 : 7}px ${meta.accent}, 0 0 0 2px rgba(3,6,14,0.65)`,
                }}
              >
                {active && (
                  <span
                    className="animate-pulse-soft absolute -inset-2 rounded-full border"
                    style={{ borderColor: meta.accent }}
                  />
                )}
              </span>
            );
          })}

          {/* player marker */}
          <svg
            ref={arrowRef}
            viewBox="0 0 24 24"
            className="pointer-events-none absolute h-[18px] w-[18px] drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]"
            style={{ left: "50%", top: "50%" }}
            aria-hidden="true"
          >
            <path d="M12 2.5 19 20l-7-4.2L5 20 12 2.5Z" fill="#ffffff" stroke="#03111f" strokeWidth="1.6" />
          </svg>

          {/* compass */}
          <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/15 bg-[#050b18]/75 font-mono text-[8px] font-semibold text-cyan-100">
            N
          </span>
        </div>
      </button>
    </div>
  );
}

function InteractionPrompt() {
  const nearestId = usePortalStore((state) => state.nearestInteractionId);
  const npcNear = usePortalStore((state) => state.nearestNpcId !== null);
  const openPanel = usePortalStore((state) => state.openPanel);
  const point = nearestId ? interactions.find((entry) => entry.id === nearestId) : null;
  // The NPC prompt takes priority when an islander is in talking range.
  if (!point || npcNear) return null;

  const meta = sectionMeta[point.section];
  const accent = meta.accent;
  const rgb = hexToRgb(accent);

  return (
    <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 px-4 sm:bottom-8">
      <button
        key={point.id}
        type="button"
        onClick={() => openPanel(point.section)}
        className="animate-prompt-in group pointer-events-auto flex items-center gap-3 rounded-2xl border bg-[#050b18]/85 py-2.5 pl-3 pr-4 text-left shadow-[0_22px_55px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 sm:gap-3.5 sm:py-3 sm:pl-3.5 sm:pr-5"
        style={{
          borderColor: `rgba(${rgb}, 0.55)`,
          boxShadow: `0 0 46px -14px rgba(${rgb}, 0.65), 0 22px 55px -18px rgba(0,0,0,0.9)`,
        }}
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono text-base font-bold text-slate-950 shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)] sm:h-11 sm:w-11"
          style={{ background: accent, borderColor: accent }}
        >
          E
        </span>
        <span
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:flex"
          style={{ background: `rgba(${rgb}, 0.14)`, color: accent }}
        >
          <SectionIcon icon={meta.icon} className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span
            className="block truncate font-mono text-[10px] uppercase tracking-[0.22em]"
            style={{ color: accent }}
          >
            {point.landmark} · Press E or click
          </span>
          <span className="mt-0.5 flex items-center gap-1 font-display text-[15px] font-semibold text-white sm:text-base">
            Open {meta.title}
            <ChevronRight className="h-4 w-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </span>
      </button>
    </div>
  );
}

function NpcPrompt() {
  const nearestNpcId = usePortalStore((state) => state.nearestNpcId);
  const nearestInteractionId = usePortalStore((state) => state.nearestInteractionId);
  const activeNpcId = usePortalStore((state) => state.activeNpcId);
  const openNpcDialog = usePortalStore((state) => state.openNpcDialog);
  const overlayOpen = usePortalStore(
    (state) => state.activePanel !== null || state.isPaused || state.isQuickNavOpen,
  );
  const npc = findNpc(nearestNpcId);
  if (!npc || activeNpcId !== null || overlayOpen) return null;
  const hasBeacon = nearestInteractionId !== null;

  return (
    <div
      className={
        hasBeacon
          ? "pointer-events-none absolute bottom-24 left-1/2 z-10 -translate-x-1/2 px-4 sm:bottom-28"
          : "pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 px-4 sm:bottom-8"
      }
    >
      <button
        key={npc.id}
        type="button"
        onClick={() => openNpcDialog(npc.id)}
        className="animate-prompt-in group pointer-events-auto flex items-center gap-3 rounded-2xl border border-cyan-300/45 bg-[#050b18]/85 py-2.5 pl-3 pr-4 text-left shadow-[0_0_46px_-14px_rgba(94,231,255,0.55),0_22px_55px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 sm:py-3 sm:pl-3.5 sm:pr-5"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300 bg-cyan-300 font-mono text-base font-bold text-slate-950 shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)] sm:h-11 sm:w-11">
          E
        </span>
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-300 sm:flex">
          <MessageCircle className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-300">
            {npc.name} · {npc.role} · Press E or click
          </span>
          <span className="mt-0.5 flex items-center gap-1 font-display text-[15px] font-semibold text-white sm:text-base">
            Talk with NPC
            <ChevronRight className="h-4 w-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </span>
      </button>
    </div>
  );
}

const VIEW_OPTIONS: { mode: ViewMode; short: string; label: string; hint: string }[] = [
  { mode: "third", short: "3rd", label: "Third-person view", hint: "Behind the explorer" },
  { mode: "first", short: "1st", label: "First-person view", hint: "Through their eyes" },
  { mode: "second", short: "2nd", label: "Second-person view", hint: "In front, facing them" },
];

function ViewSwitcher() {
  const viewMode = usePortalStore((state) => state.viewMode);
  const setViewMode = usePortalStore((state) => state.setViewMode);
  return (
    <div
      role="group"
      aria-label="Camera view"
      className="glass-soft flex items-center gap-0.5 rounded-2xl p-1"
    >
      <Eye className="ml-1.5 mr-1 h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
      {VIEW_OPTIONS.map((option) => {
        const active = viewMode === option.mode;
        return (
          <button
            key={option.mode}
            type="button"
            onClick={() => setViewMode(option.mode)}
            aria-pressed={active}
            aria-label={option.label}
            title={`${option.label} — ${option.hint} (V)`}
            className={
              active
                ? "rounded-xl bg-cyan-300 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-950 shadow-[0_6px_18px_-8px_rgba(94,231,255,0.9)]"
                : "rounded-xl px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-300 transition-colors duration-200 hover:bg-white/[0.07] hover:text-white"
            }
          >
            {option.short}
          </button>
        );
      })}
    </div>
  );
}

function ControlHints() {
  const isCrouching = usePortalStore((state) => state.isCrouching);
  const isLocked = usePortalStore((state) => state.isPointerLocked);
  const viewMode = usePortalStore((state) => state.viewMode);
  const hints = [
    { keys: ["W", "A", "S", "D"], label: "Move" },
    { keys: ["Shift"], label: "Run" },
    { keys: ["Space"], label: "Jump" },
    { keys: ["Ctrl"], label: isCrouching ? "Stand up" : "Crouch" },
    {
      keys: [isLocked ? "Mouse" : "Click"],
      label: isLocked ? "Look" : "Look · lock mouse",
    },
    {
      keys: ["V"],
      label:
        viewMode === "third" ? "View · 3rd" : viewMode === "first" ? "View · 1st" : "View · 2nd",
    },
    { keys: ["E"], label: "Interact" },
    { keys: ["F"], label: "Talk to NPC" },
    { keys: ["Esc"], label: isLocked ? "Free mouse" : "Pause" },
  ];
  return (
    <div className="pointer-events-none absolute bottom-5 left-5 hidden rounded-2xl glass-soft px-3.5 py-2.5 xl:block">
      <div className="grid grid-cols-2 gap-x-5 gap-y-1.5">
        {hints.map((hint) => (
          <div key={hint.label} className="flex items-center gap-1.5 whitespace-nowrap">
            {hint.keys.map((key) => (
              <span key={key} className="kbd !h-5 !min-w-5 !rounded-md !px-1 !text-[9px]">
                {key}
              </span>
            ))}
            <span className="ml-0.5 text-[11px] text-slate-400">{hint.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Hud() {
  const zoneId = usePortalStore((state) => state.zoneId);
  const openQuickNav = usePortalStore((state) => state.openQuickNav);
  const pause = usePortalStore((state) => state.pause);
  const showHints = usePortalStore((state) => state.settings.showControlHints);
  const showMinimap = usePortalStore((state) => state.settings.showMinimap);
  const prompted = usePortalStore(
    (state) => state.nearestInteractionId !== null || state.nearestNpcId !== null,
  );
  const isCrouching = usePortalStore((state) => state.isCrouching);
  const isPointerLocked = usePortalStore((state) => state.isPointerLocked);
  const pointerLockPending = usePortalStore((state) => state.pointerLockPending);
  const overlayOpen = usePortalStore(
    (state) =>
      state.activePanel !== null ||
      state.activeNpcId !== null ||
      state.isPaused ||
      state.isQuickNavOpen,
  );

  const zone = zoneId === WILD_ZONE.id ? WILD_ZONE : zones.find((z) => z.id === zoneId) ?? WILD_ZONE;
  const section: SectionId | undefined = zone.section;
  const meta = section ? sectionMeta[section] : null;
  const accent = meta?.accent ?? "#5ee7ff";
  const rgb = hexToRgb(accent);

  return (
    <div
      data-prompted={prompted ? "true" : "false"}
      className="group/hud pointer-events-none fixed inset-0 z-20 select-none"
    >
      {/* top-left: brand + current location */}
      <div className="animate-fade-in absolute left-4 top-4 flex flex-col items-start gap-2 sm:left-6 sm:top-6 sm:flex-row sm:items-center sm:gap-2.5">
        <div className="glass-soft flex items-center gap-3 rounded-2xl py-2.5 pl-3.5 pr-4">
          <BrandRings />
          <div className="leading-none">
            <div className="font-display text-[13px] font-bold tracking-[0.26em] text-white">PORTAL</div>
            <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.22em] text-slate-500">
              Step into my world
            </div>
          </div>
        </div>

        <div
          className="glass-soft flex items-center gap-2.5 rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5"
          style={{ borderColor: `rgba(${rgb}, 0.22)` }}
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-xl sm:h-8 sm:w-8"
            style={{ background: `rgba(${rgb}, 0.14)`, color: accent }}
          >
            {meta ? (
              <SectionIcon icon={meta.icon} className="h-4 w-4" />
            ) : (
              <MapPin className="h-4 w-4" />
            )}
          </span>
          <div className="leading-tight">
            <div className="font-mono text-[8px] uppercase tracking-[0.22em] text-slate-500 sm:text-[9px]">
              {meta ? `Section ${String(meta.index).padStart(2, "0")} · ${meta.navLabel}` : "Now exploring"}
            </div>
            <div className="mt-0.5 font-display text-[12px] font-semibold text-white sm:text-[13px]">
              {zone.name}
            </div>
          </div>
        </div>

        {isCrouching && (
          <div
            role="status"
            className="glass-soft animate-fade-in flex items-center gap-1.5 rounded-2xl border-cyan-300/35 px-3 py-2 text-[11px] font-medium text-cyan-100 sm:gap-2 sm:px-3.5"
          >
            <ArrowDown className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>Crouched</span>
            <span className="kbd !h-5 !min-w-5 !text-[9px]">Ctrl</span>
            <span className="text-slate-400">to stand up</span>
          </div>
        )}

        {isPointerLocked && (
          <div
            role="status"
            className="glass-soft animate-fade-in hidden items-center gap-1.5 rounded-2xl border-cyan-300/35 px-3.5 py-2 text-[11px] font-medium text-slate-300 xl:flex"
          >
            <MousePointer2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span className="text-slate-100">Mouse captured</span>
            <span className="text-slate-500">·</span>
            <span>move to look</span>
            <span className="kbd !h-5 !min-w-5 !text-[9px]">Esc</span>
            <span>frees the cursor</span>
          </div>
        )}

        {!isPointerLocked && pointerLockPending && !overlayOpen && (
          <div
            role="status"
            className="glass-soft animate-fade-in flex items-center gap-1.5 rounded-2xl border-amber-300/40 px-3.5 py-2 text-[11px] font-medium text-slate-300"
          >
            <MousePointer2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="text-slate-100">Click the world</span>
            <span className="text-slate-500">·</span>
            <span>recapture the mouse to look around</span>
          </div>
        )}
      </div>

      {/* top-right: quick nav + pause, with the view switcher underneath */}
      <div className="animate-fade-in pointer-events-auto absolute right-4 top-4 flex flex-col items-end gap-2 sm:right-6 sm:top-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openQuickNav}
            className="glass-soft group inline-flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-all duration-200 hover:border-cyan-300/40 hover:text-white"
            aria-label="Open quick navigation"
          >
            <MapIcon className="h-4 w-4 text-cyan-300" />
            <span className="hidden sm:inline">Quick Nav</span>
            <span className="kbd hidden md:inline-flex">Q</span>
          </button>
          <button
            type="button"
            onClick={pause}
            className="glass-soft flex h-[42px] w-[42px] items-center justify-center rounded-2xl text-slate-200 transition-all duration-200 hover:border-cyan-300/40 hover:text-white"
            aria-label="Pause game (Esc)"
            title="Pause (Esc)"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
        <ViewSwitcher />
      </div>

      {/* bottom-left: control hints */}
      {showHints && <ControlHints />}

      {/* bottom-center: proximity prompts */}
      <InteractionPrompt />
      <NpcPrompt />

      {/* bottom-right: minimap — on smaller screens it lifts above the interaction prompt */}
      {showMinimap && (
        <div className="animate-fade-in absolute bottom-4 right-4 sm:bottom-6 sm:right-6 group-data-[prompted=true]/hud:max-lg:bottom-[7.5rem]">
          <Minimap />
        </div>
      )}
    </div>
  );
}
