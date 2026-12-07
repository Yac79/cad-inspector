#!/usr/bin/env node
/**
 * Production V0.8.1 cap test: filled section faces, cap toggle, multiple planes,
 * rotation, STL and GL stencil availability.
 */
import path from "node:path";
import { chromium } from "playwright-core";
import { imageDiff } from "./png-stats.mjs";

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
const openSections = async () => {
  if (await page.locator("#sections080Pop").getAttribute("hidden") !== null) await page.click("#sections080Btn");
  await page.waitForTimeout(150);
};
const closeSections = async () => {
  if (await page.locator("#sections080Pop").getAttribute("hidden") === null) await page.click("#sections080Close");
  await page.waitForTimeout(150);
};
const capState = () => page.evaluate(() => ({
  checked: document.querySelector("#sections080Cap").checked,
  disabled: document.querySelector("#sections080Cap").disabled,
  hint: document.querySelector("#sections080CapHint").textContent,
}));
const setPlane = async (axis, on) => {
  await openSections();
  if (on) await page.check(`#sections080${axis}On`); else await page.uncheck(`#sections080${axis}On`);
  await page.waitForTimeout(200);
  await closeSections();
};
const setCap = async (on) => {
  await openSections();
  if (on) await page.check("#sections080Cap"); else await page.uncheck("#sections080Cap");
  await page.waitForTimeout(300);
  await closeSections();
};
const clearSections = async () => {
  await openSections();
  await page.click("#sections080Clear");
  await page.waitForTimeout(180);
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
await page.waitForTimeout(700);

const stencil = await page.evaluate(() => {
  const gl = document.querySelector("#viewport").getContext("webgl2");
  return {
    bits: gl.getParameter(gl.STENCIL_BITS),
    testStencil: window.CADInspectorTest?.sectionStencil080,
    testCap: window.CADInspectorTest?.sectionCap080,
  };
});
const capDefault = await capState();

await resetIso();
await drag();
await neutral();
const offShot = await shot();

await setPlane("x", true);
await neutral();
const capOnShot = await shot();
const capOnGl = await glError();
const capOnState = await capState();
await setCap(false);
await neutral();
const capOffShot = await shot();
const capOffState = await capState();
const capDiff = imageDiff(capOnShot, capOffShot);
await setCap(true);
await neutral();
const capOnAgainShot = await shot();
const capOnAgainDiff = imageDiff(capOnShot, capOnAgainShot);

await setSlider("x", 0.25);
await neutral();
const capSliderShot = await shot();
const capSliderDiff = imageDiff(capOnShot, capSliderShot);
await openSections();
await page.click("#sections080xFlip");
await page.waitForTimeout(300);
await closeSections();
await neutral();
const capFlipShot = await shot();
const capFlipDiff = imageDiff(capSliderShot, capFlipShot);
await setPlane("y", true);
await setPlane("z", true);
await neutral();
const capMultiShot = await shot();
const capMultiDiff = imageDiff(capFlipShot, capMultiShot);
const capMultiState = await page.evaluate(() => ({
  badge: document.querySelector("#sections080Badge").textContent,
  summary: document.querySelector("#sections080Summary").textContent,
  checked: document.querySelector("#sections080Cap").checked,
}));
await clearSections();
await neutral();
const clearedShot = await shot();
const clearedDiff = imageDiff(offShot, clearedShot);

// Rotation stability with the cap active.
await setPlane("x", true);
await resetIso();
await drag();
await neutral();
const capRotShot = await shot();
const capRotGl = await glError();
await clearSections();
await resetIso();
await drag();
await neutral();
const afterRotShot = await shot();
const afterRotDiff = imageDiff(offShot, afterRotShot);

// STL closed cube.
await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => /STL/.test(document.querySelector("#status")?.textContent || "") &&
  /triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(900);
const stlCapDefault = await capState();
await resetIso();
await drag();
await neutral();
const stlOffShot = await shot();
await setPlane("x", true);
await neutral();
const stlCapShot = await shot();
const stlCapGl = await glError();
await setCap(false);
await neutral();
const stlNoCapShot = await shot();
const stlCapDiff = imageDiff(stlCapShot, stlNoCapShot);
await clearSections();
await resetIso();
await drag();
await neutral();
const stlClearedShot = await shot();
const stlClearedDiff = imageDiff(stlOffShot, stlClearedShot);
const finalGl = await glError();

const hooksOk = stencil.testStencil === undefined ||
  (stencil.testStencil === true && stencil.testCap === true);
const stencilOk = stencil.bits > 0 && hooksOk;
const uiOk = capDefault.checked === true && capDefault.disabled === false &&
  stencilOk && capOnState.checked === true && capOnState.disabled === false &&
  capOffState.checked === false && capOffState.disabled === false &&
  capMultiState.checked === true;
const capVisibleOk = capDiff.changedFraction > 0.01 && stlCapDiff.changedFraction > 0.01;
const capToggleOk = capOnAgainDiff.meanDiff < 0.5 && capOnAgainDiff.changedFraction < 0.01 &&
  clearedDiff.meanDiff < 0.5 && clearedDiff.changedFraction < 0.01 &&
  afterRotDiff.meanDiff < 0.5 && afterRotDiff.changedFraction < 0.01 &&
  stlClearedDiff.meanDiff < 0.5 && stlClearedDiff.changedFraction < 0.01;
const capDynamicOk = capSliderDiff.changedFraction > 0.01 && capFlipDiff.changedFraction > 0.01 &&
  capMultiDiff.changedFraction > 0.01 && capMultiState.badge === "3" &&
  capMultiState.summary === "3 active";
const glOk = capOnGl === 0 && capRotGl === 0 && stlCapGl === 0 && finalGl === 0;
const ok = stencilOk && uiOk && capVisibleOk && capToggleOk && capDynamicOk && glOk &&
  !errors.length && !consoleErrors.length;

console.log(JSON.stringify({
  html: path.basename(htmlPath), stencil, capDefault, capOnState, capOffState, capMultiState, stlCapDefault,
  diffs: { capDiff, capOnAgainDiff, capSliderDiff, capFlipDiff, capMultiDiff, clearedDiff, afterRotDiff, stlCapDiff, stlClearedDiff },
  gl: { capOnGl, capRotGl, stlCapGl, finalGl },
  checks: { stencilOk, uiOk, capVisibleOk, capToggleOk, capDynamicOk, glOk, ok },
  errors, consoleErrors,
}, null, 2));
await browser.close();
if (!ok) process.exitCode = 1;
