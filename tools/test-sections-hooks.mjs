#!/usr/bin/env node
/**
 * Clip-aware picking regression on the test-hooks build.
 * Verifies that pick()/stl037.ray() never return a hit on the removed side.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "build/archive/CAD_Inspector_V0.9.0_BUILD1_TEST.html");
const stlPath = path.resolve(root, process.argv[3] || path.join(root, "..", "cad-portable", "samples", "cubo.stl"));
const chromePath = process.env.BROWSER_PATH || "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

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
await page.waitForTimeout(700);

const stepResult = await page.evaluate(({ step }) => {
  const t = window.CADInspectorTest;
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const points = [];
  for (let y = rect.top + 20; y < rect.bottom - 20; y += step) {
    for (let x = rect.left + 20; x < rect.right - 20; x += step) points.push([x, y]);
  }
  const reset = () => {
    for (const axis of ["x", "y", "z"]) t.sections080[axis].on = false;
    t.state.dirty = true;
  };
  const ensureCenter = (axis, index) => {
    const s = t.sections080[axis];
    s.on = true;
    s.flip = false;
    s.pos = (t.sectionBounds080.min[index] + t.sectionBounds080.max[index]) / 2;
    t.state.dirty = true;
  };
  const scan = () => {
    const hits = [];
    for (const [x, y] of points) {
      const hit = t.pick(x, y, true);
      if (hit?.point) hits.push({ x, y, id: hit.id, point: hit.point });
    }
    return hits;
  };
  const axes = [["x", 0], ["y", 1], ["z", 2]];
  const result = { points: points.length, axes: {}, multi: null, offRemoved: {} };
  reset();
  const offHits = scan();
  for (const [axis, index] of axes) {
    const plane = (t.sectionBounds080.min[index] + t.sectionBounds080.max[index]) / 2;
    const eps = t.sectionEpsilon080();
    result.offRemoved[axis] = offHits.filter((h) => h.point[index] > plane + eps).length;
    reset();
    ensureCenter(axis, index);
    const hits = scan();
    const disallowed = hits.filter((h) => !t.sectionAllowsPoint080(h.point));
    const removed = hits.filter((h) => h.point[index] > plane + eps);
    result.axes[axis] = { plane, hits: hits.length, disallowed: disallowed.length, removed: removed.length, sample: removed.slice(0, 3) };
  }
  reset();
  ensureCenter("x", 0);
  ensureCenter("y", 1);
  const multiHits = scan();
  result.multi = {
    hits: multiHits.length,
    disallowed: multiHits.filter((h) => !t.sectionAllowsPoint080(h.point)).length,
  };
  reset();
  return result;
}, { step: 40 });

await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(700);

const stlResult = await page.evaluate(({ step }) => {
  const t = window.CADInspectorTest;
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const points = [];
  for (let y = rect.top + 20; y < rect.bottom - 20; y += step) {
    for (let x = rect.left + 20; x < rect.right - 20; x += step) points.push([x, y]);
  }
  for (const axis of ["x", "y", "z"]) t.sections080[axis].on = false;
  t.sections080.z.on = true;
  t.sections080.z.flip = false;
  t.sections080.z.pos = (t.sectionBounds080.min[2] + t.sectionBounds080.max[2]) / 2;
  t.state.dirty = true;
  const hits = [];
  for (const [x, y] of points) {
    const hit = t.stl037.ray(x, y);
    if (hit?.point) hits.push({ x, y, id: hit.id, point: hit.point });
  }
  const disallowed = hits.filter((h) => !t.sectionAllowsPoint080(h.point));
  return { points: points.length, hits: hits.length, disallowed: disallowed.length, sample: disallowed.slice(0, 3) };
}, { step: 40 });

const stepOk = ["x", "y", "z"].every((axis) =>
  stepResult.offRemoved[axis] > 0 &&
  stepResult.axes[axis].hits > 0 &&
  stepResult.axes[axis].disallowed === 0 &&
  stepResult.axes[axis].removed === 0) &&
  stepResult.multi.disallowed === 0;
const stlOk = stlResult.hits > 0 && stlResult.disallowed === 0;
const ok = stepOk && stlOk && !errors.length && !consoleErrors.length;
console.log(JSON.stringify({ html: path.basename(htmlPath), step: stepResult, stl: stlResult, stepOk, stlOk, ok, errors, consoleErrors }, null, 2));
await browser.close();
if (!ok) process.exitCode = 1;
