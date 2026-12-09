#!/usr/bin/env node
/**
 * Production-build zoom smoke test: uses the real wheel/Fit controls, no test hooks.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "dist/CAD_Inspector_V0.9.0.html",
);
const ticks = Number(process.argv[3] || 20);
const inputFile = process.argv[4] ? path.resolve(root, process.argv[4]) : (process.env.CAD_TEST_MODEL ? path.resolve(process.env.CAD_TEST_MODEL) : null);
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
if (inputFile) {
  await page.setInputFiles("#file", inputFile);
  await page.locator("#importQualityStart033").waitFor({ state: "visible", timeout: 3000 }).then(() => page.click("#importQualityStart033")).catch(() => undefined);
} else {
  await page.click("#sampleModel");
}
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 300000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);

const box = await page.locator("#viewport").boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
await page.mouse.move(cx, cy);
for (let i = 0; i < ticks; i++) await page.mouse.wheel(0, -100);
await page.waitForTimeout(800);
const tag = inputFile ? `-${path.basename(inputFile, path.extname(inputFile)).slice(0, 24)}` : "";
const zoomed = path.join(root, "build", `zoom-final-${path.basename(htmlPath, ".html")}-wheel${ticks}${tag}.png`);
await page.screenshot({ path: zoomed });
const zoomStatus = await page.locator("#status").textContent();

await page.click("text=Fit");
await page.waitForTimeout(600);
const fitted = path.join(root, "build", `zoom-final-${path.basename(htmlPath, ".html")}-fit${tag}.png`);
await page.screenshot({ path: fitted });

const glError = await page.evaluate(() => {
  const gl = document.querySelector("#viewport").getContext("webgl2");
  return gl ? gl.getError() : "no-context";
});
console.log(JSON.stringify({
  html: path.basename(htmlPath),
  ticks,
  zoomStatus,
  glError,
  zoomed: path.relative(root, zoomed),
  fitted: path.relative(root, fitted),
  errors,
  consoleErrors,
}, null, 2));
await browser.close();
if (errors.length || consoleErrors.length || (glError !== 0 && glError !== "no-context")) process.exitCode = 1;
