"use client";

import { ChevronRight, Compass, MapPin, RotateCcw, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { sectionMeta, sectionOrder } from "@/data/portfolio";
import { interactionBySection } from "@/data/world";
import { hexToRgb, pad2 } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";
import { SectionIcon } from "@/components/ui/SectionIcon";

export function QuickNav() {
  const isOpen = usePortalStore((state) => state.isQuickNavOpen);
  const closeQuickNav = usePortalStore((state) => state.closeQuickNav);
  const travelTo = usePortalStore((state) => state.travelTo);
  const returnToStart = usePortalStore((state) => state.returnToStart);
  const nearestId = usePortalStore((state) => state.nearestInteractionId);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label="Close quick navigation"
        tabIndex={-1}
        onClick={closeQuickNav}
        className="animate-fade-in absolute inset-0 cursor-default bg-[#02040c]/72 backdrop-blur-[5px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quicknav-title"
        className="animate-modal-in glass portal-scroll relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl"
      >
        <div className="relative flex items-start justify-between gap-4 border-b border-white/[0.07] px-6 py-6 sm:px-8">
          <div className="pointer-events-none absolute -left-10 -top-16 h-48 w-48 rounded-full bg-violet-500/20 blur-[80px]" />
          <div className="relative">
            <div className="flex items-center gap-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.3em] text-cyan-300/85">
              <Compass className="h-3.5 w-3.5" />
              Fast travel
            </div>
            <h2
              id="quicknav-title"
              className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Quick Navigation
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-400">
              Pick a landmark to teleport there and open its section. You can walk anywhere on the
              island at any time — this is just the shortcut.
            </p>
          </div>
          <button
            type="button"
            onClick={closeQuickNav}
            aria-label="Close quick navigation (Esc)"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="px-6 py-6 sm:px-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {sectionOrder.map((section, index) => {
              const meta = sectionMeta[section];
              const point = interactionBySection[section];
              const accent = meta.accent;
              const rgb = hexToRgb(accent);
              const here = nearestId === point.id;
              return (
                <button
                  key={section}
                  ref={index === 0 ? firstRef : undefined}
                  type="button"
                  onClick={() => travelTo(section, true)}
                  className="group relative flex flex-col rounded-2xl border bg-white/[0.028] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.055] sm:p-5"
                  style={{
                    borderColor: `rgba(${rgb}, ${here ? 0.5 : 0.14})`,
                    boxShadow: here ? `0 0 40px -18px rgba(${rgb}, 0.8)` : undefined,
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        background: `rgba(${rgb}, 0.13)`,
                        color: accent,
                        border: `1px solid rgba(${rgb}, 0.25)`,
                      }}
                    >
                      <SectionIcon icon={meta.icon} className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em]"
                          style={{ color: accent }}
                        >
                          {pad2(meta.index)}
                        </span>
                        <span className="truncate font-display text-base font-semibold text-white">
                          {meta.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                        <MapPin className="h-3 w-3" style={{ color: accent }} />
                        <span className="truncate">{point.landmark}</span>
                      </div>
                    </div>
                    {here && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.18em]"
                        style={{ background: `rgba(${rgb}, 0.16)`, color: accent }}
                      >
                        Here
                      </span>
                    )}
                  </div>

                  <p className="mt-3 flex-1 text-[13px] leading-relaxed text-slate-400">
                    {meta.description}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <span className="text-xs font-medium text-slate-300 transition-colors group-hover:text-white">
                      Travel &amp; open
                    </span>
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5"
                      style={{ background: `rgba(${rgb}, 0.14)`, color: accent }}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col-reverse items-stretch gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <span className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500 sm:flex">
              <span className="kbd">Esc</span> Close
            </span>
            <button
              type="button"
              onClick={returnToStart}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-200 transition-all duration-200 hover:border-cyan-300/35 hover:text-white"
            >
              <RotateCcw className="h-4 w-4 text-cyan-300" />
              Return to Central Plaza
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
