#!/usr/bin/env node
/**
 * Production-build angle snap smoke test: no test hooks.
 * Checks the Snap Angle panel and cone-axis/plane tree selection.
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
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(400);
await page.selectOption("#measureMode5", "angle");
await page.waitForTimeout(300);

const panel = await page.evaluate(() => ({
  visible: !document.querySelector("#snapPanel7").hidden,
  title: document.querySelector("#snapTitleText7").textContent,
  count: document.querySelector("#snapCount7").textContent,
  buttons: document.querySelectorAll("#snapAngleButtons7 [data-snap]").length,
  filterPresent: !!document.querySelector("#measureFilter5"),
  worldVisible: !document.querySelector("#snapWorld7").hidden,
  worldToggleVisible: !document.querySelector("#snapWorldToggle7").hidden,
  directionVisible: !document.querySelector("#snapDirection7").hidden,
  normalPressed: document.querySelector('#snapAngleButtons7 [data-snap="normal"]').getAttribute("aria-pressed"),
  tangentPressed: document.querySelector('#snapAngleButtons7 [data-snap="tangent"]').getAttribute("aria-pressed"),
}));

const arrows = page.locator("button.nav15arrow");
for (let i = 0; i < await arrows.count(); i++) {
  const arrow = arrows.nth(i);
  if ((await arrow.getAttribute("aria-expanded")) === "false") await arrow.click();
}
await page.waitForTimeout(300);
await page.click("#f14");
await page.waitForTimeout(900);
await page.click("#f3");
await page.waitForTimeout(1200);
const result = await page.locator("#measureResult5").textContent();

await page.click("#clearMeasure5");
await page.click("#snapAll7");
await page.click("#f14");
await page.waitForTimeout(900);
await page.click("#snapWorldToggle7");
await page.click('#snapWorld7 [data-world="0"]');
await page.waitForTimeout(1100);
const worldResult = await page.locator("#measureResult5").textContent();

await page.click("#clearMeasure5");
await page.click("#snapWorldToggle7");
await page.click('#snapWorld7 [data-world="0"]');
await page.click("#f3");
await page.waitForTimeout(1200);
const dualResult = await page.locator("#measureResult5").textContent();
await page.click("#clearMeasure5");
await page.waitForTimeout(200);
const worldClosed = await page.evaluate(() => document.querySelector("#snapWorld7").hidden &&
  document.querySelector("#snapWorldToggle7").getAttribute("aria-expanded") === "false");

await page.click("#snapDirection7");
await page.waitForTimeout(200);
const guideShown = await page.evaluate(() => !document.querySelector("#guide7").hidden &&
  /first point/i.test(document.querySelector("#guideText7").textContent));
await page.click("#guideCancel7");
await page.waitForTimeout(200);
const guideHidden = await page.evaluate(() => document.querySelector("#guide7").hidden);

const screenshot = path.join(root, "build", "angle-final-v081.png");
await page.screenshot({ path: screenshot });

const panelOk = panel.visible && panel.title === "⌖ Snap Angle" &&
  panel.count === "5/6" && panel.buttons === 6 && panel.filterPresent === false &&
  panel.worldVisible === false && panel.worldToggleVisible && panel.directionVisible &&
  panel.normalPressed === "true" && panel.tangentPressed === "false";
const resultOk = result.includes("Cone axis #15") &&
  result.includes("Planar face #4") && result.includes("0.0000°");
const worldOk = worldResult.includes("World X axis") && /[\d.]+°/.test(worldResult);
const dualOk = dualResult.includes("World axis vs plane") && dualResult.includes("normal") && worldClosed;
console.log(JSON.stringify({
  html: path.basename(htmlPath),
  panel,
  result,
  worldResult,
  dualResult,
  worldClosed,
  guideShown,
  guideHidden,
  panelOk,
  resultOk,
  worldOk,
  dualOk,
  screenshot: path.relative(root, screenshot),
  errors,
  consoleErrors,
}, null, 2));
await browser.close();
if (!panelOk || !resultOk || !worldOk || !dualOk || !guideShown || !guideHidden || errors.length || consoleErrors.length) process.exitCode = 1;
