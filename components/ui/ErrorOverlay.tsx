"use client";

import { AlertTriangle, ArrowUpRight, RefreshCw } from "lucide-react";
import { profile, uiCopy } from "@/data/portfolio";

export type ErrorVariant = "webgl" | "runtime";

interface ErrorOverlayProps {
  variant: ErrorVariant;
  detail?: string;
  onRetry: () => void;
}

const TIPS: Record<ErrorVariant, string[]> = {
  webgl: [
    "Use a recent version of Chrome, Edge, Firefox or Safari.",
    "Turn on hardware acceleration in your browser settings.",
    "Close other GPU-heavy tabs or apps, then reload the portal.",
  ],
  runtime: [
    "Check your internet connection — the 3D models stream from this site.",
    "Reload the page to try loading the island again.",
    "If it keeps happening, open the 2D portfolio linked below.",
  ],
};

/** Friendly, actionable error state for WebGL or asset/runtime failures. */
export function ErrorOverlay({ variant, detail, onRetry }: ErrorOverlayProps) {
  const title = variant === "webgl" ? uiCopy.errors.webglTitle : uiCopy.errors.runtimeTitle;
  const body = variant === "webgl" ? uiCopy.errors.webglBody : uiCopy.errors.runtimeBody;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="error-title"
      aria-describedby="error-body"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#04070f] px-5 py-8"
    >
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black_15%,transparent_72%)]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500/[0.08] blur-[130px]" />

      <div className="animate-modal-in glass relative w-full max-w-lg rounded-3xl p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-300/25 bg-rose-400/10 text-rose-300">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-rose-300/85">
              Portal offline
            </div>
            <h1
              id="error-title"
              className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl"
            >
              {title}
            </h1>
          </div>
        </div>

        <p id="error-body" className="mt-5 text-[15px] leading-relaxed text-slate-300">
          {body}
        </p>

        <ul className="mt-5 space-y-2">
          {TIPS[variant].map((tip) => (
            <li key={tip} className="flex gap-2.5 text-[13px] leading-relaxed text-slate-400">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-rose-300/80" />
              {tip}
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-sky-300 px-5 py-3 font-display text-sm font-bold text-slate-950 shadow-[0_16px_40px_-16px_rgba(94,231,255,0.8)] transition-all hover:brightness-105"
          >
            <RefreshCw className="h-4 w-4" />
            Reload the portal
          </button>
          <a
            href={profile.portfolio.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-300/35 hover:text-white"
          >
            Open portfolio instead
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>

        <p className="mt-5 border-t border-white/[0.07] pt-4 text-xs leading-relaxed text-slate-500">
          Prefer a classic page? You can always find my work at{" "}
          <a
            href={profile.portfolio.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-300 hover:text-cyan-100"
          >
            {profile.portfolio.handle}
          </a>
          .
        </p>

        {detail && (
          <details className="mt-3 text-[11px] text-slate-500">
            <summary className="cursor-pointer select-none font-mono uppercase tracking-[0.18em] text-slate-500 hover:text-slate-300">
              Technical details
            </summary>
            <p className="mt-2 break-words rounded-lg border border-white/[0.06] bg-black/30 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-400">
              {detail}
            </p>
          </details>
        )}
      </div>
    </div>
  );
}
