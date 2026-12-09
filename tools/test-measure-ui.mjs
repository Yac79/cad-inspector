import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "dist/CAD_Inspector_V0.9.0.html");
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
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(500);

// Expand every body so all face rows are available.
const arrows = page.locator("button.nav15arrow");
for (let i = 0; i < await arrows.count(); i++) {
  const a = arrows.nth(i);
  if ((await a.getAttribute("aria-expanded")) === "false") await a.click();
}
await page.waitForTimeout(500);

const faceButtons = await page.evaluate(() =>
  [...document.querySelectorAll('#tree button[id^="f"]')].map((b) => ({
    id: b.id,
    text: b.textContent.trim(),
    hidden: !!b.closest("[hidden]"),
  })),
);

await page.selectOption("#measureMode5", "measure");
await page.waitForTimeout(200);

const pairs = [[0, 1], [0, 5], [0, 10], [0, 20], [1, 10], [5, 10], [10, 20]];
const results = [];
for (const [a, b] of pairs) {
  await page.click("#clearMeasure5").catch(() => undefined);
  await page.click(`#f${a}`).catch(() => undefined);
  await page.waitForTimeout(150);
  await page.click(`#f${b}`).catch(() => undefined);
  await page
    .waitForFunction(() => !/Calculating/i.test(document.querySelector("#measureResult5")?.textContent || ""), null, { timeout: 30000 })
    .catch(() => undefined);
  await page.waitForTimeout(200);
  const text = await page.locator("#measureResult5").textContent();
  results.push({ a, b, text });
}

const data = await page.evaluate(() => ({
  measure: document.querySelector("#measureResult5")?.textContent,
  status: document.querySelector("#status")?.textContent,
}));
console.log(JSON.stringify({ html: path.basename(htmlPath), faceButtons, pairs: results, data, errors }, null, 2));
await page.screenshot({ path: path.join(root, "build", `measure-ui-${path.basename(htmlPath, ".html")}.png`) });
await browser.close();
