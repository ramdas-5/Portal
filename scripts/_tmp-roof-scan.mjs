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
await page.waitForFunction(() => { const s = window.__PORTAL_DEBUG__?.snapshot?.(); return s?.phase === "playing" && s?.player?.grounded; }, null, { timeout: 180000 });
await page.waitForFunction(() => window.__PORTAL_DEBUG__?.snapshot?.()?.nav?.ready, null, { timeout: 180000 });
await page.waitForTimeout(500);

const result = await page.evaluate(() => {
  const dbg = window.__PORTAL_DEBUG__;
  const STEP = 3;
  // 1. collect walkable ground points
  const ground = [];
  for (let x = -99; x <= 150; x += STEP) {
    for (let z = -139; z <= 80; z += STEP) {
      const nav = dbg.navInfo(x, z);
      if (!nav) continue;
      if (Math.hypot(nav.x - x, nav.z - z) > 1.3) continue;
      ground.push({ x: nav.x, y: nav.y, z: nav.z });
    }
  }
  const nearestGround = (x, z) => {
    let best = null, bd = Infinity;
    for (const g of ground) {
      const d = (g.x - x) ** 2 + (g.z - z) ** 2;
      if (d < bd) { bd = d; best = g; }
    }
    return best ? { g: best, d: Math.sqrt(bd) } : null;
  };
  // 2. columns where the map top is much higher than the nearby ground
  const tops = new Map();
  for (let x = -99; x <= 150; x += STEP) {
    for (let z = -139; z <= 80; z += STEP) {
      const t = dbg.mapRaycast([x, 95, z], [0, -1, 0], 160);
      if (t === null) continue;
      const H = 95 - t;
      const near = nearestGround(x, z);
      if (!near || near.d > 16) continue;
      const dh = H - near.g.y;
      if (dh < 5.0 || dh > 34) continue;
      // skip if the column itself is walkable ground (hill): then H is terrain
      const nav = dbg.navInfo(x, z);
      if (nav && Math.hypot(nav.x - x, nav.z - z) < 1.3 && Math.abs(nav.y - H) < 1.0) continue;
      tops.set(`${x},${z}`, { x, z, H: +H.toFixed(2), G: +near.g.y.toFixed(2), dh: +dh.toFixed(2) });
    }
  }
  const cells = [...tops.values()];
  const seen = new Set();
  const clusters = [];
  const key = (x, z) => `${x},${z}`;
  for (const c of cells) {
    if (seen.has(key(c.x, c.z))) continue;
    const q = [c];
    seen.add(key(c.x, c.z));
    const pts = [];
    while (q.length) {
      const cur = q.pop();
      pts.push(cur);
      for (let dx = -STEP; dx <= STEP; dx += STEP) {
        for (let dz = -STEP; dz <= STEP; dz += STEP) {
          if (!dx && !dz) continue;
          const k = key(cur.x + dx, cur.z + dz);
          if (tops.has(k) && !seen.has(k)) { seen.add(k); q.push(tops.get(k)); }
        }
      }
    }
    if (pts.length < 3) continue;
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const topAvg = pts.reduce((s, p) => s + p.H, 0) / pts.length;
    const gAvg = pts.reduce((s, p) => s + p.G, 0) / pts.length;
    const topStd = Math.sqrt(pts.reduce((s, p) => s + (p.H - topAvg) ** 2, 0) / pts.length);
    clusters.push({
      n: pts.length,
      x0: Math.min(...xs) - 1.5, x1: Math.max(...xs) + 1.5,
      z0: Math.min(...zs) - 1.5, z1: Math.max(...zs) + 1.5,
      cx: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1),
      cz: +(zs.reduce((a, b) => a + b, 0) / zs.length).toFixed(1),
      top: +topAvg.toFixed(1), gnd: +gAvg.toFixed(1), dh: +(topAvg - gAvg).toFixed(1), topStd: +topStd.toFixed(2),
    });
  }
  clusters.sort((a, b) => b.dh - a.dh);
  // 3. pad beside each building: on ground, open sky, outside the building box
  const out = [];
  for (const cl of clusters) {
    const halfW = Math.max(1.5, (cl.x1 - cl.x0) / 2), halfD = Math.max(1.5, (cl.z1 - cl.z0) / 2);
    let pad = null;
    for (let k = 0; k < 32 && !pad; k += 1) {
      const ang = (k / 32) * Math.PI * 2;
      const dxn = Math.sin(ang), dzn = Math.cos(ang);
      // distance from centre to the box edge along this direction
      const tx = Math.abs(dxn) < 1e-6 ? Infinity : halfW / Math.abs(dxn);
      const tz = Math.abs(dzn) < 1e-6 ? Infinity : halfD / Math.abs(dzn);
      const rad = Math.min(tx, tz) + 3.4;
      const px = cl.cx + dxn * rad;
      const pz = cl.cz + dzn * rad;
      const nav = dbg.navInfo(px, pz);
      if (!nav) continue;
      if (Math.hypot(nav.x - px, nav.z - pz) > 2.2) continue;
      if (Math.abs(nav.y - cl.gnd) > 3.5) continue;
      if (nav.x > cl.x0 - 1.2 && nav.x < cl.x1 + 1.2 && nav.z > cl.z0 - 1.2 && nav.z < cl.z1 + 1.2) continue;
      const t = dbg.mapRaycast([nav.x, 95, nav.z], [0, -1, 0], 160);
      if (t === null) continue;
      if (Math.abs(95 - t - nav.y) > 0.9) continue;
      pad = { x: +nav.x.toFixed(1), y: +nav.y.toFixed(2), z: +nav.z.toFixed(1) };
    }
    if (!pad) continue;
    const dh = cl.top - pad.y;
    if (dh < 4 || dh > 32) continue;
    const dx = cl.cx - pad.x, dz = cl.cz - pad.z;
    const dist = Math.hypot(dx, dz);
    const v = Math.sqrt(2 * 36 * (dh + 1.2));
    const tApex = v / 36;
    const fs = Math.max(3.5, Math.min(15, dist / tApex));
    out.push({ ...cl, pad, dist: +dist.toFixed(1), launchVelocity: +v.toFixed(1), forwardSpeed: +fs.toFixed(1), forward: [+(dx / dist).toFixed(4), +(dz / dist).toFixed(4)] });
  }
  return { clusters: clusters.length, out };
});
console.log("clusters", result.clusters);
for (const c of result.out) console.log(JSON.stringify(c));
await browser.close();
