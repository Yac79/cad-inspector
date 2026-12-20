#!/usr/bin/env node
/**
 * V0.9.2 display pipeline: background, global/per-body opacity, PNG export.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "build/archive/CAD_Inspector_V0.9.2_BUILD1_TEST.html");
const chromePath =
  process.env.BROWSER_PATH ||
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: [
    "--allow-file-access-from-files",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const errors = [];
const consoleErrors = [];
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});

await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#sampleModel");
await page.waitForFunction(
  () => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""),
  null,
  { timeout: 120000 },
);
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);

const out = { html: path.basename(htmlPath), steps: {}, png: null, errors, consoleErrors };

const stats = () =>
  page.evaluate(() => {
    const t = window.CADInspectorTest;
    t.drawFrame();
    const c = document.querySelector("#viewport");
    const gl = c.getContext("webgl2");
    const w = c.width;
    const h = c.height;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const bg = t.viewer090.background === "white" ? [255, 255, 255] : [11, 22, 36];
    let nonBg = 0;
    let hash = 2166136261;
    for (let i = 0; i < px.length; i += 4) {
      if (Math.abs(px[i] - bg[0]) > 6 || Math.abs(px[i + 1] - bg[1]) > 6 || Math.abs(px[i + 2] - bg[2]) > 6) nonBg++;
      hash ^= px[i] + (px[i + 1] << 8) + (px[i + 2] << 16);
      hash = Math.imul(hash, 16777619);
    }
    return {
      w,
      h,
      nonBg,
      hash: hash >>> 0,
      corner: [px[0], px[1], px[2], px[3]],
      background: t.viewer090.background,
      useAlpha: t.viewer090.useAlpha,
      wire: t.viewer090.wireColor(),
    };
  });

// Normalize persisted viewer state for a deterministic run.
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  t.viewer090.setBackground("dark");
  t.viewer090.setGlobal(1);
  t.viewer090.clearOverrides();
});
await page.waitForTimeout(250);
out.steps.opaque = await stats();

// Global opacity through the Display panel.
out.steps.canvasWidthBefore = await page.evaluate(() => document.getElementById("viewport").clientWidth);
await page.click("#display090Btn");
out.steps.displayLayout = await page.evaluate(() => {
  const pop = document.getElementById("display090Pop");
  const note = pop?.querySelector(".display090Note");
  if (!pop || !note) return null;
  const pr = pop.getBoundingClientRect(), nr = note.getBoundingClientRect();
  return {
    whiteSpace: getComputedStyle(note).whiteSpace,
    noteScrollWidth: note.scrollWidth,
    noteClientWidth: note.clientWidth,
    noteRight: nr.right,
    popRight: pr.right,
    popOverflowX: pop.scrollWidth - pop.clientWidth,
    inViewerPanels: pop.parentElement?.id === "viewerPanels",
    inRightSidebar: !!pop.closest("aside.side.right"),
    canvasWidth: document.getElementById("viewport").clientWidth,
    panelBottom: pr.bottom,
    inspectorTop: document.getElementById("measurePanel5").getBoundingClientRect().top,
  };
});
await page.click("#pivot091Btn");
out.steps.pivotLayout = await page.evaluate(() => {
  const pop = document.getElementById("pivot091Pop");
  const note = pop?.querySelector(".pivot091Note");
  if (!pop || !note) return null;
  const pr = pop.getBoundingClientRect(), nr = note.getBoundingClientRect();
  return {
    whiteSpace: getComputedStyle(note).whiteSpace,
    noteScrollWidth: note.scrollWidth,
    noteClientWidth: note.clientWidth,
    noteRight: nr.right,
    popRight: pr.right,
    popOverflowX: pop.scrollWidth - pop.clientWidth,
    displayHidden: document.getElementById("display090Pop").hidden,
    inViewerPanels: pop.parentElement?.id === "viewerPanels",
    inRightSidebar: !!pop.closest("aside.side.right"),
    canvasWidth: document.getElementById("viewport").clientWidth,
    panelBottom: pr.bottom,
    inspectorTop: document.getElementById("measurePanel5").getBoundingClientRect().top,
  };
});
await page.keyboard.press("Escape");
await page.evaluate(() => {
  const el = document.querySelector("#display090Global");
  el.value = "50";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(300);
out.steps.half = await stats();
out.steps.halfUi = await page.evaluate(() => ({
  output: document.querySelector("#display090GlobalOut").textContent,
  global: window.CADInspectorTest.viewer090.globalOpacity,
}));

await page.evaluate(() => {
  const el = document.querySelector("#display090Global");
  el.value = "0";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(300);
out.steps.zero = await stats();

// Restore and verify a per-body override.
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const el = document.querySelector("#display090Global");
  el.value = "100";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  t.nav14.selectBody(0);
  const body = document.querySelector("#display090Body");
  body.value = "25";
  body.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(300);
out.steps.bodyOverride = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  return {
    body0: t.viewer090.effective(0),
    body1: t.viewer090.effective(1),
    overrides: t.viewer090.bodyOpacity.size,
    useAlpha: t.viewer090.useAlpha,
    bodyOutput: document.querySelector("#display090BodyOut").textContent,
  };
});

// Per-body overrides must reset on the next import; global settings persist.
await page.click("#sampleModel");
await page.waitForFunction(
  () => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""),
  null,
  { timeout: 120000 },
);
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);
out.steps.resetOnImport = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  return { overrides: t.viewer090.bodyOpacity.size, global: t.viewer090.globalOpacity, background: t.viewer090.background };
});

// White viewport and black wireframe.
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  t.viewer090.clearOverrides();
  t.viewer090.setGlobal(1);
  t.viewer090.setBackground("white");
});
await page.waitForTimeout(250);
out.steps.white = await stats();
out.steps.wire = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const sel = document.querySelector("#mode023");
  sel.value = "wire";
  sel.dispatchEvent(new Event("change"));
  t.drawFrame();
  return { mode: sel.value, color: t.viewer090.wireColor(), background: t.viewer090.background };
});

// PNG export with the white background.
const expected = await page.evaluate(() => {
  const c = document.querySelector("#viewport");
  return { width: c.width, height: c.height };
});
if (await page.locator("#display090Pop").isHidden()) await page.click("#display090Btn");
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 30000 }),
  page.click("#display090Export"),
]);
const pngPath = path.join(os.tmpdir(), `cad-inspector-export-${Date.now()}.png`);
await download.saveAs(pngPath);
const buf = fs.readFileSync(pngPath);
const png = {
  file: path.basename(pngPath),
  bytes: buf.length,
  signature: buf.subarray(0, 8).toString("hex"),
  width: buf.readUInt32BE(16),
  height: buf.readUInt32BE(20),
  expected,
};
out.png = png;
fs.unlinkSync(pngPath);

// Persistence of background and global opacity.
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  t.viewer090.setBackground("white");
  t.viewer090.setGlobal(0.6);
});
await page.reload({ waitUntil: "load" });
await page.waitForTimeout(500);
out.steps.persistence = await page.evaluate(() => {
  const v = window.CADInspectorDisplay090.viewer;
  return { background: v.background, global: v.globalOpacity };
});

// Support copy buttons (BTC and Lightning) in About -> Credits.
await page.click("#about030Btn");
await page.click('[data-about-tab="credits"]');
const copyInfo = await page.evaluate(() =>
  [...document.querySelectorAll(".supportCopy")].map((b) => ({
    copy: b.dataset.copy,
    label: b.dataset.label,
    hasIcon: !!b.querySelector("svg"),
    title: b.title,
  })),
);
const copyResults = [];
for (const address of ["bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk", "albatross@cake.cash"]) {
  const sel = `.supportCopy[data-copy="${address}"]`;
  await page.click(sel);
  await page.waitForTimeout(150);
  copyResults.push(await page.evaluate((selector) => {
    const b = document.querySelector(selector);
    return b ? { text: b.textContent, copied: b.classList.contains("copied"), title: b.title } : null;
  }, sel));
}
out.steps.copy = { buttons: copyInfo, results: copyResults };
await page.keyboard.press("Escape");

// Clean state for subsequent runs.
await page.evaluate(() => {
  const v = window.CADInspectorDisplay090.viewer;
  v.setBackground("dark");
  v.setGlobal(1);
  v.clearOverrides();
  localStorage.removeItem("cadInspector.viewer.v1");
});

out.ok =
  out.steps.displayLayout &&
  out.steps.displayLayout.whiteSpace === "normal" &&
  out.steps.displayLayout.noteScrollWidth <= out.steps.displayLayout.noteClientWidth + 1 &&
  out.steps.displayLayout.noteRight <= out.steps.displayLayout.popRight + 1 &&
  out.steps.displayLayout.popOverflowX <= 1 &&
  out.steps.displayLayout.inViewerPanels === true &&
  out.steps.displayLayout.inRightSidebar === true &&
  out.steps.displayLayout.canvasWidth === out.steps.canvasWidthBefore &&
  out.steps.displayLayout.inspectorTop >= out.steps.displayLayout.panelBottom - 1 &&
  out.steps.pivotLayout &&
  out.steps.pivotLayout.whiteSpace === "normal" &&
  out.steps.pivotLayout.noteScrollWidth <= out.steps.pivotLayout.noteClientWidth + 1 &&
  out.steps.pivotLayout.noteRight <= out.steps.pivotLayout.popRight + 1 &&
  out.steps.pivotLayout.popOverflowX <= 1 &&
  out.steps.pivotLayout.displayHidden === true &&
  out.steps.pivotLayout.inViewerPanels === true &&
  out.steps.pivotLayout.inRightSidebar === true &&
  out.steps.pivotLayout.canvasWidth === out.steps.canvasWidthBefore &&
  out.steps.pivotLayout.inspectorTop >= out.steps.pivotLayout.panelBottom - 1 &&
  out.steps.opaque.useAlpha === false &&
  out.steps.half.useAlpha === true &&
  out.steps.half.hash !== out.steps.opaque.hash &&
  out.steps.halfUi.output === "50%" &&
  Math.abs(out.steps.halfUi.global - 0.5) < 1e-9 &&
  out.steps.zero.nonBg > 0 &&
  out.steps.zero.nonBg < out.steps.opaque.nonBg * 0.5 &&
  Math.abs(out.steps.bodyOverride.body0 - 0.25) < 1e-9 &&
  Math.abs(out.steps.bodyOverride.body1 - 1) < 1e-9 &&
  out.steps.bodyOverride.overrides === 1 &&
  out.steps.resetOnImport.overrides === 0 &&
  Math.abs(out.steps.resetOnImport.global - 1) < 1e-9 &&
  out.steps.resetOnImport.background === "dark" &&
  out.steps.white.corner.slice(0, 3).every((v) => v >= 250) &&
  out.steps.wire.color.every((v) => v === 0) &&
  out.png.signature === "89504e470d0a1a0a" &&
  out.png.width === expected.width &&
  out.png.height === expected.height &&
  out.png.bytes > 20000 &&
  out.steps.persistence.background === "white" &&
  Math.abs(out.steps.persistence.global - 0.6) < 1e-9 &&
  out.steps.copy &&
  out.steps.copy.buttons.length === 2 &&
  out.steps.copy.buttons.every((b) => b.hasIcon === true) &&
  out.steps.copy.buttons.some((b) => b.copy === "bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk" && b.label === "BTC address") &&
  out.steps.copy.buttons.some((b) => b.copy === "albatross@cake.cash" && b.label === "Lightning address") &&
  out.steps.copy.results[0]?.copied === true &&
  out.steps.copy.results[0]?.text === "✓" &&
  out.steps.copy.results[0]?.title === "BTC address copied" &&
  out.steps.copy.results[1]?.copied === true &&
  out.steps.copy.results[1]?.text === "✓" &&
  out.steps.copy.results[1]?.title === "Lightning address copied" &&
  errors.length === 0;

console.log(JSON.stringify(out, null, 2));
await browser.close();
if (!out.ok) process.exit(1);
