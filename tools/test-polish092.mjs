#!/usr/bin/env node
/**
 * V0.9.2 UI polish: symmetric gear, centered icons, shared close buttons and panel button alignment.
 */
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
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const consoleErrors = [];
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});

await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
await page.waitForTimeout(450);

const out = { html: path.basename(htmlPath), initial: null, views: null, panels: {}, modals: {}, errors, consoleErrors };

const svgInfo = (selector) => page.evaluate((sel) => {
  const s = document.querySelector(sel);
  if (!s) return null;
  const vb = s.viewBox.baseVal;
  const bb = s.getBBox();
  const sr = s.getBoundingClientRect();
  const br = s.closest("button")?.getBoundingClientRect();
  return {
    size: { width: sr.width, height: sr.height },
    viewBox: { cx: vb.x + vb.width / 2, cy: vb.y + vb.height / 2, x: vb.x, y: vb.y, width: vb.width, height: vb.height },
    bbox: { x: bb.x, y: bb.y, width: bb.width, height: bb.height, cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2 },
    bboxOffset: { x: (bb.x + bb.width / 2) - (vb.x + vb.width / 2), y: (bb.y + bb.height / 2) - (vb.y + vb.height / 2) },
    insideViewBox: bb.x >= vb.x && bb.y >= vb.y && bb.x + bb.width <= vb.x + vb.width && bb.y + bb.height <= vb.y + vb.height,
    buttonOffset: br ? { x: (sr.left + sr.width / 2) - (br.left + br.width / 2), y: (sr.top + sr.height / 2) - (br.top + br.height / 2) } : null,
    button: br ? { width: br.width, height: br.height } : null,
  };
}, selector);

const buttonMetrics = (rootSelector) => page.evaluate((sel) => {
  const root = document.querySelector(sel);
  if (!root) return [];
  return [...root.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0).map((b) => {
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    const svg = b.querySelector("svg");
    let content;
    if (svg) {
      const sr = svg.getBoundingClientRect();
      content = { kind: "svg", width: sr.width, height: sr.height, dx: (sr.left + sr.width / 2) - (r.left + r.width / 2), dy: (sr.top + sr.height / 2) - (r.top + r.height / 2) };
    } else {
      const range = document.createRange();
      range.selectNodeContents(b);
      const rr = range.getBoundingClientRect();
      content = { kind: "text", text: b.textContent.trim(), dx: (rr.left + rr.width / 2) - (r.left + r.width / 2), dy: (rr.top + rr.height / 2) - (r.top + r.height / 2) };
    }
    return {
      id: b.id || null, cls: b.className || "", text: b.textContent.trim(),
      rect: { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom },
      display: cs.display, textAlign: cs.textAlign,
      margin: [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].map((v) => parseFloat(v) || 0),
      content,
    };
  });
}, rootSelector);

const centeredOk = (b, limit = 0.6) => b && b.content && Math.abs(b.content.dx) <= limit && Math.abs(b.content.dy) <= limit;
const marginsZero = (b) => b && b.margin && b.margin.every((v) => Math.abs(v) <= 0.01);
const closeOk = (b, size, iconSize) => b && b.cls.includes("closeX092") && b.text === "" &&
  Math.abs(b.rect.width - size) <= 0.5 && Math.abs(b.rect.height - size) <= 0.5 &&
  b.display.includes("flex") && b.textAlign === "center" && marginsZero(b) &&
  b.content.kind === "svg" && Math.abs(b.content.width - iconSize) <= 0.5 && Math.abs(b.content.height - iconSize) <= 0.5 &&
  centeredOk(b, 0.1);

// Toolbar gear and Views cube geometry.
out.initial = {
  gear: await svgInfo("#settings032Btn > svg"),
  gearButtonText: await page.locator("#settings032Btn").textContent(),
  views: await svgInfo("#views022Btn > .toolViewCube092"),
  viewsButtonText: await page.locator("#views022Btn").textContent(),
};

// Views menu icons use the same recentered cube.
await page.click("#views022Btn");
await page.waitForTimeout(180);
out.views = await page.evaluate(() => {
  const menu = document.getElementById("views092Menu");
  return [...menu.querySelectorAll(".viewsMenuIco092")].map((s) => {
    const vb = s.viewBox.baseVal, bb = s.getBBox(), sr = s.getBoundingClientRect();
    return {
      size: { width: sr.width, height: sr.height },
      bboxOffset: { x: (bb.x + bb.width / 2) - (vb.x + vb.width / 2), y: (bb.y + bb.height / 2) - (vb.y + vb.height / 2) },
      insideViewBox: bb.x >= vb.x && bb.y >= vb.y && bb.x + bb.width <= vb.x + vb.width && bb.y + bb.height <= vb.y + vb.height,
    };
  });
});
await page.keyboard.press("Escape");
await page.waitForTimeout(150);

// Display panel.
await page.click("#display090Btn");
await page.waitForTimeout(170);
out.panels.display = await buttonMetrics("#display090Pop");
await page.click("#display090Close");
await page.waitForTimeout(150);

// Orbit point panel.
await page.click("#pivot091Btn");
await page.waitForTimeout(170);
out.panels.orbit = await buttonMetrics("#pivot091Pop");
await page.click("#pivot091Close");
await page.waitForTimeout(150);
out.panels.orbitHiddenAfterX = await page.evaluate(() => document.getElementById("pivot091Pop").hidden);

// Sections panel.
await page.click("#sections080Btn");
await page.waitForTimeout(170);
out.panels.sections = await buttonMetrics("#sections080Pop");
await page.click("#sections080Close");
await page.waitForTimeout(150);

// Lighting panel.
await page.click("#lighttoggle023");
await page.waitForTimeout(170);
out.panels.lighting = await buttonMetrics("#lightpop023");
await page.click("#lighting18Close");
await page.waitForTimeout(150);

// Settings modal: shared close + gear in title.
await page.click("#settings032Btn");
await page.waitForTimeout(170);
out.modals.settings = {
  buttons: await buttonMetrics("#settings032"),
  title: await page.evaluate(() => {
    const h = document.getElementById("settings032Title");
    const svg = h.querySelector("svg");
    const bb = svg?.getBBox(), vb = svg?.viewBox.baseVal;
    return {
      text: h.textContent.trim(),
      hasRawGear: h.textContent.includes("⚙"),
      gearOffset: bb && vb ? { x: (bb.x + bb.width / 2) - (vb.x + vb.width / 2), y: (bb.y + bb.height / 2) - (vb.y + vb.height / 2) } : null,
      gearSize: svg ? { width: svg.getBoundingClientRect().width, height: svg.getBoundingClientRect().height } : null,
    };
  }),
};
await page.click("#settings032Close");
await page.waitForTimeout(150);

// About modal: shared close.
await page.click("#about030Btn");
await page.waitForTimeout(170);
out.modals.about = { buttons: await buttonMetrics("#about030") };
await page.click("#about030Close");
await page.waitForTimeout(150);

const byId = (list, id) => list.find((b) => b.id === id);
const display = out.panels.display;
const orbit = out.panels.orbit;
const sections = out.panels.sections;
const lighting = out.panels.lighting;
const settings = out.modals.settings.buttons;
const about = out.modals.about.buttons;

const gear = out.initial.gear;
const gearOk = gear && out.initial.gearButtonText === "" &&
  Math.abs(gear.bboxOffset.x) <= 0.05 && Math.abs(gear.bboxOffset.y) <= 0.05 &&
  Math.abs(gear.bbox.width - gear.bbox.height) <= 0.05 && gear.insideViewBox &&
  Math.abs(gear.buttonOffset.x) <= 0.05 && Math.abs(gear.buttonOffset.y) <= 0.05 &&
  Math.abs(gear.size.width - 20) <= 0.5 && Math.abs(gear.size.height - 20) <= 0.5;
const views = out.initial.views;
const viewsOk = views && out.initial.viewsButtonText === "" &&
  Math.abs(views.bboxOffset.x) <= 0.05 && Math.abs(views.bboxOffset.y) <= 0.05 && views.insideViewBox &&
  Math.abs(views.buttonOffset.x) <= 0.05 && Math.abs(views.buttonOffset.y) <= 0.05 &&
  Array.isArray(out.views) && out.views.length === 7 &&
  out.views.every((v) => Math.abs(v.bboxOffset.x) <= 0.05 && Math.abs(v.bboxOffset.y) <= 0.05 && v.insideViewBox &&
    Math.abs(v.size.width - 30) <= 0.5 && Math.abs(v.size.height - 30) <= 0.5);

const displayText = ["Dark", "White", "Use global", "Clear overrides", "Export view as PNG"];
const displayOk = closeOk(byId(display, "display090Close"), 28, 14) &&
  display.every((b) => marginsZero(b) && b.textAlign === "center" && centeredOk(b)) &&
  displayText.every((txt) => display.some((b) => b.text === txt && centeredOk(b))) &&
  Math.abs(byId(display, "display090BodyReset").rect.width - byId(display, "display090Clear").rect.width) <= 1 &&
  display.filter((b) => b.text === "Dark" || b.text === "White").every((b) => Math.abs(b.rect.width - 117.5) <= 2);

const orbitText = ["Pick point in view", "Reset orbit point"];
const orbitOk = closeOk(byId(orbit, "pivot091Close"), 28, 14) && out.panels.orbitHiddenAfterX === true &&
  orbit.every((b) => marginsZero(b) && b.textAlign === "center" && centeredOk(b)) &&
  orbitText.every((txt) => orbit.some((b) => b.text === txt && centeredOk(b))) &&
  Math.abs(byId(orbit, "pivot091Pick").rect.width - byId(orbit, "pivot091Reset").rect.width) <= 1 &&
  Math.abs((byId(orbit, "pivot091Reset").rect.y - byId(orbit, "pivot091Pick").rect.bottom) - 6) <= 0.6;

const sectionSmall = sections.filter((b) => /^sections080[xyz](Minus|Plus|Flip)$/.test(b.id));
const sectionFoot = sections.filter((b) => /^sections080(Reset|Clear|Close)$/.test(b.id));
const sectionOk = sections.every((b) => marginsZero(b) && b.textAlign === "center" && centeredOk(b)) &&
  sectionSmall.length === 9 && sectionFoot.length === 3 &&
  sectionSmall.every((b) => Math.abs(b.rect.width - 24) <= 0.5 && Math.abs(b.rect.height - 24) <= 0.5 && b.display.includes("flex") && ["−", "+", "⇄"].includes(b.text)) &&
  sectionSmall.map((b) => b.text).join("") === "−+⇄−+⇄−+⇄" &&
  sectionFoot.every((b) => Math.abs(b.rect.height - 30) <= 0.5) &&
  Math.max(...sectionFoot.map((b) => b.rect.width)) - Math.min(...sectionFoot.map((b) => b.rect.width)) <= 1 &&
  Math.abs((sectionFoot[1].rect.x - sectionFoot[0].rect.right) - 7) <= 0.6 &&
  Math.abs((sectionFoot[2].rect.x - sectionFoot[1].rect.right) - 7) <= 0.6;

const lightingOk = lighting.length === 1 && closeOk(lighting[0], 28, 14);

const settingsClose = byId(settings, "settings032Close");
const aboutClose = byId(about, "about030Close");
const modalCloseOk = closeOk(settingsClose, 32, 16) && closeOk(aboutClose, 32, 16);
const settingsTitle = out.modals.settings.title;
const settingsTitleOk = settingsTitle.text === "Tessellation Settings" && !settingsTitle.hasRawGear &&
  settingsTitle.gearSize && Math.abs(settingsTitle.gearSize.width - 20) <= 0.5 && Math.abs(settingsTitle.gearSize.height - 20) <= 0.5 &&
  Math.abs(settingsTitle.gearOffset.x) <= 0.05 && Math.abs(settingsTitle.gearOffset.y) <= 0.05;

out.checks = { gearOk, viewsOk, displayOk, orbitOk, sectionOk, lightingOk, modalCloseOk, settingsTitleOk };
out.ok = Object.values(out.checks).every(Boolean) && errors.length === 0 && consoleErrors.length === 0;
console.log(JSON.stringify(out, null, 2));
await browser.close();
if (!out.ok) process.exit(1);
