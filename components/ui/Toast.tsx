"use client";

import { Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePortalStore } from "@/store/usePortalStore";

/** Brief notification shown after the player falls off the island and respawns. */
export function Toast() {
  const respawnNonce = usePortalStore((state) => state.respawnNonce);
  const [visibleKey, setVisibleKey] = useState(0);
  const lastNonce = useRef(0);

  useEffect(() => {
    if (respawnNonce === 0 || respawnNonce === lastNonce.current) return;
    lastNonce.current = respawnNonce;
    setVisibleKey(respawnNonce);
    const timer = window.setTimeout(() => setVisibleKey(0), 3900);
    return () => window.clearTimeout(timer);
  }, [respawnNonce]);

  if (!visibleKey) return null;

  return (
    <div
      key={visibleKey}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-6 z-40 -translate-x-1/2 px-4"
    >
      <div className="animate-toast-in glass flex items-center gap-3 rounded-2xl border-cyan-300/25 px-5 py-3 text-sm text-slate-100 shadow-[0_18px_50px_-16px_rgba(0,0,0,0.9)]">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-300/15 text-cyan-200">
          <Info className="h-4 w-4" />
        </span>
        <span>
          You drifted off the island — the portal brought you back to the{" "}
          <span className="font-semibold text-cyan-200">Central Plaza</span>.
        </span>
      </div>
    </div>
  );
}
