"use client";

import { ArrowUpRight, Compass, Globe, Play, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { profile, uiCopy } from "@/data/portfolio";
import { usePortalStore } from "@/store/usePortalStore";

function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path
        d="M20 3a17 17 0 0 1 15.6 10.3"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M20 37A17 17 0 0 1 4.4 26.7"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="4.2" fill="currentColor" />
    </svg>
  );
}

export function WelcomeScreen() {
  const startExperience = usePortalStore((state) => state.beginCharacterSelect);
  const controls = useMemo(() => uiCopy.welcome.controls, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col overflow-hidden">
      {/* readability gradients over the live 3D scene */}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,6,14,0.94)_0%,rgba(3,6,14,0.78)_30%,rgba(3,6,14,0.28)_58%,rgba(3,6,14,0.5)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,6,14,0.72)_0%,transparent_22%,transparent_62%,rgba(3,6,14,0.9)_100%)]" />
      <div className="pointer-events-none absolute -left-40 top-1/3 h-[560px] w-[560px] rounded-full bg-cyan-400/[0.08] blur-[130px]" />

      {/* top bar */}
      <header className="relative flex items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8">
        <div className="animate-fade-in flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-200 shadow-[0_0_30px_-8px_rgba(94,231,255,0.7)]">
            <BrandMark />
          </span>
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-[0.26em] text-white">PORTAL</div>
            <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-cyan-200/70">
              Portfolio of {profile.name}
            </div>
          </div>
        </div>
        <div className="animate-fade-in delay-2 pointer-events-auto hidden items-center gap-2 sm:flex">
          <a
            href={profile.portfolio.url}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-soft inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-300/40 hover:text-white"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-300" />
            {profile.portfolio.handle}
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
          </a>
        </div>
      </header>

      {/* main content */}
      <main className="relative flex flex-1 flex-col justify-center px-6 py-6 sm:px-10 lg:px-16 xl:px-24">
        <div className="grid w-full max-w-[1400px] items-end gap-10 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
          <div className="max-w-2xl">
            <div className="animate-rise-in flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/85">
              <span className="h-px w-9 bg-cyan-300/60" />
              {uiCopy.welcome.eyebrow}
            </div>

            <h1 className="animate-rise-in delay-1 mt-4 font-display text-[clamp(3.6rem,10vw,7.5rem)] font-extrabold leading-[0.86] tracking-[-0.045em]">
              <span className="text-glow bg-gradient-to-b from-white via-cyan-50 to-cyan-300/80 bg-clip-text text-transparent">
                PORTAL
              </span>
            </h1>

            <p className="animate-rise-in delay-2 mt-4 font-display text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.9rem]">
              {profile.tagline.replace(/\.$/, "")}
              <span className="text-cyan-300">.</span>
            </p>

            <p className="animate-rise-in delay-3 mt-5 max-w-xl text-[15px] leading-relaxed text-slate-300/90 sm:text-base">
              {profile.intro}
            </p>

            <div className="animate-rise-in delay-4 mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={startExperience}
                className="group pointer-events-auto relative inline-flex items-center justify-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 px-7 py-4 font-display text-base font-bold tracking-tight text-slate-950 shadow-[0_18px_50px_-14px_rgba(94,231,255,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_60px_-12px_rgba(94,231,255,0.9)] focus-visible:outline-offset-4 active:translate-y-0"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/90 text-cyan-200">
                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                </span>
                <span className="relative">Start Exploring</span>
              </button>

              <div className="pointer-events-auto flex items-center gap-2 text-xs text-slate-400">
                <span className="kbd">Enter</span>
                <span>or click to choose your character</span>
              </div>
            </div>

            <div className="animate-fade-in delay-5 mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-cyan-300/30 bg-cyan-300/10 text-cyan-200">
                  <Sparkles className="h-3 w-3" />
                </span>
                Walk the island and discover six glowing beacons.
              </span>
            </div>
          </div>

          {/* controls card */}
          <aside className="animate-rise-in delay-4 pointer-events-auto hidden w-full rounded-3xl glass p-5 lg:block">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200">
                  <Compass className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-display text-sm font-semibold text-white">Controls</div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                    Keyboard &amp; mouse
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.18em] text-emerald-200">
                Explorer kit
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5">
              {controls.map((control) => (
                <div key={control.label} className="flex flex-col gap-1.5">
                  <dt className="flex flex-wrap items-center gap-1">
                    {control.keys.map((key) => (
                      <span key={key} className="kbd">
                        {key}
                      </span>
                    ))}
                  </dt>
                  <dd className="text-[13px] font-medium text-slate-300">{control.label}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 border-t border-white/[0.07] pt-4 text-xs leading-relaxed text-slate-400">
              Click the world to capture the mouse and look around freely —{" "}
              <span className="kbd">Esc</span> releases it, or drag while the cursor is free. Step
              up to a glowing beacon and press <span className="kbd">E</span> — or click it — to
              open that part of my story; closing it hands the mouse right back. Press{" "}
              <span className="kbd">V</span> (or the 3rd / 1st / 2nd buttons in the HUD) to switch
              between third-person, first-person and front-facing second-person views. Scroll to
              zoom the orbit views.
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Designed for desktop browsers with a keyboard and mouse.
            </p>
          </aside>
        </div>
      </main>

      {/* footer */}
      <footer className="relative flex flex-col gap-1.5 px-6 pb-5 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <p className="max-w-3xl text-[10px] leading-relaxed text-slate-500">{uiCopy.credits}</p>
        <p className="shrink-0 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-600">
          Three.js · R3F · Rapier
        </p>
      </footer>

      {/* small-screen hint about desktop controls */}
      <div className="pointer-events-none absolute bottom-24 left-6 right-6 rounded-2xl glass-soft px-4 py-3 text-xs leading-relaxed text-slate-300 lg:hidden">
        <span className="font-semibold text-white">Best on desktop:</span> PORTAL uses WASD + mouse
        controls. On this screen you can still press Start Exploring to look around.
      </div>
    </div>
  );
}
