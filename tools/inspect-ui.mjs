import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = process.argv[2] || path.join(root, "dist", "CAD_Inspector_V0.9.0.html");
const chromePath = "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e)));
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.waitForTimeout(2000);
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(1000);
const data = await page.evaluate(() => ({
  status: document.querySelector("#status")?.textContent,
  tree: document.querySelector("#tree")?.innerHTML,
  measureOptions: [...document.querySelectorAll("#measureMode5 option")].map((o) => ({ value: o.value, text: o.textContent })),
  snapPanel: { title: document.querySelector("#snapTitleText7")?.textContent, count: document.querySelector("#snapCount7")?.textContent, buttons: [...document.querySelectorAll("#snapButtons7 [data-snap]")].filter((b) => !b.hidden).map((b) => b.dataset.snap) },
  measureResult: document.querySelector("#measureResult5")?.textContent,
  treeButtons: [...document.querySelectorAll("#tree button")].slice(0, 40).map((b) => ({ id: b.id, text: b.textContent, cls: b.className })),
}));
console.log(JSON.stringify(data, null, 2));
await page.screenshot({ path: path.join(root, "build", "inspect-sample.png") });
await browser.close();
