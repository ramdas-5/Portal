// Responsive sanity pass on a phone-sized viewport: welcome, HUD, panel, quick nav, pause.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir =
  process.argv[2] ?? path.join("qa-output", "mobile");
fs.mkdirSync(outDir, { recursive: true });
const BASE = process.env.PORTAL_URL ?? "http://localhost:3000/?debug=1&lowfx=1";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const logs = [];
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
const snap = () => page.evaluate(() => window.__PORTAL_DEBUG__?.snapshot?.());
const dbg = (fn, ...args) =>
  page.evaluate(({ fn, args }) => window.__PORTAL_DEBUG__?.[fn]?.(...args), { fn, args });
const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
const waitFor = async (label, fn, timeout = 90000) => {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await snap();
    if (last && fn(last)) return last;
    await page.waitForTimeout(200);
  }
  throw new Error(`Timed out waiting for: ${label}`);
};

await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
await waitFor("welcome", (s) => s.phase === "welcome");
await page.waitForTimeout(1500);
await shot("01-welcome");
const overflow = async () =>
  page.evaluate(() => ({
    docW: document.documentElement.scrollWidth,
    winW: window.innerWidth,
    docH: document.documentElement.scrollHeight,
    winH: window.innerHeight,
  }));
console.log("welcome overflow", await overflow());

await page.getByRole("button", { name: /Start Exploring/i }).tap();
await page.getByRole("button", { name: /Enter World/i }).tap();
await waitFor("playing", (s) => s.phase === "playing" && s.player.grounded);
await page.waitForTimeout(6500);
await shot("02-hud");
console.log("hud overflow", await overflow());

await dbg("openPanel", "skills");
await page.waitForTimeout(900);
await shot("03-panel-skills");
console.log("panel overflow", await overflow());
await dbg("closePanel");
await page.waitForTimeout(400);

await dbg("openQuickNav");
await page.waitForTimeout(700);
await shot("04-quicknav");
await dbg("closeQuickNav");
await page.waitForTimeout(400);

await dbg("pause");
await page.waitForTimeout(700);
await shot("05-pause");
console.log("pause overflow", await overflow());

// scroll the pause dialog to the bottom to check the settings section
const dialog = page.getByRole("dialog").last();
await dialog.evaluate((el) => {
  const scroller = el.querySelector("[class*='overflow-y-auto']") ?? el;
  scroller.scrollTop = scroller.scrollHeight;
});
await page.waitForTimeout(500);
await shot("06-pause-settings");

console.log("LOGS:", logs.join("\n") || "(none)");
await browser.close();
