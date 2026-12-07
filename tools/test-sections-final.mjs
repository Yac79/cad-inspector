#!/usr/bin/env node
/**
 * Production dynamic-section test.
 * Covers the X/Y/Z clipping UI, GPU clipping, clip-aware picking, flip,
 * multiple planes, full-off cleanup, rotation stability and STL support.
 */
import path from "node:path";
import { chromium } from "playwright-core";
import { imageDiff, imageHiddenPoint, imageStats } from "./png-stats.mjs";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "dist/CAD_Inspector_V0.8.1.html");
const stlPath = path.resolve(root, process.argv[3] || path.join(root, "..", "cad-portable", "samples", "cubo.stl"));
const chromePath = process.env.BROWSER_PATH || "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: process.env.HEADLESS !== "0",
  args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const consoleErrors = [];
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });

const shot = () => page.locator("#viewport").screenshot();
const glError = () => page.evaluate(() => {
  const canvas = document.querySelector("#viewport");
  const gl = canvas.getContext("webgl2");
  return gl ? gl.getError() : -1;
});
const neutral = async () => {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(200);
};
const resetIso = async () => {
  await page.selectOption("#views022", "iso");
  await page.waitForTimeout(250);
};
const drag = async () => {
  const box = await page.locator("#viewport").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 18, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(450);
};
const sectionDom = () => page.evaluate(() => ({
  badge: document.querySelector("#sections080Badge").textContent,
  aria: document.querySelector("#sections080Btn").getAttribute("aria-pressed"),
  expanded: document.querySelector("#sections080Btn").getAttribute("aria-expanded"),
  summary: document.querySelector("#sections080Summary").textContent,
  unit: document.querySelector("#sections080Unit").textContent,
  hidden: document.querySelector("#sections080Pop").hidden,
  rows: document.querySelectorAll(".sections080Row").length,
  disabled: ["x", "y", "z"].map((axis) => document.querySelector(`#sections080${axis}On`).disabled),
  values: ["x", "y", "z"].map((axis) => document.querySelector(`#sections080${axis}Val`).value),
}));
const openSections = async () => {
  if (await page.locator("#sections080Pop").getAttribute("hidden") !== null) await page.click("#sections080Btn");
  await page.waitForTimeout(150);
};
const closeSections = async () => {
  if (await page.locator("#sections080Pop").getAttribute("hidden") === null) await page.click("#sections080Close");
  await page.waitForTimeout(150);
};
const setPlane = async (axis, on) => {
  await openSections();
  const box = page.locator(`#sections080${axis}On`);
  if (on) await box.check(); else await box.uncheck();
  await page.waitForTimeout(200);
  await closeSections();
};
const setSlider = async (axis, fraction) => {
  await openSections();
  await page.evaluate(({ axis, fraction }) => {
    const range = document.querySelector(`#sections080${axis}Range`);
    const lo = Number(range.min), hi = Number(range.max);
    range.value = String(lo + (hi - lo) * fraction);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    range.dispatchEvent(new Event("change", { bubbles: true }));
  }, { axis, fraction });
  await page.waitForTimeout(250);
  await closeSections();
};

await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(600);

const initial = await sectionDom();
const box = await page.locator("#viewport").boundingBox();
await resetIso();
await drag();
await neutral();
const offShot = await shot();
const offStats = imageStats(offShot);

await setPlane("x", true);
await neutral();
const xShot = await shot();
const xStats = imageStats(xShot);
const xChanged = imageDiff(offShot, xShot);
const hiddenPoint = imageHiddenPoint(offShot, xShot, { bright: 70, dark: 26 });
let hiddenClickSelected = null;
if (hiddenPoint) {
  await page.mouse.click(
    box.x + (hiddenPoint.x / offStats.width) * box.width,
    box.y + (hiddenPoint.y / offStats.height) * box.height,
  );
  await page.waitForTimeout(400);
  hiddenClickSelected = await page.locator("#props").textContent();
  await page.click("#clearMeasure5");
  await page.waitForTimeout(250);
}
await neutral();
await setSlider("x", 0.25);
const x25Shot = await shot();
const x25Stats = imageStats(x25Shot);
const x25Changed = imageDiff(xShot, x25Shot);
await openSections();
await page.click("#sections080xFlip");
await page.waitForTimeout(250);
await closeSections();
await neutral();
const xFlipShot = await shot();
const xFlipStats = imageStats(xFlipShot);
const flipDiff = imageDiff(xShot, xFlipShot);
await setPlane("y", true);
await setPlane("z", true);
const multi = await sectionDom();
await neutral();
const multiShot = await shot();
const multiStats = imageStats(multiShot);
const multiChanged = imageDiff(xFlipShot, multiShot);
await openSections();
await page.click("#sections080Clear");
await page.waitForTimeout(200);
await closeSections();
await neutral();
const clearedShot = await shot();
const clearedStats = imageStats(clearedShot);
const clearedDiff = imageDiff(offShot, clearedShot);

// Rotation with an active section, then full OFF must restore the baseline.
await setPlane("x", true);
await resetIso();
await drag();
await neutral();
const rotatedShot = await shot();
const rotatedStats = imageStats(rotatedShot);
const rotatedGlError = await glError();
await openSections();
await page.click("#sections080Clear");
await page.waitForTimeout(200);
await closeSections();
await resetIso();
await drag();
await neutral();
const offAfterRotShot = await shot();
const offAfterRotDiff = imageDiff(offShot, offAfterRotShot);

// STL: controls must reset, then clip and clear again.
await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(700);
const stlDefaults = await sectionDom();
await resetIso();
await drag();
await neutral();
const stlOffShot = await shot();
const stlOffStats = imageStats(stlOffShot);
await setPlane("z", true);
await neutral();
const stlZShot = await shot();
const stlZStats = imageStats(stlZShot);
const stlHiddenPoint = imageHiddenPoint(stlOffShot, stlZShot);
let stlHiddenClickSelected = null;
let stlResultBefore = null, stlResultAfter = null;
if (stlHiddenPoint) {
  stlResultBefore = await page.locator("#meshResult037").textContent();
  await page.mouse.click(
    box.x + (stlHiddenPoint.x / stlOffStats.width) * box.width,
    box.y + (stlHiddenPoint.y / stlOffStats.height) * box.height,
  );
  await page.waitForTimeout(400);
  stlResultAfter = await page.locator("#meshResult037").textContent();
  stlHiddenClickSelected = stlResultAfter === stlResultBefore ? "unchanged" : "changed";
}
await openSections();
await page.click("#sections080Clear");
await page.waitForTimeout(200);
await closeSections();
await resetIso();
await drag();
await neutral();
const stlClearedShot = await shot();
const stlClearedDiff = imageDiff(stlOffShot, stlClearedShot);
const finalGlError = await glError();

const uiOk = initial.badge === "" && initial.aria === "false" && initial.summary === "Off" &&
  initial.rows === 3 && initial.disabled.every((v) => v === false) && /mm/.test(initial.unit) &&
  stlDefaults.badge === "" && stlDefaults.aria === "false" && stlDefaults.summary === "Off" &&
  stlDefaults.disabled.every((v) => v === false) && /u/.test(stlDefaults.unit);
const clipOk = !!hiddenPoint && xChanged.changedFraction > 0.02;
const sliderOk = x25Changed.changedFraction > 0.02;
const flipOk = flipDiff.changedFraction > 0.01;
const multiOk = multi.badge === "3" && multi.summary === "3 active" &&
  multiChanged.changedFraction > 0.02;
const cleanupOk = clearedDiff.meanDiff < 0.5 && clearedDiff.changedFraction < 0.01 &&
  offAfterRotDiff.meanDiff < 0.5 && offAfterRotDiff.changedFraction < 0.01;
const pickingOk = stlHiddenClickSelected === "unchanged";
// The STEP click above may legitimately hit a kept-side interior face; the
// removed-side rejection is covered exhaustively by test-sections-hooks.mjs.
const rotationOk = rotatedStats.litFraction > 0.005 && rotatedGlError === 0;
const stlOk = stlZStats.litFraction < stlOffStats.litFraction * 0.95 &&
  stlClearedDiff.meanDiff < 0.5 && stlClearedDiff.changedFraction < 0.01;
const glOk = rotatedGlError === 0 && finalGlError === 0;
const ok = uiOk && clipOk && sliderOk && flipOk && multiOk && cleanupOk && pickingOk &&
  rotationOk && stlOk && glOk && !errors.length && !consoleErrors.length;

console.log(JSON.stringify({
  html: path.basename(htmlPath), initial, stlDefaults, hiddenPoint, stlHiddenPoint,
  stats: { offStats, xStats, x25Stats, xFlipStats, multiStats, clearedStats, rotatedStats, stlOffStats, stlZStats },
  diffs: { xChanged, x25Changed, multiChanged, flipDiff, clearedDiff, offAfterRotDiff, stlClearedDiff },
  clicks: { hiddenClickSelected, stlHiddenClickSelected, stlResultBefore, stlResultAfter },
  gl: { rotatedGlError, finalGlError },
  checks: { uiOk, clipOk, sliderOk, flipOk, multiOk, cleanupOk, pickingOk, rotationOk, stlOk, glOk, ok },
  errors, consoleErrors,
}, null, 2));
await browser.close();
if (!ok) process.exitCode = 1;
