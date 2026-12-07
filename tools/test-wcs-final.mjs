#!/usr/bin/env node
/**
 * Production WCS test: 3-state cycle, Shift+click, labels, STL support.
 */
import path from "node:path";
import { chromium } from "playwright-core";
import { imageDiff, imageStats } from "./png-stats.mjs";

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

const wcs = () => page.evaluate(() => ({
  badge: document.querySelector("#wcs025Badge").textContent,
  aria: document.querySelector("#wcs025Btn").getAttribute("aria-pressed"),
  mode: document.querySelector("#wcs025Btn").dataset.mode,
  group: document.querySelector("#wcs025").getAttribute("visibility"),
  origin: document.querySelector("#wcs025Origin").getAttribute("cx"),
  x: document.querySelector("#wcs025X").getAttribute("visibility"),
  y: document.querySelector("#wcs025Y").getAttribute("visibility"),
  z: document.querySelector("#wcs025Z").getAttribute("visibility"),
}));

await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);

const box = await page.locator("#viewport").boundingBox();
const shot = () => page.locator("#viewport").screenshot();
const drag = async () => {
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 18, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(450);
};
const resetIso = async () => {
  await page.selectOption("#views022", "iso");
  await page.waitForTimeout(250);
};
const neutral = async () => {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(200);
};
const glError = () => page.evaluate(() => {
  const canvas = document.querySelector("#viewport");
  const gl = canvas.getContext("webgl2");
  return gl ? gl.getError() : -1;
});
const wcsDom = () => page.evaluate(() => {
  const ids = ["wcs025Origin", "wcs025Label", "wcs025X", "wcs025Y", "wcs025Z"];
  const group = document.querySelector("#wcs025");
  return {
    display: group.getAttribute("display"),
    visibility: group.getAttribute("visibility"),
    parts: ids.map((id) => {
      const el = document.getElementById(id);
      return {
        id,
        visibility: el.getAttribute("visibility"),
        x: el.getAttribute("x"),
        y: el.getAttribute("y"),
        cx: el.getAttribute("cx"),
        cy: el.getAttribute("cy"),
      };
    }),
  };
});

// Shading and stale-graphic regression: rotate with each WCS mode.
await resetIso();
await drag();
await neutral();
const offRotShot = await shot();
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
await resetIso();
await drag();
await neutral();
const depthRotShot = await shot();
const depthGlError = await glError();
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
await resetIso();
await drag();
await neutral();
const frontRotShot = await shot();
const frontGlError = await glError();
await page.keyboard.down("Shift");
await page.click("#wcs025Btn");
await page.keyboard.up("Shift");
await page.waitForTimeout(250);
await resetIso();
await drag();
await neutral();
const offAfterRotShot = await shot();
const offAfterGlError = await glError();
const offAfterDom = await wcsDom();
const offRotStats = imageStats(offRotShot);
const depthRotStats = imageStats(depthRotShot);
const frontRotStats = imageStats(frontRotShot);
const offAfterRotStats = imageStats(offAfterRotShot);
const offAfterDiff = imageDiff(offRotShot, offAfterRotShot);
const rotationOk = offRotStats.litFraction > 0.02 &&
  depthRotStats.litFraction >= offRotStats.litFraction * 0.8 &&
  frontRotStats.litFraction >= offRotStats.litFraction * 0.8 &&
  offAfterRotStats.litFraction >= offRotStats.litFraction * 0.9;
const offCleanOk = offAfterDom.display === "none" && offAfterDom.visibility === "hidden" &&
  offAfterDom.parts.every((part) => part.visibility === "hidden" &&
    part.x === null && part.y === null && part.cx === null && part.cy === null);
const rotationGlOk = depthGlError === 0 && frontGlError === 0 && offAfterGlError === 0;

const offDefault = await wcs();
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
const depth = await wcs();
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
const front = await wcs();
await page.click("#fit");
await page.waitForTimeout(250);
const afterFit = await wcs();
await page.keyboard.down("Shift");
await page.click("#wcs025Btn");
await page.keyboard.up("Shift");
await page.waitForTimeout(250);
const offShift = await wcs();
await page.click("#wcs025Btn");
await page.waitForTimeout(150);
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
const frontForStl = await wcs();

await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(500);
const stlPreserved = await wcs();
await page.keyboard.down("Shift");
await page.click("#wcs025Btn");
await page.keyboard.up("Shift");
await page.waitForTimeout(250);
const stlOff = await wcs();
await resetIso();
await drag();
await neutral();
const stlOffShot = await shot();
await page.click("#wcs025Btn");
await page.waitForTimeout(250);
const stlDepth = await wcs();
await resetIso();
await drag();
await neutral();
const stlDepthShot = await shot();
const stlDepthGlError = await glError();
const stlOffStats = imageStats(stlOffShot);
const stlDepthStats = imageStats(stlDepthShot);
const stlRotationOk = stlOffStats.litFraction > 0.01 &&
  stlDepthStats.litFraction >= stlOffStats.litFraction * 0.8 && stlDepthGlError === 0;

const screenshot = path.join(root, "build", "wcs-final-v081.png");
await page.screenshot({ path: screenshot });

const cycleOk = offDefault.badge === "" && offDefault.aria === "false" && offDefault.group === "hidden" &&
  depth.badge === "3D" && depth.mode === "depth" && depth.group === "visible" && depth.x === "visible" &&
  front.badge === "TOP" && front.mode === "front" && front.group === "visible" &&
  afterFit.group === "visible" && offShift.badge === "" && offShift.group === "hidden" &&
  frontForStl.badge === "TOP";
const stlOk = stlPreserved.badge === "TOP" && stlPreserved.mode === "front" && stlPreserved.group === "visible" &&
  stlOff.badge === "" && stlOff.group === "hidden" &&
  stlDepth.badge === "3D" && stlDepth.mode === "depth" && stlDepth.group === "visible" &&
  stlRotationOk;
const ok = cycleOk && stlOk && rotationOk && offCleanOk && rotationGlOk &&
  !errors.length && !consoleErrors.length;
console.log(JSON.stringify({
  html: path.basename(htmlPath), offDefault, depth, front, afterFit, offShift, frontForStl,
  stlPreserved, stlOff, stlDepth,
  rotation: {
    offRotStats, depthRotStats, frontRotStats, offAfterRotStats, offAfterDiff,
    depthGlError, frontGlError, offAfterGlError, offAfterDom,
  },
  stlRotation: { stlOffStats, stlDepthStats, stlDepthGlError },
  cycleOk, stlOk, rotationOk, offCleanOk, rotationGlOk, ok,
  screenshot: path.relative(root, screenshot), errors, consoleErrors,
}, null, 2));
await browser.close();
if (!ok) process.exitCode = 1;
