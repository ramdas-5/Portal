"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorOverlay, type ErrorVariant } from "@/components/ui/ErrorOverlay";
import { CharacterSelection } from "@/components/ui/CharacterSelection";
import { Hud } from "@/components/ui/Hud";
import { InfoPanel } from "@/components/ui/InfoPanel";
import { NpcDialog } from "@/components/ui/NpcDialog";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { PauseMenu } from "@/components/ui/PauseMenu";
import { QuickNav } from "@/components/ui/QuickNav";
import { Toast } from "@/components/ui/Toast";
import { TransitionOverlay } from "@/components/ui/TransitionOverlay";
import { WelcomeScreen } from "@/components/ui/WelcomeScreen";
import { interactionById } from "@/data/world";
import { usePortalStore } from "@/store/usePortalStore";

/* The WebGL canvas only exists in the browser; the UI overlays render on the server. */
const PortalCanvas = dynamic(() => import("@/components/three/PortalCanvas"), {
  ssr: false,
  loading: () => null,
});

interface FatalError {
  variant: ErrorVariant;
  detail?: string;
}

export default function PortalApp() {
  const phase = usePortalStore((state) => state.phase);
  const [fatal, setFatal] = useState<FatalError | null>(null);

  /* Pre-flight WebGL check before mounting the canvas. */
  useEffect(() => {
    let supported = false;
    try {
      const probe = document.createElement("canvas");
      const context =
        probe.getContext("webgl2") ||
        probe.getContext("webgl") ||
        probe.getContext("experimental-webgl");
      supported = Boolean(context);
      // Release the probe context immediately so it doesn't count against the browser limit.
      const lose = (context as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context");
      lose?.loseContext();
    } catch {
      supported = false;
    }
    if (!supported) {
      setFatal({
        variant: "webgl",
        detail: "WebGL context creation failed in this browser or environment.",
      });
    }
  }, []);

  /* If the GPU drops the WebGL context mid-session, offer a recovery screen. */
  useEffect(() => {
    const onLost = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === "CANVAS") {
        event.preventDefault();
        setFatal({
          variant: "runtime",
          detail: "The WebGL context was lost (webglcontextlost).",
        });
      }
    };
    document.addEventListener("webglcontextlost", onLost, true);
    return () => document.removeEventListener("webglcontextlost", onLost, true);
  }, []);

  /* Global shortcuts: Escape closes/ pauses, E interacts, Q toggles quick nav, Enter starts. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const store = usePortalStore.getState();

      if (event.code === "Escape") {
        if (store.phase === "playing" || store.phase === "select") {
          event.preventDefault();
          store.handleEscape();
        }
        return;
      }

      if (store.phase === "welcome") {
        if ((event.code === "Enter" || event.code === "NumpadEnter") && !event.repeat) {
          event.preventDefault();
          store.beginCharacterSelect();
        }
        return;
      }

      if (store.phase === "select") {
        if ((event.code === "Enter" || event.code === "NumpadEnter") && !event.repeat) {
          event.preventDefault();
          store.confirmCharacter(store.characterId);
        }
        return;
      }

      if (store.phase !== "playing") return;

      const overlayOpen =
        store.activePanel !== null ||
        store.activeNpcId !== null ||
        store.isPaused ||
        store.isQuickNavOpen;

      if (event.code === "KeyV" && !event.repeat && !overlayOpen) {
        event.preventDefault();
        store.cycleViewMode();
        return;
      }

      if (event.code === "KeyE" && !event.repeat) {
        // E toggles an open panel / dialogue, then interacts with the nearest NPC,
        // then with the nearest portfolio beacon.
        if (store.activePanel !== null) {
          event.preventDefault();
          store.closePanel();
          return;
        }
        if (store.activeNpcId !== null) {
          event.preventDefault();
          store.closeNpcDialog();
          return;
        }
        if (store.isPaused || store.isQuickNavOpen) return;
        if (store.nearestNpcId) {
          event.preventDefault();
          store.openNpcDialog(store.nearestNpcId);
          return;
        }
        const point = store.nearestInteractionId
          ? interactionById[store.nearestInteractionId]
          : null;
        if (point) {
          event.preventDefault();
          store.openPanel(point.section);
        }
        return;
      }

      if (event.code === "KeyF" && !event.repeat) {
        // F talks to the nearest NPC, and closes the dialogue when it is open.
        if (store.activeNpcId !== null) {
          event.preventDefault();
          store.closeNpcDialog();
          return;
        }
        if (!overlayOpen && store.nearestNpcId) {
          event.preventDefault();
          store.openNpcDialog(store.nearestNpcId);
        }
        return;
      }

      if (event.code === "KeyQ" && !event.repeat) {
        if (store.activePanel === null && !store.isPaused) {
          event.preventDefault();
          if (store.isQuickNavOpen) store.closeQuickNav();
          else store.openQuickNav();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleRuntimeError = useCallback((error: Error) => {
    setFatal({ variant: "runtime", detail: error.message });
  }, []);

  const handleRetry = useCallback(() => {
    window.location.reload();
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#04070f] text-slate-100">
      {!fatal && (
        <ErrorBoundary onError={handleRuntimeError}>
          <div className="absolute inset-0">
            <PortalCanvas />
          </div>
        </ErrorBoundary>
      )}

      {phase === "welcome" && !fatal && <WelcomeScreen />}
      {phase === "select" && !fatal && <CharacterSelection />}
      {phase === "playing" && !fatal && <Hud />}

      {!fatal && (
        <>
          <InfoPanel />
          <NpcDialog />
          <QuickNav />
          <PauseMenu />
          <TransitionOverlay />
          <Toast />
        </>
      )}

      {phase === "loading" && !fatal && <LoadingScreen />}

      {fatal && <ErrorOverlay variant={fatal.variant} detail={fatal.detail} onRetry={handleRetry} />}
    </main>
  );
}
