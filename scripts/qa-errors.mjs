// Verifies the error states: failed 3D asset, missing WebGL, lost WebGL context.
// usage: node scripts/qa-errors.mjs [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const outDir = process.argv[2] ?? path.join("qa-output", "errors");
fs.mkdirSync(outDir, { recursive: true });
const BASE = (process.env.PORTAL_URL ?? "http://localhost:3000/").split("?")[0];
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--disable-gpu-sandbox",
  ],
});

const report = {};
const newPage = async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  return page;
};

async function scenario(name, fn) {
  const page = await newPage();
  try {
    report[name] = await fn(page);
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  } catch (error) {
    report[name] = { error: error.message };
    await page.screenshot({ path: path.join(outDir, `${name}-error.png`) }).catch(() => {});
  }
  await page.close();
}

/* 1. A 3D model fails to download → friendly runtime error; reload recovers once the network is back. */
await scenario("asset-failure", async (page) => {
  let block = true;
  await page.route("**/models/skyloft.glb*", (route) => (block ? route.abort("failed") : route.continue()));
  await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
  const dialog = page.getByRole("alertdialog");
  await dialog.waitFor({ state: "visible", timeout: 90000 });
  const title = await dialog.locator("#error-title").innerText();
  const details = await dialog.locator("details").innerText();
  const buttons = await dialog.getByRole("button", { name: /Reload the portal/i }).count();
  const portfolioLink = await dialog.getByRole("link", { name: /portfolio/i }).count();
  const out = { title, hasReload: buttons === 1, hasPortfolioLink: portfolioLink >= 1, details: details.slice(0, 160) };
  await page.screenshot({ path: path.join(outDir, "asset-failure-overlay.png") });
  // Bring the network back and use the in-app retry button.
  block = false;
  await dialog.getByRole("button", { name: /Reload the portal/i }).click();
  await page.waitForLoadState("load");
  await page.getByRole("button", { name: /Start Exploring/i }).waitFor({ state: "visible", timeout: 90000 });
  out.recoveredAfterRetry = true;
  return out;
});

/* 2. Browser without WebGL → pre-flight check shows the WebGL guidance screen. */
await scenario("webgl-missing", async (page) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (typeof type === "string" && type.toLowerCase().includes("webgl")) return null;
      return original.call(this, type, ...rest);
    };
  });
  await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
  const dialog = page.getByRole("alertdialog");
  await dialog.waitFor({ state: "visible", timeout: 20000 });
  return {
    title: await dialog.locator("#error-title").innerText(),
    details: (await dialog.locator("details").innerText()).slice(0, 160),
    canvasMounted: (await page.locator("canvas").count()) > 0,
  };
});

/* 3. The GPU drops the WebGL context mid-session → runtime error screen. */
await scenario("context-lost", async (page) => {
  await page.goto(BASE, { waitUntil: "load", timeout: 120000 });
  await page.getByRole("button", { name: /Start Exploring/i }).waitFor({ state: "visible", timeout: 90000 });
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl");
    const ext = gl?.getExtension("WEBGL_lose_context");
    if (!ext) return false;
    ext.loseContext();
    return true;
  });
  const dialog = page.getByRole("alertdialog");
  await dialog.waitFor({ state: "visible", timeout: 15000 });
  return {
    extensionAvailable: lost,
    title: await dialog.locator("#error-title").innerText(),
    details: (await dialog.locator("details").innerText()).slice(0, 160),
  };
});

/* 4. Slow network → loading screen shows real progress, then hands over to the welcome screen. */
await scenario("loading-screen", async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 80,
    downloadThroughput: (900 * 1024) / 8,
    uploadThroughput: (900 * 1024) / 8,
  });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 120000 });
  const heading = page.getByRole("heading", { name: "PORTAL" });
  await heading.waitFor({ state: "visible", timeout: 20000 });
  const text = await page.locator("body").innerText();
  const pctMatch = text.match(/(\d{1,3})%/);
  await page.screenshot({ path: path.join(outDir, "loading-screen-early.png") });
  await page.getByRole("button", { name: /Start Exploring/i }).waitFor({ state: "visible", timeout: 120000 });
  return { showedProgress: Boolean(pctMatch), progressSeen: pctMatch?.[0] ?? null, reachedWelcome: true };
});

fs.writeFileSync(path.join(outDir, "errors.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
