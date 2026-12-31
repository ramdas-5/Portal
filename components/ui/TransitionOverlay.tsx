"use client";

import { useEffect, useRef, useState } from "react";
import { usePortalStore } from "@/store/usePortalStore";

interface TransitionState {
  key: number;
  label: string;
}

/**
 * Dark curtain played whenever the player fast-travels or respawns.
 * The teleport itself happens instantly underneath, then the veil lifts.
 */
export function TransitionOverlay() {
  const transitionKey = usePortalStore((state) => state.transitionKey);
  const teleport = usePortalStore((state) => state.teleport);
  const [shown, setShown] = useState<TransitionState | null>(null);
  const lastKey = useRef(0);

  useEffect(() => {
    if (transitionKey === 0 || transitionKey === lastKey.current) return;
    lastKey.current = transitionKey;
    setShown({
      key: transitionKey,
      label: teleport?.label ? `Arriving at ${teleport.label}` : "Re-centering the portal",
    });
    const timer = window.setTimeout(() => setShown(null), 900);
    return () => window.clearTimeout(timer);
    // Only react to a new transition request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionKey]);

  if (!shown) return null;

  return (
    <div
      key={shown.key}
      aria-hidden="true"
      className="animate-teleport pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#03060d]"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(94,231,255,0.14),transparent_62%)]" />
      <div className="relative flex flex-col items-center gap-3">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="animate-spin-slow absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-300/80" />
          <div className="h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_22px_rgba(94,231,255,0.95)]" />
        </div>
        <div className="font-mono text-[11px] uppercase tracking-[0.36em] text-cyan-100/80">
          {shown.label}
        </div>
      </div>
    </div>
  );
}
