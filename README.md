# PORTAL — Step Into My World

An interactive 3D developer portfolio built with **Next.js (App Router)**, **React Three Fiber**, **Drei**, **Rapier** physics, **Zustand** and **Tailwind CSS**.

Instead of scrolling a page, visitors step onto an existing floating-island map, walk around with a third-person character, and discover each portfolio section at a glowing landmark beacon:

| # | Section | Landmark | Where it is on the island |
|---|---------|----------|---------------------------|
| 01 | About Me | Central Plaza | Spawn plaza (flat stone courtyard) |
| 02 | Skills | Artisan's Terrace | Workshop terrace east of the plaza |
| 03 | Projects | Makers' Plaza | Large stone plaza to the south |
| 04 | Education | The Academy | Upper lawn at the top of the island |
| 05 | Achievements | Legacy Garden | Graveyard garden / garden courtyard |
| 06 | Contact | Mirror Lake | Lake bed below the cliffs |

---

## Quick start

Requirements: **Node.js 20+** (tested on Node 22) and npm.

```bash
npm install
npm run dev          # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start        # http://localhost:3000  (or: npx next start -p 3100)
npm run typecheck    # tsc --noEmit
```

---

## Deploy

The app is a standard Next.js project with no server-only dependencies and no environment variables.

- **Vercel (recommended):** import the repository, keep the defaults (`next build` / framework preset Next.js), deploy. The prerendered page is served as static HTML and the 3D assets are streamed from `public/` (about 7 MB total).
- **Any Node host / VPS:** `npm ci && npm run build && npm run start` behind a reverse proxy. The page itself is statically prerendered (`○ /`), so `next start` only needs to serve it plus the `public/` files.
- **Static export:** not configured out of the box; add `output: "export"` in `next.config.ts` if you want plain static hosting. Everything is client-side, so it should export cleanly.

---

## Controls

| Input | Action |
|-------|--------|
| `W` `A` `S` `D` / arrow keys | Move (camera-relative) |
| `Shift` | Run |
| `Space` | Jump (also stands you up if crouched) |
| `Ctrl` | Toggle crouch — duck, lean forward, move at crouch speed; Shift-run is disabled while crouched. Press `Ctrl` again (or jump) to stand |
| Click on the world | Capture the mouse (Pointer Lock) — then just move the mouse to look around; `Esc` releases the cursor. Clicking a beacon opens it instead of capturing |
| Click + drag (cursor free) | Orbit the camera without capturing the mouse (also the fallback if pointer lock is unavailable) |
| Mouse wheel | Zoom (7–26 units) |
| `E` | Interact with the nearest beacon (or click the beacon / the HUD prompt) |
| `Q` | Toggle Quick Navigation |
| `Esc` | While the mouse is captured, the browser uses the first `Esc` to release the cursor. Otherwise: close panel → close Quick Nav → resume → pause (in that order) |
| `Enter` | Start exploring from the welcome screen |
| HUD buttons | Quick Nav, Pause, minimap click (opens Quick Nav) |

Modals (info panels, Quick Nav, Pause) freeze movement, physics and animations. Only the single nearest beacon in range can be opened, so two panels can never stack.

---

## Features

### 3D world & gameplay
- **Third-person character controller** — Kenney explorer skinned with the cyborg texture, driven by a kinematic Rapier capsule and `KinematicCharacterController`: gravity, acceleration/deceleration, coyote time, jump buffering, auto-step, slope limits, ground snapping, and wall/furniture collision against a single merged trimesh collider of the building.
- **Crouch** — `Ctrl` toggles a crouch state: the character squashes toward its feet and leans forward, the camera's look-at height lowers from 4.0 to 2.7, movement slows to 3.2 units/s and running is disabled. The HUD shows a "Crouched · Ctrl to stand up" chip, the control hints change to "Stand up", and the Walk clip keeps its normal cadence at the slower speed. Crouch is intentionally a toggle (tap `Ctrl`, then move) so you never need to hold `Ctrl` + `W`, which browsers reserve for closing the tab.
- **Animations** — Idle / Walk / Run (looping, fade-in/fade-out blended by movement state) and Jump (played while airborne), driven by a single `AnimationMixer` on the visual wrapper. Clip playback speed is configurable.
- **Orbit camera** — Smooth follow camera with **pointer-lock look** (a plain click on the world captures the mouse, then moving the mouse rotates the camera without holding any button; `Esc` releases the cursor), click-drag look whenever the cursor is free, wheel zoom, pitch limits, and **ray-cast anti-clipping** against the building collider (pulls in quickly when a wall is in the way, eases back out afterwards). Opening any panel, Quick Nav or the pause menu automatically releases the captured mouse, and a rejected lock request silently falls back to drag-to-look. The title and loading screens use a slow cinematic orbit that cross-fades into the follow camera when you start.
- **Fall recovery** — Leaving the island or falling below the kill plane respawns the explorer at the Central Plaza with a toast message.
- **Landmark beacons** — Six holographic markers (glow halo, inner ring, expanding pulse ring, light pillar, floating crystal with a wire shell, and a canvas-drawn label sprite). Their colour follows the section accent, the nearest one grows and brightens, and its floating label fades out once the HUD prompt takes over.
- **Atmosphere** — Twilight gradient sky dome shader, additive sun glow, drei `Stars`, exponential fog, hemisphere light, a player-following shadow-casting key light (2048 shadow map), cool rim fill, ACES tone mapping.

### UI
- **Loading screen** — Real asset progress from Three.js `useProgress`, animated portal rings, minimum display time, status lines.
- **Welcome screen** — PORTAL branding, "Step Into My World.", Start Exploring (or `Enter`), controls card, credits, responsive down to phone widths.
- **HUD** — Brand chip, current room/section chip (updates from the zone the player is standing in), Crouched chip while ducked, "Mouse captured" chip while pointer-locked (xl screens), Quick Nav + Pause buttons, proximity prompt (`E` key, landmark name, section title), optional control hints (xl screens, labels switch between "Look · lock mouse" / "Free mouse" while captured), optional minimap with live player arrow, beacon dots and compass. On narrower screens the minimap lifts above the prompt automatically.
- **Info panels** — Right-side glass panels for About Me, Skills (26 technologies in 5 groups), Projects, Education, Achievements and Contact, each with its section accent. Esc / × / "Continue exploring" close them; Quick Nav can be opened from inside a panel.
- **Quick Navigation** — Fast travel to any landmark (teleports, lands the player and opens that section) plus a "Return to Central Plaza" button. The section whose beacon you are currently standing at is highlighted with a "Here" badge.
- **Pause / Settings** — Resume, Restart exploration, Quick navigation, Return to main screen, control reference, and settings: **Look sensitivity** slider, **Control hints** toggle, **Minimap** toggle. (No audio is implemented, so there are no audio settings.)
- **Error states** — Pre-flight WebGL check, friendly recovery overlay for missing WebGL, failed 3D asset loads / runtime errors (with Reload + link to the 2D portfolio), and mid-session `webglcontextlost`.

### Content safety
Only the content you supplied is stated as fact: **Ramdas Hembram** (name derived from the portfolio URL), **Full Stack Developer**, `ramdashembram.vercel.app`, `linkedin.com/in/dev-ramdas-`, and the 26 skills. Everything else — About personal details, projects, education, achievements, email/location — is an explicitly labelled placeholder rendered from `data/portfolio.ts`.

---

## Customising the content

Everything a visitor reads lives in **`data/portfolio.ts`**:

| Export | What it controls |
|--------|------------------|
| `profile` | Name, initials, role, tagline, welcome intro, About paragraphs, About placeholder note, portfolio + LinkedIn links, contact intro/note |
| `sectionOrder`, `sectionMeta` | Section order, titles, subtitles, accent colours, icons, eyebrow labels |
| `skillGroups` | The 26 skills grouped into 5 categories |
| `projects`, `education`, `achievements` | Card lists (`ContentEntry`: title, subtitle, description, meta, placeholder flag…). Replace the placeholder entries with real ones and set `isPlaceholder: false` |
| `contactFields` | Contact rows (Email, Location). Set `value` (and optional `href`) and `isPlaceholder: false` |
| `uiCopy` | Loading statuses, welcome copy, error copy, credits line |

**Placeholder checklist** — search `data/portfolio.ts` for `isPlaceholder: true` and the `*PlaceholderNote` strings:
1. `profile.about` / `profile.aboutPlaceholderNote` — personal story, location, interests.
2. `projects` — replace the two placeholder project cards.
3. `education` — replace the placeholder degree card.
4. `achievements` — replace the placeholder award card.
5. `contactFields` — add a real email (and optional `href`, e.g. `mailto:`) and location.
6. `profile.name` — derived from the portfolio domain; change it here if you prefer something else.

The 3D world side lives in **`data/world.ts`**:

| Export | What it controls |
|--------|------------------|
| `WORLD` | Asset URLs, spawn point, kill plane / respawn bounds, minimap image + bounds, character scale/capsule/animation speed, movement tuning (walk 6.5, run 18.5, crouch 3.2, gravity 36, jump 2.7, …), character run cadence boost (`runAnimationBoost`) and crouch pose (`crouchHeightScale`, `crouchLean`), `camera.crouchTargetHeight`, camera tuning, cinematic orbit, collider-excluded decorative nodes |
| `interactions` | One entry per section: `id`, `section`, landmark name, hint, beacon world `position`, safe `approach` position + `approachYaw`, and interaction `radius` (6–6.5). This is the room → section mapping and the proximity system configuration |
| `zones`, `WILD_ZONE` | Named areas shown in the HUD location chip. `zone-*` entries map areas of the island to a section; anything outside is "Sky Loft" |

`types/index.ts` holds the shared TypeScript types. Nothing in the components hard-codes portfolio copy.

---

## Assets & credits

These were already present in the repository and are **copied unchanged** into `public/`; no GLB geometry or materials were edited, and the originals in the project root are untouched.

| Public file | Source |
|-------------|--------|
| `public/models/skyloft.glb` | Root `the_legend_of_zelda__sky_word_sword_-_sky_loft.glb` — “The legend of zelda : sky word sword - sky loft” by **H,yoshi** on Sketchfab, **CC BY 4.0** |
| `public/models/character/character.glb`, `idle.glb`, `walk.glb`, `run.glb`, `jump.glb` | `kenney_animated-characters-protagonists/` — Kenney **Animated Characters Protagonists**, **CC0** |
| `public/models/character/skin.png` | Kenney `Skins/cyborg-feminine.png` (texture applied to the character at runtime) |
| `public/images/minimap.png` | A top-down orthographic screenshot rendered from the in-engine building (baked, see limitations) |
| `app/icon.svg` | Hand-written SVG favicon |

Attribution is also shown on the welcome screen and in `uiCopy.credits`.

> Note on the building model: the Skyloft GLB is an **exterior** floating island with no interior rooms or doorways. That is why sections are mapped to landmarks/zones on the exterior and marked with holographic beacons instead of enterable rooms.

---

## Project structure

```
app/
  layout.tsx            Fonts (Sora, Inter, JetBrains Mono), metadata, viewport
  page.tsx              Renders <PortalApp />
  globals.css           Tailwind v4 theme, glass styles, keyframes, scrollbars
  icon.svg              Favicon
components/
  PortalApp.tsx         Client shell: WebGL pre-check, context-lost capture, global shortcuts,
                        overlays, dynamic import of the canvas (ssr: false)
  ErrorBoundary.tsx     Catches canvas / asset errors → friendly error overlay
  three/
    PortalCanvas.tsx    R3F <Canvas>, Rapier <Physics paused>, Suspense preloading gate
    Building.tsx        Loads skyloft.glb, builds merged collider (minus excluded decals/foliage)
    PlayerController.tsx Character, mixer, Rapier kinematic controller, zones + proximity
    CameraRig.tsx       Cinematic orbit, follow camera, pointer-lock + drag look, zoom, collision ray-cast
    InteractionMarkers.tsx Beacons + label sprites + hover/click
    Atmosphere.tsx      Sky shader, sun sprite, stars, fog, lights
    DebugBridge.tsx     window.__PORTAL_DEBUG__ (only with ?debug=1)
  ui/
    LoadingScreen.tsx, WelcomeScreen.tsx, Hud.tsx, InfoPanel.tsx, PauseMenu.tsx,
    QuickNav.tsx, TransitionOverlay.tsx, Toast.tsx, ErrorOverlay.tsx, SectionIcon.tsx
data/
  portfolio.ts          All editable portfolio content and UI copy
  world.ts              Spawn, beacons, zones, movement/camera config, minimap config
lib/
  runtime.ts            Per-frame mutable state (player, camera, input) outside React
  utils.ts              clamp, damp, minimap projection, hex→rgb, cn
store/
  usePortalStore.ts     Zustand: phase, overlays, zone, nearest beacon, teleport/respawn
                        nonces, settings (look sensitivity, hints, minimap)
types/index.ts          Shared types
scripts/qa-*.mjs        Playwright QA scripts (see below)
public/                 Models, character, skin, minimap image
```

Runtime notes:
- **React state vs per-frame data** — Zustand only holds UI state. Position, camera and input live in `lib/runtime.ts`; the minimap arrow is moved with `requestAnimationFrame` so gameplay never re-renders React.
- **Physics pause** — Rapier's world is paused whenever the game is not in the `playing` phase or any modal is open.
- **Character rig** — the Kenney character and each animation are separate GLBs, so the mixer is built from clones of the clips on the character's skeleton; the model is scaled to 5.6 units with a capsule (radius 0.9, half-height 1.85) and a kinematic position-based body.

---

## Automated QA

The repository ships four Playwright scripts that drive the real app in headless Chrome. They use `playwright-core` with your installed Chrome (no browser download). Override the Chrome path with `CHROME_PATH` if needed.

Start the app first, then:

```bash
npm run dev                                            # or: npm run build && npm run start
npm run qa:tour       # all 6 landmarks: land, open panel, Esc, re-open with E   → qa-output/tour
npm run qa:mechanics  # movement, run, jump, crouch, camera, collision, camera clip, respawn,
                      # modals, click, quick nav, pause, settings, restart, title → qa-output/mechanics
npm run qa:errors     # failed asset, missing WebGL, context lost, loading screen → qa-output/errors
npm run qa:mobile     # phone viewport: welcome, HUD, panel, quick nav, pause      → qa-output/mobile
```

- Default target is `http://localhost:3000`; set `PORTAL_URL` to point at another port. `qa:errors` always loads the plain URL.
- `qa:tour`, `qa:mechanics` and `qa:mobile` use `?debug=1&lowfx=1`: `debug=1` exposes `window.__PORTAL_DEBUG__` (snapshot, teleport, travelTo, raycast, project, …), `lowfx=1` disables shadows/AA and lowers resolution so the software-rendered test browser runs at a usable frame rate. **Neither flag is needed for normal use**, and the debug API does not exist without `?debug=1`.
- The screenshots these scripts write (`qa-output/`) are git-ignored.

### What was actually verified

All checks below were run against a **production build** (`next build` + `next start`) in headless Chrome using software rendering (SwiftShader, no GPU):

- `npm run typecheck` and `npm run build` pass; the page is prerendered as static.
- Loading → welcome → Start Exploring works; welcome, HUD and panels render at 1440×900, 960×600 and 390×844 with no horizontal overflow and no page errors.
- Movement: walk/run speeds reach the configured 6.5 / 18.5; idle → walk → run animations switch; jump gains ≈2.4 units, plays the jump clip and lands grounded.
- Crouch: pressing `Ctrl` toggles crouch (blend reaches full crouch, HUD chip appears, camera target height 4.0 → 2.7); holding Shift+W while crouched moves at ≈3.2 units/s (Shift ignored) with the walk animation; pressing `Ctrl` again stands up, removes the chip and restores the camera target height.
- Camera: drag changes yaw and pitch, wheel zoom changes distance, and the orbit pulls in to the ray-hit distance minus padding when a wall is behind the player (8.7 → 8.1) and eases back out (15.5) after turning away.
- Pointer lock: a plain click on the world captures the mouse (`document.pointerLockElement` set, store synced), moving the mouse with no button held rotates yaw and pitch, and pressing `E` while captured opens the nearby panel and automatically releases the cursor. (See the mechanics report for whether the headless browser produced real `movementX/Y` or the test injected a `mousemove` event.)
- Wall collision: sprinting bowed into a flat tower wall stops ~0.2 units short of the ray-measured surface (9.15 travelled vs 10.24 ray hit minus 0.9 capsule radius ≈ 9.34), still grounded, no pass-through.
- Fall below the island respawns at the Central Plaza with the "drifted off the island" toast.
- All six landmarks: fast travel lands grounded inside the right zone, the correct beacon is nearest, `E` opens only that panel, `Esc` closes it, opening a panel/Quick Nav/pause freezes movement (0 units moved while open). Re-opening with `E` works at every landmark.
- Interactions: pressing `E`, clicking the floating 3D crystal, and clicking the HUD prompt each open the right panel.
- Quick Nav (`Q` and button), settings (sensitivity slider, control hints toggle, minimap toggle), Resume, Restart exploration and Return to main screen → Start Exploring again all work.
- Error states: an aborted GLB request shows the runtime error overlay and the in-app Reload recovers once the network is back; disabled WebGL shows the WebGL screen without mounting the canvas; losing the WebGL context mid-session shows the runtime error overlay.

### Not verified here / limitations

- **Real-GPU performance and frame rate were not measured.** The only browser available in this environment was software-rendered (roughly 4–14 fps depending on viewport and `lowfx`), so 60 fps on real hardware is expected but untested. The scene is ~53k triangles with 86 embedded textures, one 2048 shadow map and 86 draw calls from the building; if you need more headroom, lower `dpr` in `PortalCanvas.tsx` or drop shadows.
- **Walking routes between landmarks** (e.g. plaza → academy stairs) were not traversed on foot end-to-end; the six approach spots themselves were verified as walkable/landing spots, and collision was verified on the spawn plaza, the Makers' Plaza tower wall and the lake cliffs. Some steep or decorative edges may simply slide or drop the player, who then respawns.
- **Touch devices / phones**: there are no on-screen movement controls or analog stick; on a phone you can start exploring and watch the world and open panels via the prompt / Quick Nav, but you cannot walk. A short note is shown on the welcome screen.
- **No audio** is implemented, so the Pause menu has no audio controls.
- **No gamepad** support.
- **Settings are session-only**: look sensitivity, control hints and minimap toggles reset on page reload (not persisted to localStorage).
- **Quick Nav contents**: the fast-travel list is generated from the six `interactions` in `data/world.ts`.
- **Minimap** is a baked top-down image whose bounds are configured in `WORLD.minimap`; if you change the building model or world scale, regenerate the image and update the bounds. Beacon dots are positioned from world coordinates at runtime.
- **Browsers**: tested in Chrome only. Firefox/Safari should work (standard WebGL2 + Rapier WASM) but were not run.
- **Placeholders**: Projects, Education, Achievements, Contact email/location and personal About details are intentionally blank placeholders showing "PLACEHOLDER" badges and edit hints; they are not real data.
- **Character asset**: the Kenney GLB is a stylised low-poly explorer and was left unmodified (skinned, scaled, and textured with the supplied cyborg skin); its mesh silhouette is intentionally simple.
- **Deprecation warnings** from dependencies in the console (Three.js `Clock`, Rapier init parameters, `PCFSoftShadowMap`) are harmless and come from library internals.
