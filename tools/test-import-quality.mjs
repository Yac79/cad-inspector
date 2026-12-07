#!/usr/bin/env node
/**
 * Large-model pre-import quality prompt: default Performance, preset/custom
 * validation, and cancel without importing.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "dist/CAD_Inspector_V0.8.1.html",
);
const stepPath = path.resolve(
  root,
  process.argv[3] || process.env.CAD_TEST_MODEL || "test-data/large-test-model.stp",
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
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
const beforeName = await page.evaluate(() => document.querySelector("#filename16").textContent);
await page.setInputFiles("#file", stepPath);
await page.locator("#importQuality033").waitFor({ state: "visible", timeout: 5000 });

const initial = await page.evaluate(() => ({
  preset: document.querySelector("#importQualityPreset033").value,
  linear: document.querySelector("#importQualityLinear033").value,
  angle: document.querySelector("#importQualityAngle033").value,
  info: document.querySelector("#importQualityInfo033").textContent,
  visible: !document.querySelector("#importQuality033").hidden,
  fileName: document.querySelector("#filename16").textContent,
}));
await page.selectOption("#importQualityPreset033", "precision");
const precision = await page.evaluate(() => ({
  preset: document.querySelector("#importQualityPreset033").value,
  linear: document.querySelector("#importQualityLinear033").value,
  angle: document.querySelector("#importQualityAngle033").value,
}));
await page.selectOption("#importQualityPreset033", "custom");
await page.fill("#importQualityLinear033", "0");
await page.click("#importQualityStart033");
const invalid = await page.evaluate(() => ({
  visible: !document.querySelector("#importQuality033").hidden,
  error: document.querySelector("#importQualityError033").textContent,
}));
await page.click("#importQualityCancel033");
const cancelled = await page.evaluate(() => ({
  hidden: document.querySelector("#importQuality033").hidden,
  status: document.querySelector("#status").textContent,
  fileName: document.querySelector("#filename16").textContent,
}));

await page.setInputFiles("#file", stepPath);
await page.locator("#importQuality033").waitFor({ state: "visible", timeout: 5000 });
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
const escaped = await page.evaluate(() => ({
  hidden: document.querySelector("#importQuality033").hidden,
  fileName: document.querySelector("#filename16").textContent,
}));

const initialOk = initial.visible && initial.preset === "performance" &&
  initial.linear === "0.1" && initial.angle === "10" &&
  /Performance tessellation is selected automatically/.test(initial.info);
const precisionOk = precision.preset === "precision" &&
  precision.linear === "0.02" && precision.angle === "1.5";
const invalidOk = invalid.visible && invalid.error.length > 0;
const cancelOk = cancelled.hidden && /Ready\./.test(cancelled.status) &&
  cancelled.fileName === beforeName;
const escapeOk = escaped.hidden && escaped.fileName === beforeName;
console.log(JSON.stringify({
  html: path.basename(htmlPath),
  initial,
  precision,
  invalid,
  cancelled,
  escaped,
  initialOk,
  precisionOk,
  invalidOk,
  cancelOk,
  escapeOk,
  errors,
  consoleErrors,
}, null, 2));
await browser.close();
if (!initialOk || !precisionOk || !invalidOk || !cancelOk || !escapeOk || errors.length || consoleErrors.length) process.exitCode = 1;
