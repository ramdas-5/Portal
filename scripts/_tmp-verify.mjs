import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const snap = () => page.evaluate(() => window.__PORTAL_DEBUG__?.snapshot?.());
const dbg = (fn, ...args) => page.evaluate(({ fn, args }) => window.__PORTAL_DEBUG__?.[fn](...args), { fn, args });
await page.goto("http://localhost:3000/?debug=1&lowfx=1", { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.phase === "welcome", null, { timeout: 180000 });
await page.getByRole("button", { name: /Start Exploring/i }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Enter World/i }).click();
await page.waitForFunction(() => { const s = window.__PORTAL_DEBUG__?.snapshot?.(); return s?.phase === "playing" && s?.player?.grounded; }, null, { timeout: 180000 });
await page.evaluate(() => document.exitPointerLock());
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.nav?.ready, null, { timeout: 180000 });
await page.waitForTimeout(1000);

// 1. furniture per house
const s0 = await snap();
console.log("NAV", JSON.stringify(s0.nav));
for (const h of s0.furniture) console.log("FURN", h.id, h.placements.length);

// 2. NPC spawn spread (first snapshot)
console.log("NPC", JSON.stringify(Object.fromEntries(Object.entries(s0.npcs).map(([k, v]) => [k.replace("npc-", ""), `${v.x.toFixed(0)},${v.y.toFixed(0)},${v.z.toFixed(0)}`]))));

// 3. pads: teleport onto each pad and observe launch
const pads = [
  ["pad-hall", [-20.5, 11.7, -37]],
  ["pad-academy", [-56, 12.4, -110]],
  ["pad-south-tower", [23.8, 4.88, 67.8]],
  ["pad-high-tower", [115.3, 17.12, -46.3]],
];
for (const [id, p] of pads) {
  await dbg("teleport", [p[0], p[1] + 0.4, p[2]], 0);
  await page.waitForTimeout(250);
  let maxY = -999, samples = [];
  for (let i = 0; i < 24; i += 1) {
    const s = await snap();
    maxY = Math.max(maxY, s.player.y);
    if (i === 0 || i === 6 || i === 18) samples.push(`${s.player.x.toFixed(1)},${s.player.y.toFixed(1)},${s.player.z.toFixed(1)} g${s.player.grounded ? 1 : 0}`);
    await page.waitForTimeout(70);
  }
  const e = await snap();
  console.log("PAD", id, "start", p[1], "maxY", maxY.toFixed(1), "end", `${e.player.x.toFixed(1)},${e.player.y.toFixed(1)},${e.player.z.toFixed(1)}`, "trace", samples.join(" | "));
}
console.log("ERRORS", errors.slice(0, 5));
await browser.close();
