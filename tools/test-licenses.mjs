#!/usr/bin/env node
/**
 * Verify the inline Licenses panel and offline behavior.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "dist/CAD_Inspector_V0.9.2.html");
const chromePath =
  process.env.BROWSER_PATH ||
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const requests = [];
const errors = [];
page.on("request", (r) => requests.push(r.url()));
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.click("#about030Btn");
await page.click("#about030Tab-licenses");
await page.waitForTimeout(300);

const data = await page.evaluate(() => {
  const section = document.getElementById("about030-licenses");
  const details = section ? [...section.querySelectorAll("details")] : [];
  const text = section?.textContent || "";
  return {
    visible: !!section && !section.hidden,
    tabCount: document.querySelectorAll(".about030Tabs [data-about-tab]").length,
    detailsCount: details.length,
    hasForkNotice: text.includes("Based on CAD Inspector, originally created/crafted by Ya³c."),
    hasGithub: text.includes("https://github.com/Yac79"),
    hasRepo: text.includes("https://github.com/Yac79/cad-inspector"),
    hasCommunityLicense: text.includes("CAD INSPECTOR COMMUNITY LICENSE 1.0"),
    hasOcct: text.includes("OpenCASCADE Technology 8.0.2"),
    hasOcctWasm: text.includes("occt-wasm 5.24.1"),
    hasRapidJson: text.includes("RapidJSON"),
    hasLgpl: text.includes("LGPL-2.1"),
    textLength: text.length,
  };
});
const link = page.locator("#about030-licenses a").first();
const linkBefore = await link.evaluate((el) => {
  const s = getComputedStyle(el);
  return { color: s.color, borderBottomStyle: s.borderBottomStyle, borderBottomColor: s.borderBottomColor };
});
await link.hover();
await page.waitForTimeout(300);
const linkHover = await link.evaluate((el) => {
  const s = getComputedStyle(el);
  return { color: s.color, borderBottomColor: s.borderBottomColor };
});
await page.click("#about030Tab-credits");
await page.waitForTimeout(200);
const credits = await page.evaluate(() => {
  const section = document.getElementById("about030-credits");
  const text = section?.textContent || "";
  const features = document.getElementById("about030-features")?.textContent || "";
  return {
    visible: !!section && !section.hidden,
    hasVersion: text.includes("CAD Inspector 0.9.2"),
    hasSupport: text.includes("bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk") &&
      text.includes("Optional support"),
    hasLightning: text.includes("albatross@cake.cash") && text.includes("Lightning"),
    hasCopyButtons: section?.querySelectorAll(".supportCopy").length === 2,
    hasNewFeatures: ["Dynamic sections (X/Y/Z)", "Cap cut", "Body translucency", "Viewport background", "PNG export", "Orbit point"].every((x) => features.includes(x)),
  };
});
console.log(JSON.stringify({ html: path.basename(htmlPath), data, credits, linkBefore, linkHover, requests: [...new Set(requests)], errors }, null, 2));
await page.screenshot({ path: path.join(root, "build", "licenses-panel.png") });
await browser.close();
if (!data.visible || data.detailsCount !== 7 || !data.hasRepo || !credits.visible ||
  !credits.hasVersion || !credits.hasSupport || !credits.hasLightning ||
  !credits.hasCopyButtons || !credits.hasNewFeatures || errors.length) process.exitCode = 1;
