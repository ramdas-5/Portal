"use client";

import { create } from "zustand";
import { CHARACTERS, DEFAULT_CHARACTER_ID } from "@/data/assets";
import {
  DEFAULT_CHARACTER_MODEL,
  DEFAULT_CHARACTER_SKIN,
  WORLD,
  interactionBySection,
  spawnPosition,
  zones,
} from "@/data/world";
import { cameraRuntime, inputRuntime } from "@/lib/runtime";
import { clamp } from "@/lib/utils";
import type { Phase, SectionId, TeleportRequest, Vec3, ViewMode } from "@/types";

const VIEW_CYCLE: ViewMode[] = ["third", "first", "second"];
const CHARACTER_IDS = new Set(CHARACTERS.map((character) => character.id));

/* ------------------------------------------------------------------ */
/*  PORTAL store — UI-level shared state only.                         */
/*  Per-frame data (positions, camera angles, keys) lives in           */
/*  lib/runtime.ts so it never triggers React re-renders.              */
/* ------------------------------------------------------------------ */

export interface PortalSettings {
  /** Mouse-drag look sensitivity multiplier (0.4 – 2). */
  lookSensitivity: number;
  /** Show the compact control hints in the HUD. */
  showControlHints: boolean;
  /** Show the minimap in the HUD. */
  showMinimap: boolean;
}

export const DEFAULT_SETTINGS: PortalSettings = {
  lookSensitivity: 1,
  showControlHints: true,
  showMinimap: true,
};

export interface PortalState {
  /** High-level experience phase. */
  phase: Phase;
  /** True once every 3D asset (building, character, animations, skin) has loaded. */
  assetsReady: boolean;
  /** Section whose portfolio panel is open, if any. */
  activePanel: SectionId | null;
  /** Pause / settings menu. */
  isPaused: boolean;
  /** Quick navigation drawer. */
  isQuickNavOpen: boolean;
  /** Crouch toggle (Ctrl). While true the explorer ducks, moves slowly and cannot run. */
  isCrouching: boolean;
  /** True while the mouse cursor is captured on the 3D canvas (Pointer Lock API). */
  isPointerLocked: boolean;
  /**
   * True when the mouse was captured and is only free because a panel / Quick Nav is open
   * (or the automatic recapture was refused). Drives the "click to recapture" HUD hint.
   */
  pointerLockPending: boolean;
  /** Active camera perspective: behind (third), through the eyes (first) or in front (second). */
  viewMode: ViewMode;
  /** Id of the nearest interactable beacon (within its radius), or null. */
  nearestInteractionId: string | null;
  /** Id of the nearest NPC (within talking distance), or null. */
  nearestNpcId: string | null;
  /** Id of the NPC whose dialogue panel is open, or null. */
  activeNpcId: string | null;
  /** Selected character registry id (see data/assets.ts). */
  characterId: string;
  /** Legacy protagonist body model id (kept for the old outfit picker). */
  characterModel: string;
  /** Selected explorer outfit / skin id (protagonists only). */
  characterSkin: string;
  /** Id of the zone the player is currently standing in. */
  zoneId: string;
  /** Pending teleport consumed by the character controller. */
  teleport: TeleportRequest | null;
  /** Bumped whenever the screen should play the teleport fade. */
  transitionKey: number;
  /** Bumped on fall respawn (shows a short toast). */
  respawnNonce: number;
  /** Player-adjustable display / camera preferences. */
  settings: PortalSettings;

  /* actions */
  updateSettings: (partial: Partial<PortalSettings>) => void;
  setAssetsReady: () => void;
  beginWelcome: () => void;
  /** Open the character selection screen from the welcome screen. */
  beginCharacterSelect: () => void;
  /** Confirm the chosen character and enter the world. */
  confirmCharacter: (id: string) => void;
  /** Close character selection and return to the title screen. */
  cancelCharacterSelect: () => void;
  startExperience: () => void;
  returnToTitle: () => void;
  restartExploration: () => void;
  openPanel: (section: SectionId) => void;
  closePanel: () => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  setCrouching: (value: boolean) => void;
  toggleCrouch: () => void;
  setPointerLocked: (value: boolean) => void;
  setPointerLockPending: (value: boolean) => void;
  /** Switch camera perspective (third ⇄ first ⇄ second person). */
  setViewMode: (mode: ViewMode) => void;
  /** V key / cycle button: third → first → second → third. */
  cycleViewMode: () => void;
  openQuickNav: () => void;
  closeQuickNav: () => void;
  setNearestInteraction: (id: string | null) => void;
  setNearestNpc: (id: string | null) => void;
  /** Open the dialogue panel for an NPC (F key). */
  openNpcDialog: (id: string) => void;
  /** Close the NPC dialogue panel (F / Esc). */
  closeNpcDialog: () => void;
  setCharacterId: (id: string) => void;
  setCharacterModel: (id: string) => void;
  setCharacterSkin: (id: string) => void;
  setZone: (id: string) => void;
  /** Teleport the player to a section's landmark (and optionally open its panel). */
  travelTo: (section: SectionId, openPanel?: boolean) => void;
  /** Teleport the player to the starting plaza with a fade. */
  returnToStart: () => void;
  /** Called by the controller when the player falls off the island or leaves bounds. */
  requestRespawn: () => void;
  /** Escape handling shared by the global keyboard listener. */
  handleEscape: () => void;
}

let teleportNonce = 0;
let transitionCounter = 0;

function makeTeleport(position: Vec3, cameraYaw: number, label?: string): TeleportRequest {
  teleportNonce += 1;
  return { nonce: teleportNonce, position, cameraYaw, label };
}

export const usePortalStore = create<PortalState>()((set, get) => ({
  phase: "loading",
  assetsReady: false,
  activePanel: null,
  isPaused: false,
  isQuickNavOpen: false,
  isCrouching: false,
  isPointerLocked: false,
  pointerLockPending: false,
  viewMode: "third",
  nearestInteractionId: null,
  nearestNpcId: null,
  activeNpcId: null,
  characterId: DEFAULT_CHARACTER_ID,
  characterModel: DEFAULT_CHARACTER_MODEL,
  characterSkin: DEFAULT_CHARACTER_SKIN,
  zoneId: "zone-about",
  teleport: null,
  transitionKey: 0,
  respawnNonce: 0,
  settings: { ...DEFAULT_SETTINGS },

  updateSettings: (partial) => {
    set((state) => ({ settings: { ...state.settings, ...partial } }));
  },

  setAssetsReady: () => {
    if (get().assetsReady) return;
    set({ assetsReady: true });
  },

  beginWelcome: () => {
    if (get().phase !== "loading") return;
    cameraRuntime.yaw = WORLD.spawn.cameraYaw;
    set({ phase: "welcome" });
  },

  beginCharacterSelect: () => {
    if (get().phase !== "welcome") return;
    inputRuntime.reset();
    set({ phase: "select" });
  },

  confirmCharacter: (id) => {
    const exists = CHARACTER_IDS.has(id);
    inputRuntime.reset();
    set({
      phase: "playing",
      characterId: exists ? id : get().characterId,
      isPaused: false,
      isQuickNavOpen: false,
      isCrouching: false,
      activeNpcId: null,
      pointerLockPending: false,
      activePanel: null,
    });
  },

  cancelCharacterSelect: () => {
    if (get().phase !== "select") return;
    inputRuntime.reset();
    set({ phase: "welcome" });
  },

  startExperience: () => {
    inputRuntime.reset();
    set({
      phase: "playing",
      isPaused: false,
      isQuickNavOpen: false,
      isCrouching: false,
      activeNpcId: null,
      pointerLockPending: false,
    });
  },

  returnToTitle: () => {
    inputRuntime.reset();
    transitionCounter += 1;
    set({
      phase: "welcome",
      activePanel: null,
      isPaused: false,
      isQuickNavOpen: false,
      isCrouching: false,
      activeNpcId: null,
      pointerLockPending: false,
      nearestInteractionId: null,
      nearestNpcId: null,
      zoneId: "zone-about",
      teleport: makeTeleport(spawnPosition, WORLD.spawn.cameraYaw),
      transitionKey: transitionCounter,
    });
  },

  restartExploration: () => {
    inputRuntime.reset();
    transitionCounter += 1;
    set({
      phase: "playing",
      activePanel: null,
      isPaused: false,
      isQuickNavOpen: false,
      isCrouching: false,
      activeNpcId: null,
      pointerLockPending: false,
      nearestInteractionId: null,
      nearestNpcId: null,
      zoneId: "zone-about",
      teleport: makeTeleport(spawnPosition, WORLD.spawn.cameraYaw),
      transitionKey: transitionCounter,
    });
  },

  openPanel: (section) => {
    const state = get();
    if (state.phase !== "playing" || state.activePanel === section) return;
    inputRuntime.reset();
    set({ activePanel: section, isQuickNavOpen: false, isCrouching: false, activeNpcId: null });
  },

  closePanel: () => {
    if (get().activePanel === null) return;
    inputRuntime.reset();
    set({ activePanel: null });
  },

  pause: () => {
    if (get().phase !== "playing" || get().isPaused) return;
    inputRuntime.reset();
    set({ isPaused: true, isQuickNavOpen: false, isCrouching: false, activeNpcId: null });
  },

  resume: () => {
    if (!get().isPaused) return;
    inputRuntime.reset();
    set({ isPaused: false });
  },

  togglePause: () => {
    if (get().isPaused) get().resume();
    else get().pause();
  },

  setCrouching: (value) => {
    if (get().isCrouching === value) return;
    set({ isCrouching: value });
  },

  toggleCrouch: () => {
    const state = get();
    if (
      state.phase !== "playing" ||
      state.isPaused ||
      state.isQuickNavOpen ||
      state.activePanel !== null ||
      state.activeNpcId !== null
    ) {
      return;
    }
    set({ isCrouching: !state.isCrouching });
  },

  setPointerLocked: (value) => {
    if (get().isPointerLocked === value) return;
    set({ isPointerLocked: value });
  },

  setPointerLockPending: (value) => {
    if (get().pointerLockPending === value) return;
    set({ pointerLockPending: value });
  },

  setViewMode: (mode) => {
    if (get().viewMode === mode) return;
    set({ viewMode: mode });
    // Keep the camera angle valid for the new rig: orbit views look down from above
    // (positive pitch) while first person can look up and down symmetrically.
    if (mode === "first") {
      cameraRuntime.pitch = clamp(
        cameraRuntime.pitch,
        -WORLD.camera.firstPersonPitchLimit,
        WORLD.camera.firstPersonPitchLimit,
      );
    } else {
      cameraRuntime.pitch = clamp(cameraRuntime.pitch, WORLD.camera.minPitch, WORLD.camera.maxPitch);
    }
  },

  cycleViewMode: () => {
    const current = get().viewMode;
    const next = VIEW_CYCLE[(VIEW_CYCLE.indexOf(current) + 1) % VIEW_CYCLE.length];
    get().setViewMode(next);
  },

  openQuickNav: () => {
    const state = get();
    if (state.phase !== "playing") return;
    inputRuntime.reset();
    set({ isQuickNavOpen: true, isPaused: false, isCrouching: false, activeNpcId: null });
  },

  closeQuickNav: () => {
    if (!get().isQuickNavOpen) return;
    inputRuntime.reset();
    set({ isQuickNavOpen: false });
  },

  setNearestInteraction: (id) => {
    if (get().nearestInteractionId === id) return;
    set({ nearestInteractionId: id });
  },

  setNearestNpc: (id) => {
    if (get().nearestNpcId === id) return;
    set({ nearestNpcId: id });
  },

  openNpcDialog: (id) => {
    const state = get();
    if (state.phase !== "playing" || state.activePanel !== null || state.isPaused || state.isQuickNavOpen) {
      return;
    }
    inputRuntime.reset();
    set({ activeNpcId: id, isCrouching: false });
  },

  closeNpcDialog: () => {
    if (get().activeNpcId === null) return;
    inputRuntime.reset();
    set({ activeNpcId: null });
  },

  setCharacterId: (id) => {
    if (!CHARACTER_IDS.has(id) || get().characterId === id) return;
    set({ characterId: id });
  },

  setCharacterModel: (id) => {
    if (get().characterModel === id) return;
    set({ characterModel: id });
  },

  setCharacterSkin: (id) => {
    if (get().characterSkin === id) return;
    set({ characterSkin: id });
  },

  setZone: (id) => {
    if (get().zoneId === id) return;
    set({ zoneId: id });
  },

  travelTo: (section, openPanel = true) => {
    const point = interactionBySection[section];
    if (!point) return;
    inputRuntime.reset();
    transitionCounter += 1;
    const zone = zones.find((entry) => entry.section === section);
    set({
      phase: "playing",
      isQuickNavOpen: false,
      isPaused: false,
      isCrouching: false,
      activeNpcId: null,
      activePanel: openPanel ? section : null,
      nearestInteractionId: point.id,
      zoneId: zone?.id ?? get().zoneId,
      teleport: makeTeleport(point.approach, point.approachYaw, point.landmark),
      transitionKey: transitionCounter,
    });
  },

  returnToStart: () => {
    inputRuntime.reset();
    transitionCounter += 1;
    set({
      activePanel: null,
      activeNpcId: null,
      isPaused: false,
      isQuickNavOpen: false,
      isCrouching: false,
      nearestInteractionId: null,
      zoneId: "zone-about",
      teleport: makeTeleport(spawnPosition, WORLD.spawn.cameraYaw),
      transitionKey: transitionCounter,
    });
  },

  requestRespawn: () => {
    inputRuntime.reset();
    transitionCounter += 1;
    set((state) => ({
      isCrouching: false,
      activeNpcId: null,
      nearestInteractionId: null,
      zoneId: "zone-about",
      teleport: makeTeleport(spawnPosition, WORLD.spawn.cameraYaw),
      transitionKey: transitionCounter,
      respawnNonce: state.respawnNonce + 1,
    }));
  },

  handleEscape: () => {
    const state = get();
    if (state.phase === "select") {
      state.cancelCharacterSelect();
      return;
    }
    if (state.activeNpcId !== null) {
      state.closeNpcDialog();
    } else if (state.activePanel !== null) {
      state.closePanel();
    } else if (state.isQuickNavOpen) {
      state.closeQuickNav();
    } else if (state.isPaused) {
      state.resume();
    } else if (state.phase === "playing") {
      state.pause();
    }
  },
}));
