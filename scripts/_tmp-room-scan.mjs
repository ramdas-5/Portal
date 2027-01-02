import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto("http://localhost:3000/?debug=1&lowfx=1", { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.phase === "welcome", null, { timeout: 180000 });
await page.getByRole("button", { name: /Start Exploring/i }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Enter World/i }).click();
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.phase === "playing", null, { timeout: 180000 });
await page.waitForTimeout(800);
const cells = await page.evaluate(() => {
  const dbg = window.__PORTAL_DEBUG__;
  const out = [];
  for (let x = -100; x <= 150; x += 2) {
    for (let z = -140; z <= 80; z += 2) {
      const t1 = dbg.mapRaycast([x, 70, z], [0, -1, 0], 140);
      if (t1 === null) continue;
      const top = 70 - t1;
      const s2 = top - 0.35;
      const t2 = dbg.mapRaycast([x, s2, z], [0, -1, 0], 9);
      if (t2 === null) continue;
      const floor = s2 - t2;
      const gap = top - floor - 0.35;
      if (gap < 1.9 || gap > 8) continue;
      // check floor flatness: 4 neighbors around floor+0.1 should hit near same floor
      let flat = 0;
      for (const [dx, dz] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
        const t3 = dbg.mapRaycast([x + dx, floor + 0.5, z + dz], [0, -1, 0], 1.2);
        if (t3 !== null && Math.abs(floor + 0.5 - t3 - floor) < 0.35) flat += 1;
      }
      if (flat < 3) continue;
      out.push([x, z, +top.toFixed(2), +floor.toFixed(2), +gap.toFixed(2)]);
    }
  }
  return out;
});
console.log("cells", cells.length);
const key = (c) => `${c[0]},${c[1]}`;
const map = new Map(cells.map((c) => [key(c), c]));
const seen = new Set();
const clusters = [];
for (const c of cells) {
  if (seen.has(key(c))) continue;
  const q = [c];
  seen.add(key(c));
  const pts = [];
  while (q.length) {
    const cur = q.pop();
    pts.push(cur);
    const [x, z] = cur;
    for (let dx = -2; dx <= 2; dx += 2) for (let dz = -2; dz <= 2; dz += 2) {
      if (!dx && !dz) continue;
      const k = `${x + dx},${z + dz}`;
      if (map.has(k) && !seen.has(k)) { seen.add(k); q.push(map.get(k)); }
    }
  }
  const n = pts.length;
  if (n < 8) continue;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const tops = pts.map((p) => p[2]), floors = pts.map((p) => p[3]), gaps = pts.map((p) => p[4]);
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const std = (a) => { const m = avg(a); return Math.sqrt(avg(a.map((v) => (v - m) * (v - m)))); };
  clusters.push({
    n, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs),
    cx: +avg(xs).toFixed(1), cz: +avg(zs).toFixed(1),
    top: +avg(tops).toFixed(1), topStd: +std(tops).toFixed(1),
    floor: +avg(floors).toFixed(1), floorStd: +std(floors).toFixed(1),
    gap: +avg(gaps).toFixed(1),
  });
}
clusters.sort((a, b) => b.n - a.n);
for (const cl of clusters) console.log(JSON.stringify(cl));
await browser.close();
