import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.goto("http://localhost:3000/?debug=1&lowfx=1", { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.phase === "welcome", null, { timeout: 180000 });
await page.getByRole("button", { name: /Start Exploring/i }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Enter World/i }).click();
await page.waitForFunction(() => { const s = window.__PORTAL_DEBUG__?.snapshot?.(); return s?.phase === "playing" && s?.player?.grounded; }, null, { timeout: 180000 });
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.nav?.ready, null, { timeout: 180000 });
await page.waitForTimeout(500);
const regions = [
  ["academy-north", -92, -44, -140, -112],
  ["academy-dome", -82, -54, -104, -84],
  ["right-tower", 100, 132, -86, -44],
  ["south-tower", 14, 34, 50, 74],
];
for (const [name, xa, xb, za, zb] of regions) {
  const m = await page.evaluate(([xa, xb, za, zb]) => {
    const dbg = window.__PORTAL_DEBUG__;
    const rows = [];
    for (let z = za; z <= zb; z += 4) {
      let line = `z=${z}: `;
      for (let x = xa; x <= xb; x += 4) {
        const t = dbg.mapRaycast([x, 95, z], [0, -1, 0], 160);
        const H = t === null ? null : +(95 - t).toFixed(1);
        const nav = dbg.navInfo(x, z);
        const gd = nav ? Math.hypot(nav.x - x, nav.z - z) : 99;
        const G = nav && gd < 1.4 ? nav.y.toFixed(1) : ".";
        line += `${x}:${H ?? "-"}/${G} `;
      }
      rows.push(line);
    }
    return rows;
  }, [xa, xb, za, zb]);
  console.log("=====", name);
  for (const l of m) console.log(l);
}
await browser.close();
