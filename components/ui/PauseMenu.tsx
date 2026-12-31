"use client";

import {
  Home,
  LogOut,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { uiCopy } from "@/data/portfolio";
import { CHARACTERS, getCharacter } from "@/data/assets";
import { characterSkins } from "@/data/world";
import { cn } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left transition-colors duration-200 hover:border-white/[0.16] hover:bg-white/[0.05]"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-100">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{hint}</span>
      </span>
      <span
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200",
          checked ? "bg-cyan-300" : "bg-slate-700",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200",
            checked ? "translate-x-[18px]" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}

export function PauseMenu() {
  const isPaused = usePortalStore((state) => state.isPaused);
  const resume = usePortalStore((state) => state.resume);
  const restartExploration = usePortalStore((state) => state.restartExploration);
  const returnToTitle = usePortalStore((state) => state.returnToTitle);
  const openQuickNav = usePortalStore((state) => state.openQuickNav);
  const settings = usePortalStore((state) => state.settings);
  const updateSettings = usePortalStore((state) => state.updateSettings);
  const characterId = usePortalStore((state) => state.characterId);
  const characterSkin = usePortalStore((state) => state.characterSkin);
  const setCharacterId = usePortalStore((state) => state.setCharacterId);
  const setCharacterSkin = usePortalStore((state) => state.setCharacterSkin);
  const currentCharacter = getCharacter(characterId);
  const resumeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isPaused) return;
    const timer = window.setTimeout(() => resumeRef.current?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(timer);
  }, [isPaused]);

  if (!isPaused) return null;

  const actions = [
    {
      label: "Resume exploring",
      hint: "Back to the island",
      icon: Play,
      onClick: resume,
      primary: true,
      ref: resumeRef,
    },
    {
      label: "Restart exploration",
      hint: "Reset to the Central Plaza",
      icon: RotateCcw,
      onClick: restartExploration,
    },
    {
      label: "Quick navigation",
      hint: "Fast-travel to a section",
      icon: MapIcon,
      onClick: openQuickNav,
    },
    {
      label: "Return to main screen",
      hint: "Back to the title screen",
      icon: LogOut,
      onClick: returnToTitle,
    },
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label="Resume exploring"
        tabIndex={-1}
        onClick={resume}
        className="animate-fade-in absolute inset-0 cursor-default bg-[#02040c]/75 backdrop-blur-[6px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="animate-modal-in glass portal-scroll relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl"
      >
        {/* header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-white/[0.07] px-6 py-6 sm:px-8">
          <div className="pointer-events-none absolute -left-10 -top-16 h-48 w-48 rounded-full bg-cyan-400/15 blur-[80px]" />
          <div className="relative">
            <div className="flex items-center gap-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.3em] text-cyan-300/85">
              <Pause className="h-3.5 w-3.5" />
              Portal core
            </div>
            <h2
              id="pause-title"
              className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Paused
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              The island is frozen while you catch your breath.
            </p>
          </div>
          <button
            type="button"
            onClick={resume}
            aria-label="Resume (Esc)"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-6 sm:px-8">
          {/* actions */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  ref={action.ref}
                  type="button"
                  onClick={action.onClick}
                  className={cn(
                    "group flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all duration-200",
                    action.primary
                      ? "border-cyan-200/60 bg-gradient-to-r from-cyan-300 to-sky-300 text-slate-950 shadow-[0_16px_40px_-16px_rgba(94,231,255,0.8)] hover:brightness-105"
                      : "border-white/[0.09] bg-white/[0.03] text-slate-100 hover:-translate-y-0.5 hover:border-cyan-300/30 hover:bg-white/[0.06]",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                      action.primary
                        ? "bg-slate-950/90 text-cyan-200"
                        : "border border-white/10 bg-white/[0.04] text-cyan-300",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[15px] font-semibold leading-tight">
                      {action.label}
                    </span>
                    <span
                      className={cn(
                        "mt-1 block text-xs",
                        action.primary ? "text-slate-800/80" : "text-slate-500",
                      )}
                    >
                      {action.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* controls */}
          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <h3 className="font-display text-sm font-semibold text-white">Controls</h3>
              <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500">
                Keyboard &amp; mouse
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
              {uiCopy.welcome.controls.map((control) => (
                <div key={control.label} className="flex flex-col gap-1.5">
                  <dt className="flex flex-wrap items-center gap-1">
                    {control.keys.map((key) => (
                      <span key={key} className="kbd">
                        {key}
                      </span>
                    ))}
                  </dt>
                  <dd className="text-[13px] text-slate-300">{control.label}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-slate-500">
              Click the world to capture the mouse and look around —{" "}
              <span className="kbd !h-5 !min-w-5 !text-[9px]">Esc</span> releases the cursor, or
              drag while it is free ·{" "}
              <span className="kbd !h-5 !min-w-5 !text-[9px]">V</span> switches between 3rd / 1st
              / 2nd person views · mouse wheel zooms the orbit views ·{" "}
              <span className="kbd !h-5 !min-w-5 !text-[9px]">Q</span> opens quick navigation ·
              click a glowing beacon or press <span className="kbd !h-5 !min-w-5 !text-[9px]">E</span>{" "}
              when you are near it; closing a panel with a click hands the mouse capture back.
            </p>
          </section>

          {/* settings */}
          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200">
                <Settings2 className="h-4 w-4" />
              </span>
              <h3 className="font-display text-sm font-semibold text-white">Settings</h3>
              <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500">
                Display &amp; camera
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="look-sensitivity" className="text-sm font-medium text-slate-100">
                    Look sensitivity
                  </label>
                  <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] tabular-nums text-cyan-200">
                    {settings.lookSensitivity.toFixed(2)}×
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  How fast the camera turns with the mouse (captured or dragging).
                </p>
                <input
                  id="look-sensitivity"
                  type="range"
                  min={0.4}
                  max={2}
                  step={0.05}
                  value={settings.lookSensitivity}
                  onChange={(event) =>
                    updateSettings({ lookSensitivity: Number(event.target.value) })
                  }
                  className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700"
                  style={{ accentColor: "#67e8f9" }}
                />
                <div className="mt-1.5 flex justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-slate-600">
                  <span>0.40× Gentle</span>
                  <span>2.00× Fast</span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle
                  checked={settings.showControlHints}
                  onChange={(next) => updateSettings({ showControlHints: next })}
                  label="Control hints"
                  hint="Show key reminders in the HUD."
                />
                <Toggle
                  checked={settings.showMinimap}
                  onChange={(next) => updateSettings({ showMinimap: next })}
                  label="Minimap"
                  hint="Show the island map in the HUD."
                />
              </div>

              {/* character picker */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-500">
                  Explorer character
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Choose your own look. It changes as soon as you close this menu.
                </p>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                    <span>Character</span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300/80">
                      {currentCharacter.name} · {Math.round(currentCharacter.height * 100)} cm
                    </span>
                  </div>
                  <div className="mt-1.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {CHARACTERS.map((option) => {
                      const active = characterId === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setCharacterId(option.id)}
                          aria-pressed={active}
                          className={cn(
                            "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-150",
                            active
                              ? "border-cyan-300 bg-cyan-300 text-slate-950"
                              : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/35 hover:text-white",
                          )}
                        >
                          {option.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {currentCharacter.usesSkins && (
                  <div className="mt-3">
                    <div className="text-xs font-medium text-slate-300">Outfit</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {characterSkins.map((option) => {
                        const active = characterSkin === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setCharacterSkin(option.id)}
                            aria-pressed={active}
                            className={cn(
                              "rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-150",
                              active
                                ? "border-cyan-300 bg-cyan-300 text-slate-950"
                                : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/35 hover:text-white",
                            )}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="flex items-start gap-2 border-t border-white/[0.06] pt-4">
            <Home className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
            <p className="text-[10px] leading-relaxed text-slate-500">{uiCopy.credits}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
