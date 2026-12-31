// Visits every landmark via fast travel, verifies landing + interaction, captures screenshots.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir =
  process.argv[2] ?? path.join("qa-output", "tour");
fs.mkdirSync(outDir, { recursive: true });
const VW = Number(process.env.QA_W ?? 1440);
const VH = Number(process.env.QA_H ?? 900);
const BASE = process.env.PORTAL_URL ?? "http://localhost:3000/?debug=1&lowfx=1";
const SECTIONS = ["about", "skills", "projects", "education", "achievements", "contact"];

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
const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
const waitFor = async (label, fn, timeout = 90000) => {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await snap();
    if (last && fn(last)) return last;
    await page.waitForTimeout(200);
  }
  throw new Error(`Timed out waiting for: ${label} :: ${JSON.stringify(last && { phase: last.phase, player: last.player, nearest: last.nearestInteractionId, panel: last.activePanel })}`);
};
const pick = (s) => ({
  x: +s.player.x.toFixed(2),
  y: +s.player.y.toFixed(2),
  z: +s.player.z.toFixed(2),
  grounded: s.player.grounded,
  nearest: s.nearestInteractionId,
  zone: s.zoneId,
  panel: s.activePanel,
});

const cameraSettled = (s) => {
  if (!s?.player || !s?.camera) return false;
  const { yaw, pitch } = s.camera;
  const d = 15.5;
  const ex = s.player.x + Math.sin(yaw) * Math.cos(pitch) * d;
  const ey = s.player.y + 4.0 + Math.sin(pitch) * d;
  const ez = s.player.z + Math.cos(yaw) * Math.cos(pitch) * d;
  const [cx, cy, cz] = s.camera.position;
  return Math.hypot(cx - ex, cy - ey, cz - ez) < 1.2;
};

const report = {};
try {
  await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
  await waitFor("welcome", (s) => s.phase === "welcome");
  await shot("00-welcome");
  await page.getByRole("button", { name: /Start Exploring/i }).click();
  await page.getByRole("button", { name: /Enter World/i }).click();
  await waitFor("playing + grounded", (s) => s.phase === "playing" && s.player.grounded);
  await waitFor("camera settled", cameraSettled, 90000);
  await page.waitForTimeout(1200);
  await shot("01-spawn");
  report.spawn = pick(await snap());

  for (const section of SECTIONS) {
    report[section] = {};
    await page.evaluate((sec) => window.__PORTAL_DEBUG__.travelTo(sec, true), section);
    const opened = await waitFor(`panel ${section}`, (s) => s.activePanel === section, 30000);
    await page.waitForTimeout(1400);
    await shot(`${section}-panel`);
    report[section].onPanel = pick(opened);

    await page.keyboard.press("Escape");
    await waitFor("panel closed", (s) => s.activePanel === null);
    const grounded = await waitFor(`grounded at ${section}`, (s) => s.player.grounded, 40000);
    await waitFor("camera settled", cameraSettled, 90000);
    await page.waitForTimeout(900);
    const after = await snap();
    report[section].afterClose = pick(after);
    report[section].deltas = after.interactions
      .filter((i) => i.section === section)
      .map((i) => ({ dist: +i.distance.toFixed(2), dy: +i.dy.toFixed(2), approachDist: +i.approachDistance.toFixed(2) }));
    await shot(`${section}-scene`);

    // Re-open with E to confirm proximity interaction works at the landed spot.
    await page.keyboard.press("KeyE");
    const reopened = await waitFor(`E reopens ${section}`, (s) => s.activePanel === section, 8000).catch(() => null);
    report[section].reopenWithE = Boolean(reopened);
    if (reopened) {
      await page.keyboard.press("Escape");
      await waitFor("panel closed", (s) => s.activePanel === null);
    }
    void grounded;
  }

  fs.writeFileSync(path.join(outDir, "tour.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error("TOUR ERROR:", error.message);
  report.error = error.message;
  console.log(JSON.stringify(report, null, 2));
  await shot("zz-error");
  process.exitCode = 1;
} finally {
  console.log("LOGS:", logs.slice(0, 20).join("\n"));
  await browser.close();
}
