#!/usr/bin/env node
/**
 * Browser smoke test for a built single-file CAD Inspector.
 *
 * Usage:
 *   node tools/smoke.mjs [html-file] [step-file]
 *
 * Uses the locally installed Chrome (no Playwright browser download).
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "dist/CAD_Inspector_V0.9.0.html");
const stepPath = path.resolve(root, process.argv[3] || process.env.CAD_TEST_MODEL || "test-data/large-test-model.stp");
const chromePath =
  process.env.BROWSER_PATH ||
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

if (!fs.existsSync(htmlPath)) throw new Error(`HTML not found: ${htmlPath}`);
if (!fs.existsSync(stepPath)) throw new Error(`STEP not found: ${stepPath}`);
if (!fs.existsSync(chromePath)) throw new Error(`Chrome not found: ${chromePath}`);

const consoleMessages = [];
const pageErrors = [];
const requestUrls = [];

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: [
    "--allow-file-access-from-files",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--ignore-gpu-blocklist",
    "--disable-dev-shm-usage",
  ],
});

const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: false,
});
const page = await context.newPage();
page.on("console", (msg) => consoleMessages.push({ type: msg.type(), text: msg.text() }));
page.on("pageerror", (err) => pageErrors.push(String(err?.stack || err)));
page.on("request", (req) => requestUrls.push(req.url()));

const htmlUrl = new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href;
console.log(`Opening ${htmlUrl}`);
await page.goto(htmlUrl, { waitUntil: "load", timeout: 120000 });

// The worker may take a few seconds to compile the WASM.
await page.waitForFunction(
  () => {
    const status = document.querySelector("#status")?.textContent || "";
    return !/Ready\. Open a STEP file/i.test(status) || document.querySelector("#tree")?.children.length > 0;
  },
  null,
  { timeout: 180000 },
).catch(() => undefined);

const before = await page.evaluate(() => ({
  status: document.querySelector("#status")?.textContent || "",
  log: document.querySelector("#log")?.textContent || "",
  treeChildren: document.querySelector("#tree")?.children.length || 0,
  workerDiag: document.querySelector("#workerDiag8")?.textContent || "",
}));

console.log("Initial state:", JSON.stringify(before, null, 2));

console.log(`Setting STEP file: ${stepPath}`);
await page.setInputFiles("#file", stepPath);
await page.locator("#importQualityStart033").waitFor({ state: "visible", timeout: 3000 }).then(() => page.click("#importQualityStart033")).catch(() => undefined);

await page.waitForFunction(
  () => {
    const status = document.querySelector("#status")?.textContent || "";
    return /faces .* triangles|STL · Mesh|Error:|ERRORE/i.test(status) ||
      document.querySelector("#tree")?.children.length > 1 ||
      (document.querySelector("#meshTree037")?.textContent || "").includes("triangles");
  },
  null,
  { timeout: 300000 },
);

// Give the renderer a moment to finish the post-import UI updates.
await page.waitForTimeout(1500);

const after = await page.evaluate(() => ({
  status: document.querySelector("#status")?.textContent || "",
  log: document.querySelector("#log")?.textContent || "",
  treeChildren: document.querySelector("#tree")?.children.length || 0,
  treeText: (document.querySelector("#tree")?.textContent || "").slice(0, 1000),
  workerDiag: document.querySelector("#workerDiag8")?.textContent || "",
  progressHidden: document.querySelector("#progress5")?.hidden,
}));

const screenshotPath = path.join(root, "build", `smoke-${path.basename(htmlPath, ".html")}.png`);
await page.screenshot({ path: screenshotPath, fullPage: false }).catch(() => undefined);

const report = {
  html: path.relative(root, htmlPath),
  step: path.relative(root, stepPath),
  before,
  after,
  screenshot: path.relative(root, screenshotPath),
  console: consoleMessages,
  pageErrors,
  requestUrls: [...new Set(requestUrls)],
};

console.log(JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(root, "build", "last-smoke.json"), JSON.stringify(report, null, 2) + "\n", "utf8");

await browser.close();

const failed =
  pageErrors.length > 0 ||
  /Error:|ERRORE/i.test(after.status) ||
  !(/faces .* triangles/i.test(after.status) || /STL · Mesh/i.test(after.status));
if (failed) process.exitCode = 1;
