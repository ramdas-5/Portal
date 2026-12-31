// Exercises movement, run, jump, camera look/zoom, wall collision, camera anti-clipping,
// fall respawn, modal pausing, quick nav, pause menu + settings, restart, title screen and 3D click.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir =
  process.argv[2] ?? path.join("qa-output", "mechanics");
fs.mkdirSync(outDir, { recursive: true });
const VW = Number(process.env.QA_W ?? 960);
const VH = Number(process.env.QA_H ?? 600);
const BASE = process.env.PORTAL_URL ?? "http://localhost:3000/?debug=1&lowfx=1";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--disable-gpu-sandbox",
  ],
});
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
const logs = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") {
    const text = m.text();
    if (!text.includes("ReadPixels") && !text.includes("GPU stall")) logs.push(`[${m.type()}] ${text}`);
  }
});
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));

const snap = () => page.evaluate(() => window.__PORTAL_DEBUG__?.snapshot?.());
const dbg = (fn, ...args) =>
  page.evaluate(
    ({ fn, args }) => {
      const api = window.__PORTAL_DEBUG__;
      return api ? api[fn](...args) : null;
    },
    { fn, args },
  );
const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
const waitFor = async (label, fn, timeout = 90000) => {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await snap();
    if (last && fn(last)) return last;
    await page.waitForTimeout(180);
  }
  throw new Error(`Timed out waiting for: ${label} :: ${JSON.stringify(last && { phase: last.phase, player: last.player, panel: last.activePanel, paused: last.isPaused, quick: last.isQuickNavOpen })}`);
};
// Orbit pivot height scales with the selected character (matches CameraRig).
const orbitHeight = (s) =>
  (1.95 + (1.35 - 1.95) * (s.player?.crouch ?? 0)) * ((s.characterHeight ?? 2.6) / 2.6);
const cameraSettled = (s) => {
  if (!s?.player || !s?.camera || s.viewMode !== "third") return false;
  const { yaw, pitch } = s.camera;
  const d = 15.5;
  const ex = s.player.x + Math.sin(yaw) * Math.cos(pitch) * d;
  const ey = s.player.y + orbitHeight(s) + Math.sin(pitch) * d;
  const ez = s.player.z + Math.cos(yaw) * Math.cos(pitch) * d;
  const [cx, cy, cz] = s.camera.position;
  return Math.hypot(cx - ex, cy - ey, cz - ez) < 1.2;
};
const r = (n, d = 2) => +Number(n).toFixed(d);
const p = (s) => ({ x: r(s.player.x), y: r(s.player.y), z: r(s.player.z) });

const report = {};
try {
  await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
  await waitFor("welcome", (s) => s.phase === "welcome");
  await page.getByRole("button", { name: /Start Exploring/i }).click();
  await page.getByRole("button", { name: /Enter World/i }).click();
  await waitFor("playing grounded", (s) => s.phase === "playing" && s.player.grounded);
  await waitFor("camera settled", cameraSettled, 90000);
  await page.waitForTimeout(800);

  /* ---------------- run + animation ---------------- */
  const startRun = await snap();
  let maxSpeed = 0;
  const runAnims = new Set();
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  const runStart = Date.now();
  while (Date.now() - runStart < 14000) {
    const s = await snap();
    maxSpeed = Math.max(maxSpeed, s.player.speed);
    runAnims.add(s.player.anim);
    if (Math.hypot(s.player.x - startRun.player.x, s.player.z - startRun.player.z) > 4.6) break;
    await page.waitForTimeout(80);
  }
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ShiftLeft");
  await page.waitForTimeout(1200);
  const afterRun = await snap();
  report.run = {
    from: p(startRun),
    to: p(afterRun),
    distance: r(Math.hypot(afterRun.player.x - startRun.player.x, afterRun.player.z - startRun.player.z)),
    maxSpeed: r(maxSpeed),
    animsSeen: [...runAnims],
    finalAnim: afterRun.player.anim,
    finalSpeed: r(afterRun.player.speed),
    expectedWalk: 6.5,
    expectedRun: 18.5,
  };
  await shot("01-after-run");

  /* ---------------- jump ---------------- */
  const jumpBefore = await snap();
  let maxY = jumpBefore.player.y;
  let sawAir = false;
  let sawJumpAnim = false;
  await page.keyboard.press("Space");
  const jumpStart = Date.now();
  while (Date.now() - jumpStart < 12000) {
    const s = await snap();
    maxY = Math.max(maxY, s.player.y);
    if (!s.player.grounded) sawAir = true;
    if (s.player.anim === "jump") sawJumpAnim = true;
    if (sawAir && s.player.grounded && s.player.anim !== "jump") break;
    await page.waitForTimeout(40);
  }
  const afterJump = await snap();
  report.jump = {
    startY: r(jumpBefore.player.y),
    maxY: r(maxY),
    gained: r(maxY - jumpBefore.player.y),
    landedY: r(afterJump.player.y),
    sawAir,
    sawJumpAnim,
    landedGrounded: afterJump.player.grounded,
  };

  /* ---------------- crouch (Ctrl toggle) ---------------- */
  const crouchBefore = await snap();
  await page.keyboard.press("ControlLeft");
  const crouched = await waitFor(
    "crouch engaged",
    (s) => s.isCrouching && s.player.crouch > 0.9,
    8000,
  );
  const crouchChipVisible = await page
    .getByText("Crouched", { exact: true })
    .first()
    .isVisible()
    .catch(() => false);
  await page.waitForTimeout(700);
  const crouchView = await snap();
  const crouchStartPos = p(crouchView);
  let crouchMaxSpeed = 0;
  const crouchAnims = new Set();
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  const crouchMoveStart = Date.now();
  while (Date.now() - crouchMoveStart < 9000) {
    const s = await snap();
    crouchMaxSpeed = Math.max(crouchMaxSpeed, s.player.speed);
    crouchAnims.add(s.player.anim);
    if (Math.hypot(s.player.x - crouchView.player.x, s.player.z - crouchView.player.z) > 2.2) break;
    await page.waitForTimeout(80);
  }
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ShiftLeft");
  await page.waitForTimeout(1200);
  const crouchMoved = await snap();
  await shot("01b-crouched");
  await page.keyboard.press("ControlLeft");
  const stood = await waitFor(
    "crouch released",
    (s) => !s.isCrouching && s.player.crouch < 0.05,
    8000,
  );
  await page.waitForTimeout(600);
  const stoodSnap = await snap();
  const crouchChipGone = !(await page
    .getByText("Crouched", { exact: true })
    .first()
    .isVisible()
    .catch(() => false));
  report.crouch = {
    engagedByCtrl: crouched.isCrouching,
    blend: r(crouched.player.crouch),
    targetHeight: r(crouchView.player.targetHeight),
    standingTargetHeight: r(crouchBefore.player.targetHeight),
    chipVisible: crouchChipVisible,
    from: crouchStartPos,
    to: p(crouchMoved),
    moved: r(Math.hypot(crouchMoved.player.x - crouchView.player.x, crouchMoved.player.z - crouchView.player.z)),
    maxSpeed: r(crouchMaxSpeed),
    expectedCrouchSpeed: 3.2,
    shiftIgnored: crouchMaxSpeed <= 3.4,
    animsSeen: [...crouchAnims],
    releasedByCtrl: !stood.isCrouching,
    restoredTargetHeight: r(stoodSnap.player.targetHeight),
    chipGoneAfterStand: crouchChipGone,
  };

  /* ---------------- mouse look + wheel zoom ---------------- */
  const camBefore = await snap();
  await page.mouse.move(470, 200);
  await page.mouse.down();
  await page.mouse.move(570, 230, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const camAfterDrag = await snap();
  await page.mouse.move(470, 200);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(900);
  const camAfterWheel = await snap();
  report.camera = {
    yawBefore: r(camBefore.camera.yaw, 3),
    yawAfterDrag: r(camAfterDrag.camera.yaw, 3),
    yawDelta: r(camAfterDrag.camera.yaw - camBefore.camera.yaw, 3),
    pitchBefore: r(camBefore.camera.pitch, 3),
    pitchAfterDrag: r(camAfterDrag.camera.pitch, 3),
    pitchDelta: r(camAfterDrag.camera.pitch - camBefore.camera.pitch, 3),
    distTargetBefore: r(camBefore.camera.targetDistance),
    distTargetAfterWheel: r(camAfterWheel.camera.targetDistance),
    distAfterWheel: r(camAfterWheel.camera.distance),
    draggingActive: camAfterWheel.keys?.length ?? null,
  };

  /* ---------------- view modes: third ⇄ first ⇄ second (V key + HUD buttons) ---------------- */
  // Free the mouse first, as a player does with Esc, so drag-to-look is exercised.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(250);
  await dbg("setViewMode", "third");
  await dbg("setCamera", camBefore.camera.yaw, 0.32, 15.5);
  await page.waitForTimeout(1300);
  const orbTarget = (s) => [s.player.x, s.player.y + orbitHeight(s), s.player.z];
  const thirdSnap = await snap();
  const t3 = orbTarget(thirdSnap);
  const thirdAhead =
    (thirdSnap.camera.position[0] - t3[0]) * -Math.sin(thirdSnap.camera.yaw) +
    (thirdSnap.camera.position[2] - t3[2]) * -Math.cos(thirdSnap.camera.yaw);
  report.views = {
    third: {
      mode: thirdSnap.view.mode,
      characterVisible: thirdSnap.view.characterVisible,
      offset: r(thirdSnap.camera.offsetDistance),
      behindExplorer: thirdAhead < 0,
    },
  };
  await shot("03-view-third");

  // V → first person: camera sits at the explorer's eyes, model hidden, view looks forward.
  await page.keyboard.press("KeyV");
  const firstSnap = await waitFor(
    "first-person view at the eyes",
    (s) => {
      if (s.viewMode !== "first") return false;
      const ex = s.player.x;
      const ey = s.player.y + s.view.eyeHeight;
      const ez = s.player.z;
      return (
        Math.hypot(
          s.camera.position[0] - ex,
          s.camera.position[1] - ey,
          s.camera.position[2] - ez,
        ) < 0.35
      );
    },
    15000,
  ).catch(() => null);
  if (firstSnap) {
    const fp = firstSnap.camera.pitch;
    const expectedDir = [
      -Math.sin(firstSnap.camera.yaw) * Math.cos(fp),
      -Math.sin(fp),
      -Math.cos(firstSnap.camera.yaw) * Math.cos(fp),
    ];
    const dirDot =
      expectedDir[0] * firstSnap.camera.direction[0] +
      expectedDir[1] * firstSnap.camera.direction[1] +
      expectedDir[2] * firstSnap.camera.direction[2];
    const eyeLagNow = Math.hypot(
      firstSnap.camera.position[0] - firstSnap.player.x,
      firstSnap.camera.position[1] - (firstSnap.player.y + firstSnap.view.eyeHeight),
      firstSnap.camera.position[2] - firstSnap.player.z,
    );
    report.views.first = {
      mode: firstSnap.view.mode,
      characterVisible: firstSnap.view.characterVisible,
      atEyes: eyeLagNow < 0.35,
      eyeHeight: r(firstSnap.view.eyeHeight),
      lookDirMatchesForward: dirDot > 0.999,
    };
    await shot("03-view-first");

    // First-person mouse convention: dragging up looks UP (pitch decreases).
    const fpBefore = await snap();
    await page.mouse.move(470, 320);
    await page.mouse.down();
    await page.mouse.move(515, 255, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(450);
    const fpAfterDrag = await snap();
    report.views.first.looksUpOnMouseUp = fpAfterDrag.camera.pitch < fpBefore.camera.pitch - 0.05;
    report.views.first.pitchDelta = r(fpAfterDrag.camera.pitch - fpBefore.camera.pitch, 3);
    report.views.first.yawDelta = r(fpAfterDrag.camera.yaw - fpBefore.camera.yaw, 3);

    // Walking in first person carries the eye with the explorer (no follow lag).
    const fpWalkBefore = await snap();
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(800);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(500);
    const fpWalkAfter = await snap();
    const eyeLagWalk = Math.hypot(
      fpWalkAfter.camera.position[0] - fpWalkAfter.player.x,
      fpWalkAfter.camera.position[1] - (fpWalkAfter.player.y + fpWalkAfter.view.eyeHeight),
      fpWalkAfter.camera.position[2] - fpWalkAfter.player.z,
    );
    report.views.first.walked = r(
      Math.hypot(fpWalkAfter.player.x - fpWalkBefore.player.x, fpWalkAfter.player.z - fpWalkBefore.player.z),
    );
    report.views.first.eyeTracksWhileWalking = eyeLagWalk < 0.35;
  } else {
    report.views.first = { mode: null };
  }

  // V → second person: camera sits in FRONT of the explorer and looks back at them.
  await page.keyboard.press("KeyV");
  const secondSnap = await waitFor(
    "second-person view facing the explorer",
    (s) => {
      if (s.viewMode !== "second") return false;
      const t = orbTarget(s);
      const ox = s.camera.position[0] - t[0];
      const oz = s.camera.position[2] - t[2];
      const ahead = ox * -Math.sin(s.camera.yaw) + oz * -Math.cos(s.camera.yaw);
      const tx = t[0] - s.camera.position[0];
      const ty = t[1] - s.camera.position[1];
      const tz = t[2] - s.camera.position[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      const dot =
        (tx / tl) * s.camera.direction[0] +
        (ty / tl) * s.camera.direction[1] +
        (tz / tl) * s.camera.direction[2];
      return ahead > 1.0 && Math.hypot(ox, oz) > 1.0 && dot > 0.99;
    },
    15000,
  ).catch(() => null);
  if (secondSnap) {
    await page.waitForTimeout(600);
    const s2 = await snap();
    const t2 = orbTarget(s2);
    const sp = s2.camera.pitch;
    const rayDir2 = [
      -Math.sin(s2.camera.yaw) * Math.cos(sp),
      Math.sin(sp),
      -Math.cos(s2.camera.yaw) * Math.cos(sp),
    ];
    const hit2 = await dbg("raycast", t2, rayDir2, 15.5);
    const expected2 = typeof hit2 === "number" ? Math.max(1.6, hit2 - 0.6) : 15.5;
    const ox = s2.camera.position[0] - t2[0];
    const oz = s2.camera.position[2] - t2[2];
    const ahead = ox * -Math.sin(s2.camera.yaw) + oz * -Math.cos(s2.camera.yaw);
    report.views.second = {
      mode: s2.view.mode,
      characterVisible: s2.view.characterVisible,
      offset: r(s2.camera.offsetDistance),
      expectedOffset: r(expected2),
      inFrontOfExplorer: ahead > 1.0,
      facesExplorer: true,
    };
    await shot("03-view-second");
  } else {
    report.views.second = { mode: null };
  }

  // V → back to third person; then exercise the HUD view buttons.
  await page.keyboard.press("KeyV");
  const thirdAgain = await waitFor(
    "third-person view restored",
    (s) => {
      if (s.viewMode !== "third") return false;
      const t = orbTarget(s);
      const ahead =
        (s.camera.position[0] - t[0]) * -Math.sin(s.camera.yaw) +
        (s.camera.position[2] - t[2]) * -Math.cos(s.camera.yaw);
      return ahead < -1.0 && s.camera.offsetDistance > 1.5;
    },
    15000,
  ).catch(() => null);
  report.views.vCycleReturnsToThird = Boolean(thirdAgain);
  // Release the captured pointer so the HUD buttons can receive the click.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(250);
  await page.getByRole("button", { name: "First-person view" }).click();
  const firstByButton = await waitFor("first person via HUD button", (s) => s.viewMode === "first", 5000).catch(() => null);
  report.views.hudButtonFirst = firstByButton?.viewMode ?? null;
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(250);
  await page.getByRole("button", { name: "Third-person view" }).click();
  const thirdByButton = await waitFor("third person via HUD button", (s) => s.viewMode === "third", 5000).catch(() => null);
  report.views.hudButtonThird = thirdByButton?.viewMode ?? null;
  report.views.thirdAgainMode = thirdByButton?.view.mode ?? null;

  /* ---------------- pointer lock: click captures the mouse; moving looks, no drag needed ---------------- */
  await page.mouse.click(120, 380); // empty world, away from beacons and HUD
  const lockedSnap = await waitFor(
    "pointer lock engaged",
    (s) => s.pointerLocked === true && s.pointerLockedStore === true,
    6000,
  ).catch(() => null);
  report.pointerLock = {
    engagedByClick: Boolean(lockedSnap),
    storeSynced: lockedSnap ? lockedSnap.pointerLockedStore === true : false,
  };
  if (lockedSnap) {
    await page.waitForTimeout(300);
    const beforeMove = await snap();
    await page.mouse.move(210, 420, { steps: 6 }); // mouse only — no button held
    await page.waitForTimeout(400);
    let afterMove = await snap();
    let moveSource = "real-mouse";
    if (
      Math.abs(afterMove.camera.yaw - beforeMove.camera.yaw) < 1e-4 &&
      Math.abs(afterMove.camera.pitch - beforeMove.camera.pitch) < 1e-4
    ) {
      // Headless CDP pointer lock may not synthesise movementX/Y; inject a real mouse-move event.
      moveSource = "synthetic-mousemove";
      await page.evaluate(() => {
        document.dispatchEvent(
          new MouseEvent("mousemove", { movementX: 80, movementY: 24, bubbles: true }),
        );
      });
      await page.waitForTimeout(300);
      afterMove = await snap();
    }
    report.pointerLock.moveSource = moveSource;
    report.pointerLock.yawDelta = r(afterMove.camera.yaw - beforeMove.camera.yaw, 3);
    report.pointerLock.pitchDelta = r(afterMove.camera.pitch - beforeMove.camera.pitch, 3);
    report.pointerLock.rotatesWithoutButton = Math.abs(afterMove.camera.yaw - beforeMove.camera.yaw) > 0.05;
    await shot("00-pointer-locked");

    // Pressing E while captured opens the nearest panel — which frees the mouse for the UI.
    // Move to the About beacon while captured so E has something to open.
    await dbg("travelTo", "about", false);
    await waitFor(
      "near about while locked",
      (s) => s.player.grounded && s.nearestInteractionId === "landmark-about",
      30000,
    );
    await page.waitForTimeout(500);
    const nearBeforeE = (await snap()).nearestInteractionId;
    await page.keyboard.press("KeyE");
    const openedFromLock = await waitFor(
      "panel open + pointer released",
      (s) => s.activePanel !== null && s.pointerLocked === false && s.pointerLockedStore === false,
      6000,
    ).catch(() => null);
    report.pointerLock.nearestBeforeE = nearBeforeE;
    report.pointerLock.panelOpenedWhileLocked = openedFromLock?.activePanel ?? null;
    report.pointerLock.releasedOnPanelOpen = Boolean(openedFromLock);
    if (openedFromLock) {
      // Closing the panel with a click ("Continue exploring") hands the capture straight back.
      await page.getByRole("button", { name: /Continue exploring/i }).click();
      const relocked = await waitFor(
        "panel closed + mouse recaptured",
        (s) =>
          s.activePanel === null &&
          s.pointerLocked === true &&
          s.pointerLockedStore === true &&
          s.pointerLockPending === false,
        6000,
      ).catch(() => null);
      report.pointerLock.relockedAfterContinueClick = Boolean(relocked);
      if (relocked) {
        // No button held: moving still turns the view right after the panel closes.
        const preLook = await snap();
        await page.mouse.move(270, 400, { steps: 5 });
        await page.waitForTimeout(350);
        const postLook = await snap();
        report.pointerLock.lookWorksAfterRelock =
          Math.abs(postLook.camera.yaw - preLook.camera.yaw) > 0.02;
      }

      // Same E → panel loop, but closed with Esc (after any transient activation has expired).
      await page.waitForTimeout(5200);
      await page.keyboard.press("KeyE");
      const reopened = await waitFor(
        "panel reopened while locked",
        (s) => s.activePanel !== null && s.pointerLocked === false,
        6000,
      ).catch(() => null);
      report.pointerLock.reopenedWhileLocked = Boolean(reopened);
      await page.keyboard.press("Escape");
      const closedByEsc = await waitFor("panel closed by Esc", (s) => s.activePanel === null, 4000).catch(() => null);
      await page.waitForTimeout(900);
      const afterEscClose = await snap();
      report.pointerLock.closedByEsc = Boolean(closedByEsc);
      report.pointerLock.escCloseRelocked = afterEscClose.pointerLocked === true;
      report.pointerLock.escClosePending = afterEscClose.pointerLockPending === true;
      await shot("00b-after-esc-close");
      report.pointerLock.recaptureHintAfterEsc = afterEscClose.pointerLocked
        ? null
        : await page
            .getByRole("status")
            .filter({ hasText: /recapture/i })
            .isVisible()
            .catch(() => false);
      if (!afterEscClose.pointerLocked) {
        // One click on the world hands the capture back.
        await page.mouse.click(120, 380);
        const recaptured = await waitFor(
          "recaptured by click",
          (s) => s.pointerLocked === true && s.pointerLockPending === false,
          6000,
        ).catch(() => null);
        report.pointerLock.recapturedByClickAfterEsc = Boolean(recaptured);
      } else {
        report.pointerLock.recapturedByClickAfterEsc = "not-needed";
      }
    }
    // Free the cursor for the remaining pointer-driven tests (beacon click, prompt, menus).
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    const freed = await waitFor(
      "pointer released for remaining tests",
      (s) => s.pointerLocked === false && s.pointerLockedStore === false && s.pointerLockPending === false,
      6000,
    ).catch(() => null);
    report.pointerLock.releasedForMouseTests = Boolean(freed);
  }
  // Back to the About beacon (first-person walking moved the explorer out of its radius)
  // so E has something to open while the mouse is captured.
  await dbg("setViewMode", "third");
  await dbg("travelTo", "about", false);
  await waitFor(
    "back near the About beacon for pointer-lock test",
    (s) => s.player.grounded && s.nearestInteractionId === "landmark-about" && s.viewMode === "third",
    30000,
  );
  await waitFor("camera settled near About", cameraSettled, 60000);
  await page.waitForTimeout(600);

  /* ---------------- wall collision: sprint bow-on into a flat wall on Makers' Plaza ---------------- */
  // A 360° ray scan at (14, 50) found a flat, radially facing wall ~10.3 units away at bearing 30–40°.
  const wallAngle = (35 * Math.PI) / 180;
  const wallDir = [Math.cos(wallAngle), 0, Math.sin(wallAngle)];
  const faceYaw = Math.atan2(-wallDir[0], -wallDir[2]); // forward = (-sin yaw, -cos yaw) = wallDir
  await dbg("teleport", [14, 0.5, 50], faceYaw);
  await waitFor("grounded at wall test spot", (s) => s.player.grounded, 30000);
  await waitFor("camera settled at wall test spot", cameraSettled, 60000);
  await page.waitForTimeout(600);
  const wallBefore = await snap();
  const origin = { x: wallBefore.player.x, z: wallBefore.player.z };
  const wallHit = await dbg("raycast", [origin.x, wallBefore.player.y + 2.7, origin.z], wallDir, 16);
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  let stableSince = 0;
  let blocked = false;
  const collStart = Date.now();
  while (Date.now() - collStart < 22000) {
    const s = await snap();
    const moved = Math.hypot(s.player.x - origin.x, s.player.z - origin.z);
    // 0.6 rather than 0.3: pushing hard into a wall shows a ~0.32 residual stick-slip speed.
    if (moved > 1.0 && s.player.speed < 0.6) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince > 800) {
        blocked = true;
        break;
      }
    } else {
      stableSince = 0;
    }
    await page.waitForTimeout(90);
  }
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ShiftLeft");
  await page.waitForTimeout(700);
  const wallAfter = await snap();
  const dx = wallAfter.player.x - origin.x;
  const dz = wallAfter.player.z - origin.z;
  const aligned = dx * wallDir[0] + dz * wallDir[2];
  const lateral = dx * -wallDir[2] + dz * wallDir[0];
  report.collision = {
    origin: { x: r(origin.x), z: r(origin.z) },
    facingYaw: r(faceYaw, 3),
    rayHitDistance: typeof wallHit === "number" ? r(wallHit) : wallHit,
    final: p(wallAfter),
    alignedTravel: r(aligned),
    lateralSlide: r(lateral),
    stoppedHoldingForward: blocked,
    blockedBeforeWall: typeof wallHit === "number" ? aligned < wallHit - 0.4 : null,
    expectedStop: typeof wallHit === "number" ? r(wallHit - 0.9) : null,
    groundedAtEnd: wallAfter.player.grounded,
  };
  await shot("02-collision");
  console.log("COLLISION:", JSON.stringify(report.collision));

  /* ---------------- fall off island → respawn + toast ---------------- */
  const beforeFall = await snap();
  await dbg("dropPlayer");
  const respawned = await waitFor("respawn teleport", (s) => s.respawnNonce === beforeFall.respawnNonce + 1, 20000);
  await waitFor("respawn grounded", (s) => s.player.grounded && Math.abs(s.player.z + 8) < 1, 30000);
  const afterFall = await snap();
  const toastVisible = await page.getByRole("status").filter({ hasText: /drifted off the island/i }).isVisible().catch(() => false);
  report.respawn = {
    respawnNonceBefore: beforeFall.respawnNonce,
    respawnNonceAfter: respawned.respawnNonce,
    position: p(afterFall),
    grounded: afterFall.player.grounded,
    toastVisible,
    zone: afterFall.zoneId,
  };
  await shot("04-respawn-toast");
  await page.waitForTimeout(600);

  /* ---------------- panel pauses movement + E to open ---------------- */
  await dbg("travelTo", "about", false);
  await waitFor(
    "back at about",
    (s) =>
      s.player.grounded &&
      Math.hypot(s.player.x + 9.5, s.player.z + 9.2) < 0.8 &&
      s.nearestInteractionId === "landmark-about",
    30000,
  );
  await waitFor("camera settled", cameraSettled, 60000);
  await page.waitForTimeout(3000);
  const beforePanel = await snap();
  await page.keyboard.press("KeyE");
  await waitFor("about panel via E", (s) => s.activePanel === "about", 8000);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1400);
  await page.keyboard.up("KeyW");
  const inPanel = await snap();
  report.modalPause = {
    panelOpen: inPanel.activePanel,
    movedWhilePanelOpen: r(Math.hypot(inPanel.player.x - beforePanel.player.x, inPanel.player.z - beforePanel.player.z)),
  };
  await page.keyboard.press("Escape");
  await waitFor("panel closed by Esc", (s) => s.activePanel === null, 4000);
  report.modalPause.closedByEsc = true;

  /* ---------------- 3D beacon click ---------------- */
  // Closing a panel can recapture the mouse; free it so mouse clicks hit the world/UI.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(400);
  await page.waitForTimeout(2500);
  // crystal floats at y ≈ position.y + 3.9 (+ small bob); project it and click.
  const crystal = await dbg("project", [-11.5, 11.78 + 4.65, -12.5]);
  report.beaconClick = { projected: crystal && { x: r(crystal.x, 1), y: r(crystal.y, 1), inView: crystal.inView } };
  if (crystal?.inView) {
    await page.mouse.click(Math.round(crystal.x), Math.round(crystal.y));
    const opened = await waitFor("beacon click opens panel", (s) => s.activePanel !== null, 5000).catch(() => null);
    report.beaconClick.openedPanel = opened?.activePanel ?? null;
    if (opened) {
      await shot("05-beacon-click-panel");
      await page.keyboard.press("Escape");
      await waitFor("panel closed", (s) => s.activePanel === null, 4000);
      // Closing a panel can recapture the mouse; free it for the prompt click.
      await page.evaluate(() => document.exitPointerLock());
      await page.waitForTimeout(300);
    }
  }

  /* ---------------- prompt click ---------------- */
  await page.waitForTimeout(1200);
  const promptButton = page.getByRole("button", { name: /Open About Me/i });
  if (await promptButton.isVisible().catch(() => false)) {
    await promptButton.click();
    const opened = await waitFor("prompt click opens panel", (s) => s.activePanel === "about", 5000).catch(() => null);
    report.promptClick = { openedPanel: opened?.activePanel ?? null };
    await page.keyboard.press("Escape");
    await waitFor("panel closed", (s) => s.activePanel === null, 4000);
  } else {
    report.promptClick = { openedPanel: null, note: "prompt not visible" };
  }

  /* ---------------- Quick Nav ---------------- */
  await page.waitForTimeout(800);
  const pQuick = await snap();
  await page.keyboard.press("KeyQ");
  await waitFor("quick nav open via Q", (s) => s.isQuickNavOpen, 4000);
  await page.waitForTimeout(500);
  await shot("06-quicknav");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1000);
  await page.keyboard.up("KeyW");
  const quickSnap = await snap();
  report.quickNav = {
    openedByQ: quickSnap.isQuickNavOpen,
    movedWhileOpen: r(Math.hypot(quickSnap.player.x - pQuick.player.x, quickSnap.player.z - pQuick.player.z)),
  };
  const skillsCard = page.getByRole("dialog").getByRole("button").filter({ hasText: "Artisan's Terrace" });
  await skillsCard.click();
  const travelled = await waitFor("travel to skills from quicknav", (s) => s.activePanel === "skills" && !s.isQuickNavOpen, 6000);
  report.quickNav.travelled = { panel: travelled.activePanel, nearest: travelled.nearestInteractionId, zone: travelled.zoneId, target: p(travelled) };
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await waitFor("panel closed", (s) => s.activePanel === null, 4000);
  await waitFor("grounded at skills", (s) => s.player.grounded, 20000);
  await waitFor("camera settled at skills", cameraSettled, 60000);
  await page.waitForTimeout(600);
  const atSkills = await snap();
  report.quickNav.landed = { ...p(atSkills), grounded: atSkills.player.grounded, nearest: atSkills.nearestInteractionId, zone: atSkills.zoneId };

  /* ---------------- camera anti-clipping around the terrace ---------------- */
  const clipPitch = 0.32;
  const clipScan = [];
  for (let i = 0; i < 36; i += 1) {
    const yaw = (i / 36) * Math.PI * 2;
    const dir = [
      Math.sin(yaw) * Math.cos(clipPitch),
      Math.sin(clipPitch),
      Math.cos(yaw) * Math.cos(clipPitch),
    ];
    const t = await dbg("raycast", [atSkills.player.x, atSkills.player.y + 4.0, atSkills.player.z], dir, 15.5);
    if (typeof t === "number") clipScan.push({ yaw: r(yaw, 3), t: r(t) });
  }
  const clipPick = clipScan
    .filter((h) => h.t > 1.8 && h.t < 12)
    .sort((a, b) => a.t - b.t)[0] ?? clipScan[0] ?? null;
  report.cameraClip = { scan: clipScan.slice(0, 10), pick: clipPick };
  if (clipPick) {
    await dbg("setCamera", clipPick.yaw, clipPitch, 15.5);
    await page.waitForTimeout(3500);
    const clipped = await snap();
    const expected = Math.max(1.6, clipPick.t - 0.6);
    report.cameraClip.targetDistance = r(clipped.camera.targetDistance);
    report.cameraClip.actualOffset = r(clipped.camera.offsetDistance);
    report.cameraClip.expectedOffset = r(expected);
    report.cameraClip.cameraClamped = clipped.camera.offsetDistance < clipPick.t - 0.2;
    report.cameraClip.pullInMatchesRay = Math.abs(clipped.camera.offsetDistance - expected) < 0.6;
    report.cameraClip.cameraPos = clipped.camera.position.map((n) => r(n, 1));
    await shot("02b-camera-clipped");
    await dbg("setCamera", clipPick.yaw + Math.PI, clipPitch, 15.5);
    await page.waitForTimeout(6000);
    const expanded = await snap();
    report.cameraClip.afterTurnAway = r(expanded.camera.offsetDistance);
    report.cameraClip.recovered = expanded.camera.offsetDistance > clipped.camera.offsetDistance + 2;
    await dbg("setCamera", atSkills.camera.yaw, clipPitch, 15.5);
    await page.waitForTimeout(2500);
  }

  /* ---------------- Pause menu + settings ---------------- */
  await page.keyboard.press("Escape");
  await waitFor("paused", (s) => s.isPaused, 4000);
  await page.waitForTimeout(500);
  await shot("07-pause");
  const pPause = await snap();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1000);
  await page.keyboard.up("KeyW");
  const pausedSnap = await snap();
  report.pause = {
    paused: pausedSnap.isPaused,
    movedWhilePaused: r(Math.hypot(pausedSnap.player.x - pPause.player.x, pausedSnap.player.z - pPause.player.z)),
  };

  // settings: minimap toggle
  const minimapBefore = await page.locator('img[alt="Top-down map of the floating island"]').count();
  await page.getByRole("switch", { name: /Minimap/i }).click();
  await page.waitForTimeout(300);
  const minimapOff = await page.locator('img[alt="Top-down map of the floating island"]').count();
  await page.getByRole("switch", { name: /Minimap/i }).click();
  await page.waitForTimeout(300);
  const minimapOn = await page.locator('img[alt="Top-down map of the floating island"]').count();
  // settings: control hints toggle
  await page.getByRole("switch", { name: /Control hints/i }).click();
  await page.waitForTimeout(200);
  const hintsOff = (await snap()).settings.showControlHints;
  await page.getByRole("switch", { name: /Control hints/i }).click();
  // settings: sensitivity slider
  await page.locator("#look-sensitivity").evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, "1.5");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(300);
  const sensVal = (await snap()).settings.lookSensitivity;
  await page.locator("#look-sensitivity").evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, "1");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  report.settings = { minimapBefore, minimapOff, minimapOn, hintsOff, sensVal };

  // resume via button
  await page.getByRole("button", { name: /Back to the island/i }).click();
  await waitFor("resumed", (s) => !s.isPaused, 4000);
  await page.waitForTimeout(500);
  const afterResume = await snap();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(600);
  const movedAfterResume = await snap();
  report.pause.resumed = !afterResume.isPaused;
  report.pause.movedAfterResume = r(Math.hypot(movedAfterResume.player.x - afterResume.player.x, movedAfterResume.player.z - afterResume.player.z));

  /* ---------------- restart exploration from pause ---------------- */
  await page.keyboard.press("Escape");
  await waitFor("paused again", (s) => s.isPaused, 4000);
  await page.getByRole("button", { name: /Restart exploration/i }).click();
  const restarted = await waitFor("restarted", (s) => !s.isPaused && s.activePanel === null && Math.abs(s.player.z + 8) < 1, 8000);
  await waitFor("grounded after restart", (s) => s.player.grounded, 20000);
  await waitFor("camera settled after restart", cameraSettled, 60000);
  await page.waitForTimeout(600);
  const restartSnap = await snap();
  report.restart = { phase: restarted.phase, paused: restartSnap.isPaused, position: p(restartSnap), grounded: restartSnap.player.grounded, zone: restartSnap.zoneId };
  await shot("08-restarted");

  /* ---------------- return to main screen ---------------- */
  await page.keyboard.press("Escape");
  await waitFor("paused for title", (s) => s.isPaused, 4000);
  await page.getByRole("button", { name: /Return to main screen/i }).click();
  const title = await waitFor("title screen", (s) => s.phase === "welcome", 6000);
  await page.waitForTimeout(1800);
  await shot("09-title-again");
  report.returnToTitle = { phase: title.phase, paused: title.isPaused, activePanel: title.activePanel };
  await page.getByRole("button", { name: /Start Exploring/i }).click();
  await page.getByRole("button", { name: /Enter World/i }).click();
  await waitFor("playing again", (s) => s.phase === "playing" && s.player.grounded, 20000);
  report.returnToTitle.restarted = true;

  fs.writeFileSync(path.join(outDir, "mechanics.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error("MECH ERROR:", error.message);
  report.error = error.message;
  console.log(JSON.stringify(report, null, 2));
  await shot("zz-error");
  process.exitCode = 1;
} finally {
  console.log("LOGS:", logs.slice(0, 20).join("\n"));
  await browser.close();
}
