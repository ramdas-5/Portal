"use client";

import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { profile, uiCopy } from "@/data/portfolio";
import { usePortalStore } from "@/store/usePortalStore";

const MIN_SHOW_MS = 1200;

/**
 * Full-screen boot sequence. Tracks real loader progress from Three.js and
 * only hands over to the welcome screen once every 3D asset is ready.
 */
export function LoadingScreen() {
  const { progress, active } = useProgress();
  const assetsReady = usePortalStore((state) => state.assetsReady);
  const beginWelcome = usePortalStore((state) => state.beginWelcome);
  const [minElapsed, setMinElapsed] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const progressRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinElapsed(true), MIN_SHOW_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!assetsReady || !minElapsed) return;
    setFinishing(true);
    const timer = window.setTimeout(() => beginWelcome(), 260);
    return () => window.clearTimeout(timer);
  }, [assetsReady, minElapsed, beginWelcome]);

  const ready = assetsReady && minElapsed;
  if (active && progress > progressRef.current) progressRef.current = progress;
  const pct = ready ? 100 : Math.min(99, Math.round(Math.max(progressRef.current, progress)));
  const status = finishing
    ? "Opening the portal"
    : uiCopy.loading.statuses[Math.min(uiCopy.loading.statuses.length - 1, Math.floor(pct / 26))];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#04070f] px-6 text-center">
      {/* ambient backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_72%)]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/[0.09] blur-[130px]" />
      <div className="pointer-events-none absolute left-[30%] top-[62%] h-[340px] w-[340px] rounded-full bg-violet-500/[0.1] blur-[120px]" />

      {/* portal rings */}
      <div className="relative mb-10 flex h-40 w-40 items-center justify-center sm:h-48 sm:w-48">
        <div className="absolute inset-0 rounded-full border border-cyan-300/20" />
        <div className="animate-spin-slow absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-300/90 border-r-cyan-300/30" />
        <div className="animate-spin-slower absolute inset-4 rounded-full border border-dashed border-violet-300/40" />
        <div className="animate-spin-slow absolute inset-8 rounded-full border-2 border-transparent border-b-cyan-200/70 border-l-cyan-200/20" />
        <div className="animate-pulse-soft absolute inset-[3.2rem] rounded-full bg-cyan-300/25 blur-xl" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-cyan-200/50 bg-[#071021]/90 shadow-[0_0_40px_rgba(94,231,255,0.45)]">
          <span className="font-display text-lg font-bold tracking-[0.12em] text-cyan-100">
            {profile.initials}
          </span>
        </div>
      </div>

      <p className="font-mono text-[11px] uppercase tracking-[0.42em] text-cyan-300/80">
        {uiCopy.loading.eyebrow ?? "Initializing experience"}
      </p>
      <h1 className="mt-3 font-display text-6xl font-extrabold tracking-[-0.03em] text-white sm:text-7xl">
        PORTAL
      </h1>
      <p className="mt-2 font-display text-lg font-medium text-slate-300 sm:text-xl">
        {uiCopy.loading.subtitle}
      </p>
      <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.22em] text-slate-500">
        {profile.name} · {profile.role}
      </p>

      {/* progress */}
      <div className="mt-12 w-full max-w-sm">
        <div className="mb-2 flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.2em]">
          <span className="flex items-center gap-2 text-slate-300">
            <span className="h-1.5 w-1.5 animate-blink rounded-full bg-cyan-300" />
            {status}
          </span>
          <span className="tabular-nums text-cyan-200/90">{pct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-violet-300 shadow-[0_0_18px_rgba(94,231,255,0.7)] transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(5, pct)}%` }}
          />
        </div>
        <p className="mt-4 font-mono text-[11px] leading-relaxed text-slate-500">
          Loading the floating island, the explorer and four animations.
          <br />
          <span className="text-slate-400">Tip: drag to look around · walk up to a beacon and press E.</span>
        </p>
      </div>

      <p className="absolute bottom-5 left-0 right-0 px-6 font-mono text-[10px] tracking-wide text-slate-600">
        {profile.portfolio.handle}
      </p>
    </div>
  );
}
