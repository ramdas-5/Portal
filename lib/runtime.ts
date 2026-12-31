/* ------------------------------------------------------------------ */
/*  High-frequency runtime state                                       */
/*                                                                     */
/*  Positions, camera angles and held keys change every frame, so they */
/*  deliberately live in plain mutable objects instead of React state   */
/*  / Zustand. The HUD reads them through requestAnimationFrame, which  */
/*  keeps re-renders to an absolute minimum.                            */
/* ------------------------------------------------------------------ */

export type AnimationState = "idle" | "walk" | "run" | "jump";

export interface PlayerRuntime {
  x: number;
  y: number;
  z: number;
  /** Logical facing angle of the character (radians, without model offset). */
  facing: number;
  /** Horizontal speed in world units per second. */
  speed: number;
  /** Smoothed crouch blend: 0 = standing upright, 1 = fully crouched. */
  crouch: number;
  /** False while the character model is hidden (first-person view). */
  characterVisible: boolean;
  grounded: boolean;
  anim: AnimationState;
  ready: boolean;
  /** Collider handle of the player capsule (excluded from camera ray casts). */
  colliderHandle: number | null;
  /** Unit XZ vector of the camera's forward direction (for the minimap arrow). */
  viewDirX: number;
  viewDirZ: number;
  /** Visual height of the active character in world units. */
  characterHeight: number;
  /** Current jump-pad trigger count (bumped on launch, drives HUD toasts). */
  jumpPadNonce: number;
}

export const playerRuntime: PlayerRuntime = {
  x: 0,
  y: 0,
  z: 0,
  facing: 0,
  speed: 0,
  crouch: 0,
  characterVisible: true,
  grounded: false,
  anim: "idle",
  ready: false,
  colliderHandle: null,
  viewDirX: 0,
  viewDirZ: -1,
  characterHeight: 1.72,
  jumpPadNonce: 0,
};

/** Live world positions of the wandering NPCs, updated every frame. */
export const npcRuntime: {
  positions: Record<
    string,
    {
      x: number;
      y: number;
      z: number;
      facing: number;
      state?: string;
      wait?: number;
      pathLen?: number;
      pathIndex?: number;
      error?: string;
    }
  >;
} = { positions: {} };

/** Live positions of house pets (updated every frame). */
export const petRuntime: {
  positions: Record<
    string,
    { x: number; y: number; z: number; houseId: string; roomId: string; facing: number }
  >;
} = { positions: {} };

export interface CameraRuntime {
  /** Orbit yaw: camera sits at target + (sin(yaw), ., cos(yaw)) * distance. */
  yaw: number;
  /** Elevation angle in radians. */
  pitch: number;
  /** Smoothed current distance. */
  distance: number;
  /** Distance requested by the mouse wheel. */
  targetDistance: number;
  /** Incremented to ask the camera to snap behind the player instantly. */
  snapNonce: number;
}

export const cameraRuntime: CameraRuntime = {
  yaw: 0.51,
  pitch: 0.32,
  distance: 15.5,
  targetDistance: 15.5,
  snapNonce: 0,
};

export interface InputRuntime {
  /** Physical key codes currently held (e.code). */
  keys: Set<string>;
  /** Edge-triggered jump request consumed by the character controller. */
  jumpQueued: boolean;
  /** Virtual joystick values (future touch controls): x = right, y = forward. */
  moveX: number;
  moveY: number;
  /** True while the mouse / touch is dragging the camera. */
  dragging: boolean;
  /** True while the pointer is captured on the canvas (Pointer Lock API). */
  pointerLocked: boolean;
  /** True while the cursor hovers a clickable beacon (a click opens it instead of locking the mouse). */
  hoveringInteractable: boolean;
  /** Distance travelled during the last pointer drag (used to ignore drag-clicks). */
  lastDragDistance: number;
  /** Clears all held inputs (called when modals open or the window loses focus). */
  reset: () => void;
}

export const inputRuntime: InputRuntime = {
  keys: new Set<string>(),
  jumpQueued: false,
  moveX: 0,
  moveY: 0,
  dragging: false,
  pointerLocked: false,
  hoveringInteractable: false,
  lastDragDistance: 0,
  reset() {
    this.keys.clear();
    this.jumpQueued = false;
    this.moveX = 0;
    this.moveY = 0;
    this.dragging = false;
  },
};
