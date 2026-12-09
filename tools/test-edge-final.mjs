#!/usr/bin/env node
/**
 * Production edge-selection smoke test: no test hooks.
 * Clicks a solid edge exactly in Distance, then in Angle, then a non-planar
 * edge with Tangent enabled. Coordinates are canvas-relative for the built-in
 * sample at the default 1440x1000 view.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "dist/CAD_Inspector_V0.9.0.html",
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
await page.waitForTimeout(500);

const box = await page.locator("#viewport").boundingBox();
const clickCanvas = (x, y) => page.mouse.click(box.x + x, box.y + y);
const result = () => page.locator("#measureResult5").textContent();

await page.selectOption("#measureMode5", "measure");
await page.waitForTimeout(200);
await clickCanvas(381, 513);
await page.waitForTimeout(1200);
const distanceLine = await result();
await page.click("#clearMeasure5").catch(() => undefined);
await clickCanvas(788.7136, 638.3732);
await page.waitForTimeout(1200);
const distanceEdge = await result();

await page.selectOption("#measureMode5", "angle");
await page.waitForTimeout(300);
await clickCanvas(381, 513);
await page.waitForTimeout(1200);
const angleLine = await result();
await page.click("#clearMeasure5").catch(() => undefined);
await clickCanvas(788.7136, 638.3732);
await page.waitForTimeout(1200);
const angleEdge = await result();

await page.click("#snapAll7");
await page.click("#snapNone7");
await page.click('#snapAngleButtons7 [data-snap="line"]');
await page.mouse.move(box.x + 306.94, box.y + 467.07);
await page.waitForTimeout(600);
const hoverVisible = await page.locator("#measureTooltip5").isVisible();
const hoverText = await page.locator("#measureTooltip5").textContent();
const hoverOk = hoverVisible && /Straight edge #16/.test(hoverText);
await page.click("#snapAll7");
await page.click('#snapAngleButtons7 [data-snap="tangent"]');

await page.click("#clearMeasure5").catch(() => undefined);
await clickCanvas(563, 523);
await page.waitForTimeout(1200);
const angleBsplineLine = await result();

await page.click("#clearMeasure5").catch(() => undefined);
await page.click('#snapAngleButtons7 [data-snap="tangent"]');
await page.click('#snapAngleButtons7 [data-snap="line"]');
await page.waitForTimeout(200);
const tangentCount = await page.locator("#snapCount7").textContent();
await clickCanvas(563, 523);
await page.waitForTimeout(1400);
const tangentEdge = await result();

const screenshot = path.join(root, "build", "edge-final-v081.png");
await page.screenshot({ path: screenshot });

const distanceLineOk = /A: edge #10/.test(distanceLine);
const distanceOk = /A: edge #30/.test(distanceEdge);
const angleLineOk = /A: Straight edge #10/.test(angleLine);
const angleOk = /A: Circular edge plane #30/.test(angleEdge);
const angleBsplineLineOk = /A: Straight edge #6/.test(angleBsplineLine);
const tangentOk = tangentCount === "5/6" && /A: Edge tangent #6/.test(tangentEdge);
console.log(JSON.stringify({
  html: path.basename(htmlPath),
  distanceLine,
  distanceEdge,
  angleLine,
  angleEdge,
  hoverText,
  angleBsplineLine,
  tangentCount,
  tangentEdge,
  distanceLineOk,
  distanceOk,
  angleLineOk,
  angleOk,
  hoverOk,
  angleBsplineLineOk,
  tangentOk,
  screenshot: path.relative(root, screenshot),
  errors,
  consoleErrors,
}, null, 2));
await browser.close();
if (!distanceLineOk || !distanceOk || !angleLineOk || !angleOk || !hoverOk || !angleBsplineLineOk || !tangentOk || errors.length || consoleErrors.length) process.exitCode = 1;
