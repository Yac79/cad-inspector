#!/usr/bin/env node
/**
 * Zoom regression: load the sample, zoom in strongly, screenshot and report GL errors.
 * Requires a test-hooks build.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "build/archive/CAD_Inspector_V0.8.1_BUILD1_TEST.html",
);
const factor = Number(process.argv[3] || 20);
const panX = Number(process.argv[4] || 0);
const panY = Number(process.argv[5] || 0);
const chromePath =
  process.env.BROWSER_PATH ||
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const consoleErrors = [];
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);

const before = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  return { scale: t.state.scale, depthScale: t.state.depthScale, target: t.state.target };
});
await page.evaluate(({ f, px, py }) => {
  const t = window.CADInspectorTest;
  t.state.scale *= f;
  t.state.pan = [px, py];
  t.state.dirty = true;
}, { f: factor, px: panX, py: panY });
await page.waitForTimeout(1000);
const after = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const gl = document.querySelector("#viewport").getContext("webgl2");
  return {
    scale: t.state.scale,
    depthScale: t.state.depthScale,
    glError: gl ? gl.getError() : "no-context",
    status: document.querySelector("#status")?.textContent,
  };
});
const screenshot = path.join(
  root,
  "build",
  `zoom-${path.basename(htmlPath, ".html")}-x${factor}${panX || panY ? `-pan${panX}_${panY}` : ""}.png`,
);
await page.screenshot({ path: screenshot });
console.log(JSON.stringify({ html: path.basename(htmlPath), factor, before, after, screenshot: path.relative(root, screenshot), errors, consoleErrors }, null, 2));
await browser.close();
if (errors.length || consoleErrors.length || (after.glError !== 0 && after.glError !== "no-context")) process.exitCode = 1;
