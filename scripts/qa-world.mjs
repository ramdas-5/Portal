// QA for the new PORTAL systems: character selection, NPC wandering + dialogue,
// house entry/interiors, and jump-pad launches. usage: node scripts/qa-world.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir = process.argv[2] ?? path.join("qa-output", "world");
fs.mkdirSync(outDir, { recursive: true });
const BASE = process.env.PORTAL_URL ?? "http://localhost:3000/?debug=1&lowfx=1";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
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
  page.evaluate(({ fn, args }) => window.__PORTAL_DEBUG__?.[fn](...args), { fn, args });
const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
const waitFor = async (label, fn, timeout = 90000) => {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await snap();
    if (last && fn(last)) return last;
    await page.waitForTimeout(150);
  }
  throw new Error(`Timed out waiting for: ${label} :: ${JSON.stringify(last && { phase: last.phase, player: last.player && { x: last.player.x, y: last.player.y, z: last.player.z, grounded: last.player.grounded }, activeNpc: last.activeNpcId, nearestNpc: last.nearestNpcId })}`);
};
const r = (n, d = 2) => +Number(n).toFixed(d);
const report = {};

try {
  await page.goto(BASE, { waitUntil: "load", timeout: 180000 });
  await waitFor("welcome", (s) => s.phase === "welcome", 180000);
  await page.getByRole("button", { name: /Start Exploring/i }).click();
  await waitFor("character select screen", (s) => s.phase === "select", 15000);
  await page.waitForTimeout(1800);
  await shot("01-select");
  const rosterCount = await page.getByRole("button", { name: /^Scout/ }).count().catch(() => 0);
  report.selectionOpened = { phase: (await snap()).phase, hasRosterButton: rosterCount > 0 };

  // Pick a mini character (small) and confirm.
  const miniTab = page.getByRole("button", { name: /^Mini/ });
  await miniTab.click();
  await page.waitForTimeout(500);
  const miniCard = page.getByRole("button", { name: /Unit-7|Zorg|Max/ }).first();
  await miniCard.click();
  await page.waitForTimeout(1200);
  const beforeConfirm = await snap();
  report.selectionPick = { characterId: beforeConfirm.characterId };
  await page.getByRole("button", { name: /Enter World/i }).click();
  const playing = await waitFor("playing with chosen character", (s) => s.phase === "playing" && s.player.grounded, 60000);
  report.playing = {
    phase: playing.phase,
    characterId: playing.characterId,
    characterHeight: r(playing.characterHeight),
    targetHeight: r(playing.player.targetHeight),
  };
  await page.waitForTimeout(1000);
  await shot("02-in-world");

  // Wait for nav grid + NPCs and check they move + stay separate.
  let npcs1 = null;
  let navSeen = null;
  const navStart = Date.now();
  while (Date.now() - navStart < 30000) {
    const s = await snap();
    navSeen = s.nav;
    if (s.npcs && Object.keys(s.npcs).length >= 6) { npcs1 = s.npcs; break; }
    await page.waitForTimeout(500);
  }
  report.navDebug = navSeen;
  const npcCount = npcs1 ? Object.keys(npcs1).length : 0;
  await page.waitForTimeout(6000);
  const npcs2 = (await snap()).npcs;
  let movedCount = 0;
  let minSep = Infinity;
  const ids = Object.keys(npcs2);
  for (const id of ids) {
    if (!npcs1?.[id]) continue;
    const d = Math.hypot(npcs2[id].x - npcs1[id].x, npcs2[id].z - npcs1[id].z);
    if (d > 0.6) movedCount += 1;
  }
  for (let i = 0; i < ids.length; i += 1)
    for (let j = i + 1; j < ids.length; j += 1) {
      const d = Math.hypot(npcs2[ids[i]].x - npcs2[ids[j]].x, npcs2[ids[i]].z - npcs2[ids[j]].z);
      minSep = Math.min(minSep, d);
    }
  report.npcs = { count: npcCount, movedIn6s: movedCount, minSeparation: r(minSep) };

  // Talk to an NPC: teleport near one, press E, verify dialogue opens and NPC faces player.
  if (npcCount > 0) {
    const targetId = ids[0];
    const npcPos = (await snap()).npcs[targetId];
    const px = npcPos.x + 2.0;
    const pz = npcPos.z;
    await dbg("teleport", [px, npcPos.y + 0.5, pz], 0);
    await waitFor("near NPC", (s) => s.player.grounded && s.nearestNpcId !== null, 30000);
    await page.waitForTimeout(600);
    const near = await snap();
    await page.keyboard.press("KeyE");
    const talking = await waitFor("npc dialog open", (s) => s.activeNpcId !== null, 8000);
    await page.waitForTimeout(1400);
    const talkSnap = await snap();
    await shot("03-npc-dialog");
    const npcNow = talkSnap.npcs[talking.activeNpcId];
    const faceDot = npcNow && talkSnap.player
      ? Math.sin(npcNow.facing) * (talkSnap.player.x - npcNow.x) + Math.cos(npcNow.facing) * (talkSnap.player.z - npcNow.z)
      : 0;
    const faceDist = npcNow && talkSnap.player
      ? Math.hypot(talkSnap.player.x - npcNow.x, talkSnap.player.z - npcNow.z)
      : 1;
    report.npcDialog = {
      nearestBefore: near.nearestNpcId,
      activeNpcId: talking.activeNpcId,
      facesPlayerDot: r(faceDot / (faceDist || 1), 2),
      npcStillMovingWhileTalking: npcNow && npcPos ? r(Math.hypot(npcNow.x - npcPos.x, npcNow.z - npcPos.z)) : null,
    };
    await page.keyboard.press("Escape");
    await waitFor("dialog closed", (s) => s.activeNpcId === null, 5000);
    const beforeResume = await snap();
    await page.waitForTimeout(6000);
    const afterResume = await snap();
    const npcA = beforeResume.npcs[targetId];
    const npcB = afterResume.npcs[targetId];
    report.npcDialog.resumedWalking =
      npcA && npcB ? r(Math.hypot(npcB.x - npcA.x, npcB.z - npcA.z)) : null;
  }

  // Enter the Plaza Cottage: door at world (-15, 11.74, -12.6), walk -x through it.
  await dbg("teleport", [-13.0, 12.2, -12.6], Math.PI / 2);
  await waitFor("grounded outside plaza house", (s) => s.player.grounded, 30000);
  await page.waitForTimeout(700);
  const enterStart = await snap();
  await page.keyboard.down("KeyW");
  let enteredHouse = false;
  let maxInsideDepth = -99;
  const enterT0 = Date.now();
  while (Date.now() - enterT0 < 12000) {
    const s = await snap();
    // Local coordinates of house-plaza (yaw PI/2: lx = -(z+11), lz = x+18)
    const lx = -(s.player.z + 11);
    const lz = s.player.x + 18;
    maxInsideDepth = Math.max(maxInsideDepth, Math.min(-lx + 4, lz + 3));
    if (lz < 2.6 && lz > -2.6 && Math.abs(lx) < 3) { enteredHouse = true; break; }
    await page.waitForTimeout(100);
  }
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(600);
  const inside = await snap();
  report.house = {
    entered: enteredHouse,
    start: { x: r(enterStart.player.x), y: r(enterStart.player.y), z: r(enterStart.player.z) },
    end: { x: r(inside.player.x), y: r(inside.player.y), z: r(inside.player.z) },
    yDelta: r(inside.player.y - enterStart.player.y),
    grounded: inside.player.grounded,
  };
  await shot("04-inside-house");

  // Jump pad on Makers' Plaza: pad-plaza at (-17, 11.74, -17).
  await dbg("teleport", [-17, 12.1, -17], Math.PI / 2);
  const padStart = await snap();
  let launched = false;
  let maxY = padStart.player.y;
  let sawAir = false;
  let landedOnRoof = false;
  let roofY = null;
  const padT0 = Date.now();
  let seqY = [];
  while (Date.now() - padT0 < 14000) {
    const s = await snap();
    maxY = Math.max(maxY, s.player.y);
    seqY.push(r(s.player.y, 1));
    if (!s.player.grounded) sawAir = true;
    if (s.jumpPadNonce > padStart.jumpPadNonce) launched = true;
    if (launched && sawAir && s.player.grounded) {
      roofY = s.player.y;
      landedOnRoof = s.player.y > padStart.player.y + 2.0;
      break;
    }
    await page.waitForTimeout(100);
  }
  const afterPad = await snap();
  report.jumpPad = {
    padY: r(padStart.player.y),
    launchTriggered: launched,
    sawAir,
    maxY: r(maxY),
    gained: r(maxY - padStart.player.y),
    roofY: roofY === null ? null : r(roofY),
    landedOnRoof,
    endPos: { x: r(afterPad.player.x), y: r(afterPad.player.y), z: r(afterPad.player.z) },
    ySamples: seqY.slice(0, 40),
  };
  await shot("05-rooftop");

  fs.writeFileSync(path.join(outDir, "world.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error("QA ERROR:", error.message);
  report.error = error.message;
  console.log(JSON.stringify(report, null, 2));
  await shot("zz-error").catch(() => {});
  process.exitCode = 1;
} finally {
  console.log("LOGS:", logs.slice(0, 25).join("\n"));
  await browser.close();
}
