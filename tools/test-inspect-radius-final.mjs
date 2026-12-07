#!/usr/bin/env node
/**
 * Production-build Inspect/Radius/Angle normal smoke test (no test hooks).
 * Uses the built-in sample model at 1440x1000 and canvas-relative coordinates.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "dist/CAD_Inspector_V0.8.1.html",
);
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
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);

const box = await page.locator("#viewport").boundingBox();
const click = (x, y) => page.mouse.click(box.x + x, box.y + y);
const props = () => page.locator("#props").textContent();
const result = () => page.locator("#measureResult5").textContent();
const snap = (key) => page.click(`#snapButtons7 [data-snap="${key}"]`);

// Inspect: default Body, then Face and Edge snaps.
await page.waitForTimeout(200);
await click(580, 180);
await page.waitForTimeout(600);
const body = await props();
await page.click("#clearMeasure5");
await snap("face");
await click(580, 180);
await page.waitForTimeout(600);
const face = await props();
await snap("face");
await snap("edge");
await click(788.7136, 638.3732);
await page.waitForTimeout(800);
const edge = await props();

// Local Radius: edge first, then a cylinder surface away from edges.
await page.selectOption("#measureMode5", "radius");
await page.waitForTimeout(300);
const radiusPanel = await page.evaluate(() => ({
  title: document.querySelector("#snapTitleText7").textContent,
  count: document.querySelector("#snapCount7").textContent,
}));
await click(788.7136, 638.3732);
await page.waitForTimeout(900);
const radiusEdge = await result();
await page.click("#clearMeasure5");
await click(640, 540);
await page.waitForTimeout(900);
const radiusFace = await result();

// Angle: Surface normal at the clicked cylinder point.
await page.selectOption("#measureMode5", "angle");
await page.waitForTimeout(300);
await page.click("#snapNone7");
await page.click('#snapAngleButtons7 [data-snap="normal"]');
await click(640, 540);
await page.waitForTimeout(1000);
const normal = await result();

// Distance between an infinite axis and a trimmed edge.
await page.selectOption("#measureMode5", "measure");
await page.waitForTimeout(300);
await page.click('#snapButtons7 [data-snap="face"]');
await page.click('#snapButtons7 [data-snap="vertex"]');
await page.click('#snapButtons7 [data-snap="axis"]');
await click(640, 540);
await page.waitForTimeout(500);
const axisA = await result();
await click(788.7136, 638.3732);
await page.waitForTimeout(1600);
const axisEdge = await result();

const screenshot = path.join(root, "build", "inspect-radius-final-v081.png");
await page.screenshot({ path: screenshot });

const bodyOk = /^Body/.test(body) && /Topology/.test(body);
const faceOk = /^Face B-Rep/.test(face);
const edgeOk = /^Edge B-Rep/.test(edge);
const radiusPanelOk = radiusPanel.title === "⌖ Snap Radius" && radiusPanel.count === "3/3";
const radiusEdgeOk = /B-Rep Edge Local Radius/.test(radiusEdge);
const radiusFaceOk = /Local Radius B-Rep/.test(radiusFace) && /R=/.test(radiusFace);
const normalOk = /^A: Surface normal/.test(normal);
const axisAOk = /^A: axis/.test(axisA);
const axisEdgeOk = /B-Rep infinite axis/.test(axisEdge) && /mm/.test(axisEdge) && !/Unable/.test(axisEdge);
console.log(JSON.stringify({
  html: path.basename(htmlPath), body, face, edge, radiusPanel, radiusEdge, radiusFace, normal,
  axisA, axisEdge, bodyOk, faceOk, edgeOk, radiusPanelOk, radiusEdgeOk, radiusFaceOk, normalOk,
  axisAOk, axisEdgeOk, screenshot: path.relative(root, screenshot), errors, consoleErrors,
}, null, 2));
await browser.close();
if (!bodyOk || !faceOk || !edgeOk || !radiusPanelOk || !radiusEdgeOk || !radiusFaceOk || !normalOk || !axisAOk || !axisEdgeOk || errors.length || consoleErrors.length) process.exitCode = 1;
