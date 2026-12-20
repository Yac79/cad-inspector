#!/usr/bin/env node
/**
 * V0.9.2: Lighting panel docked in the right sidebar, mutual exclusion and controls.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { imageDiff } from "./png-stats.mjs";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "build/archive/CAD_Inspector_V0.9.2_BUILD1_TEST.html");
const stlPath = path.resolve(process.argv[3] || path.join(root, "..", "cad-portable", "samples", "cubo.stl"));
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
await page.waitForTimeout(400);

const out = {
  html: path.basename(htmlPath),
  initial: null,
  layouts: {},
  outside: null,
  mutual: { steps: [], final: null },
  render: { nav: {} },
  stl: null,
  errors,
  consoleErrors,
};

const measure = () => page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  };
  const pop = document.getElementById("lightpop023");
  const side = document.querySelector("aside.side.right");
  const vp = document.getElementById("viewport");
  const panels = document.getElementById("viewerPanels");
  const measurePanel = document.getElementById("measurePanel5");
  const props = document.getElementById("props");
  const btn = document.getElementById("lighttoggle023");
  const close = document.getElementById("lighting18Close");
  const title = document.getElementById("lighting18Title");
  const p = box(pop), s = box(side), v = box(vp), m = box(measurePanel);
  const cs = getComputedStyle(pop);
  return {
    hidden: pop.hidden,
    expanded: btn.getAttribute("aria-expanded"),
    activeId: document.activeElement?.id || null,
    inViewerPanels: pop.parentElement?.id === "viewerPanels",
    inSidebar: !!pop.closest("aside.side.right"),
    viewerPanel: pop.classList.contains("viewerPanel"),
    role: pop.getAttribute("role"),
    labelledby: pop.getAttribute("aria-labelledby"),
    titleText: title?.textContent || "",
    closeLabel: close?.getAttribute("aria-label") || "",
    button: {
      width: box(btn).width, height: box(btn).height, title: btn.title,
      aria: btn.getAttribute("aria-label"), controls: btn.getAttribute("aria-controls"),
      haspopup: btn.hasAttribute("aria-haspopup"),
    },
    pop: p, side: s, viewport: v, panels: box(panels), measurePanel: m, props: box(props),
    canvasWidth: v.width,
    style: { position: cs.position, boxShadow: cs.boxShadow, width: cs.width },
    sidebar: {
      scrollTop: side.scrollTop, clientHeight: side.clientHeight, scrollHeight: side.scrollHeight,
      clientWidth: side.clientWidth, scrollWidth: side.scrollWidth,
    },
    popOverflowX: pop.scrollWidth - pop.clientWidth,
    bodyOverflowX: document.documentElement.scrollWidth - innerWidth,
    noCanvasOverlap: p.width === 0 || p.left >= v.right - 1,
    insideSidebar: p.width === 0 || (p.left >= s.left - 1 && p.right <= s.right + 1),
    inspectorBelow: p.width === 0 || m.top >= p.bottom + 6,
    popFullyVisible: p.width === 0 || (p.top >= s.top && p.bottom <= s.bottom),
  };
});

const panelState = () => page.evaluate(() => {
  const ids = { display: "display090Pop", pivot: "pivot091Pop", sections: "sections080Pop", lighting: "lightpop023" };
  const btns = { display: "display090Btn", pivot: "pivot091Btn", sections: "sections080Btn", lighting: "lighttoggle023" };
  const visible = Object.entries(ids).filter(([, id]) => !document.getElementById(id).hidden).map(([k]) => k);
  const expanded = Object.fromEntries(Object.entries(btns).map(([k, id]) => [k, document.getElementById(id).getAttribute("aria-expanded")]));
  return {
    visible, expanded,
    viewsOpen: !document.getElementById("views092Menu").hidden,
    activeId: document.activeElement?.id || null,
  };
});

const layoutOkOpen = (l) =>
  l.hidden === false && l.expanded === "true" && l.activeId === "lighting18Close" &&
  l.inViewerPanels && l.inSidebar && l.viewerPanel && l.role === "dialog" &&
  l.labelledby === "lighting18Title" && l.titleText === "Lighting" && l.closeLabel === "Close lighting settings" &&
  l.noCanvasOverlap && l.insideSidebar && l.inspectorBelow && l.popFullyVisible &&
  l.popOverflowX <= 1 && l.bodyOverflowX <= 1 && l.sidebar.scrollWidth <= l.sidebar.clientWidth + 1 &&
  l.style.position === "static" && l.style.boxShadow === "none" &&
  l.pop.width > 200 && l.pop.width <= l.side.width && l.panels.height > 100;

out.initial = await measure();

// Load the sample model for real Geometry Inspector content and lighting checks.
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(650);

// 1440x1000: docked panel, no overlap, canvas width unchanged, outside click does not close.
out.layouts.closed1440 = await measure();
await page.click("#lighttoggle023");
await page.waitForTimeout(240);
out.layouts.open1440 = await measure();
const vpBox = await page.locator("#viewport").boundingBox();
await page.mouse.click(vpBox.x + vpBox.width * 0.86, vpBox.y + vpBox.height * 0.62);
await page.waitForTimeout(180);
await page.mouse.move(vpBox.x + vpBox.width * 0.45, vpBox.y + vpBox.height * 0.55);
await page.mouse.down();
await page.mouse.move(vpBox.x + vpBox.width * 0.45 + 45, vpBox.y + vpBox.height * 0.55 + 15, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(320);
out.outside = { measure: await measure(), state: await panelState() };
await page.click("#lighting18Close");
await page.waitForTimeout(200);
out.layouts.closeX = await measure();

// 1920x1080: same layout and toggle close/focus return.
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(260);
out.layouts.closed1920 = await measure();
await page.click("#lighttoggle023");
await page.waitForTimeout(240);
out.layouts.open1920 = await measure();
await page.click("#lighttoggle023");
await page.waitForTimeout(200);
out.layouts.closeToggle = await measure();

// Short viewport: the right sidebar scrolls, panel stays docked and Esc closes/focuses toggle.
await page.setViewportSize({ width: 1440, height: 560 });
await page.waitForTimeout(260);
out.layouts.closed560 = await measure();
await page.click("#lighttoggle023");
await page.waitForTimeout(240);
out.layouts.open560 = await measure();
out.layouts.scroll560 = await page.evaluate(() => {
  const side = document.querySelector("aside.side.right");
  const before = side.scrollTop;
  side.scrollTop = side.scrollHeight;
  return {
    before, after: side.scrollTop, scrollHeight: side.scrollHeight, clientHeight: side.clientHeight,
    panelHidden: document.getElementById("lightpop023").hidden,
    closeVisible: document.getElementById("lighting18Close").getBoundingClientRect().height > 0,
  };
});
await page.keyboard.press("Escape");
await page.waitForTimeout(220);
out.layouts.closeEscape = await measure();
await page.evaluate(() => {
  document.querySelector("aside.side.right").scrollTop = 0;
  document.activeElement?.blur();
});
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(280);

// Mutual exclusion matrix between Display, Orbit point, Sections, Lighting and Views.
const transition = async (name, selector, expectedPanel, expectViews = false) => {
  await page.click(selector);
  await page.waitForTimeout(190);
  const s = await panelState();
  const expectedVisible = expectedPanel ? [expectedPanel] : [];
  const ok = s.visible.length === expectedVisible.length &&
    expectedVisible.every((p) => s.visible.includes(p)) &&
    s.viewsOpen === expectViews &&
    Object.entries(s.expanded).every(([k, v]) => v === String(k === expectedPanel));
  out.mutual.steps.push({ name, ...s, ok });
};
await transition("display-open", "#display090Btn", "display");
await transition("lighting-closes-display", "#lighttoggle023", "lighting");
await transition("pivot-closes-lighting", "#pivot091Btn", "pivot");
await transition("lighting-closes-pivot", "#lighttoggle023", "lighting");
await transition("sections-closes-lighting", "#sections080Btn", "sections");
await transition("lighting-closes-sections", "#lighttoggle023", "lighting");
await transition("views-closes-lighting", "#views022Btn", null, true);
await transition("lighting-closes-views", "#lighttoggle023", "lighting");
await transition("display-closes-lighting", "#display090Btn", "display");
await transition("lighting-closes-display-2", "#lighttoggle023", "lighting");
await transition("pivot-closes-lighting-2", "#pivot091Btn", "pivot");
await transition("lighting-closes-pivot-2", "#lighttoggle023", "lighting");
await transition("sections-closes-lighting-2", "#sections080Btn", "sections");
await transition("lighting-closes-sections-2", "#lighttoggle023", "lighting");
await transition("views-closes-lighting-2", "#views022Btn", null, true);
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
out.mutual.final = await panelState();

// Lighting controls keep working while the panel stays docked; compare viewport renders.
await page.click("#restore023");
await page.waitForTimeout(350);
await page.click("#lighttoggle023");
await page.waitForTimeout(240);
const nav = () => page.evaluate(() => {
  const n = window.CADInspector022.nav;
  return { lights: n.lights.slice(), exposure: n.exposure, adaptive: n.adaptive };
});
const shot = async () => {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(340);
  return await page.locator("#viewport").screenshot();
};
const diff = (a, b) => {
  const d = imageDiff(a, b);
  return { changedFraction: d.changedFraction, meanDiff: d.meanDiff };
};
const renderStart = await measure();
const base = await shot();
out.render.base = diff(base, base);
await page.uncheck("#light-0");
await page.waitForTimeout(320);
out.render.keyOff = { nav: await nav(), checked: await page.isChecked("#light-0"), diff: diff(base, await shot()) };
await page.check("#light-0");
await page.waitForTimeout(320);
out.render.keyOn = { nav: await nav(), diff: diff(base, await shot()) };
await page.uncheck("#light-1");
await page.waitForTimeout(320);
out.render.fillOff = { nav: await nav(), checked: await page.isChecked("#light-1"), diff: diff(base, await shot()) };
await page.check("#light-1");
await page.waitForTimeout(320);
out.render.fillOn = { nav: await nav() };
await page.uncheck("#light-2");
await page.waitForTimeout(320);
out.render.accentOff = { nav: await nav(), checked: await page.isChecked("#light-2"), diff: diff(base, await shot()) };
await page.check("#light-2");
await page.waitForTimeout(320);
out.render.accentOn = { nav: await nav() };
await page.evaluate(() => {
  const el = document.getElementById("exposure022");
  el.value = "150";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(340);
out.render.exposure150 = { nav: await nav(), output: await page.locator("#expval022").textContent(), diff: diff(base, await shot()) };
await page.evaluate(() => {
  const el = document.getElementById("exposure022");
  el.value = "100";
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(320);
out.render.exposure100 = { nav: await nav(), output: await page.locator("#expval022").textContent() };
await page.uncheck("#adaptive022");
await page.waitForTimeout(160);
out.render.adaptiveOff = { nav: await nav(), checked: await page.isChecked("#adaptive022") };
await page.check("#adaptive022");
await page.waitForTimeout(160);
out.render.adaptiveOn = { nav: await nav(), checked: await page.isChecked("#adaptive022") };
out.render.panelAfter = await measure();
out.render.canvasWidthStable = Math.abs(renderStart.canvasWidth - out.render.panelAfter.canvasWidth) < 0.5;

// STL mode closes and hides Lighting; returning to STEP must not reopen it.
if (fs.existsSync(stlPath)) {
  const beforeStl = await panelState();
  await page.setInputFiles("#file", stlPath);
  await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
  await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(650);
  const stlState = () => page.evaluate(() => {
    const btn = document.getElementById("lighttoggle023");
    const pop = document.getElementById("lightpop023");
    const vis = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0; };
    const side = document.querySelector("aside.side.right");
    return {
      mesh: document.body.classList.contains("mesh037"),
      buttonVisible: vis(btn), panelHidden: pop.hidden, panelDisplay: getComputedStyle(pop).display,
      expanded: btn.getAttribute("aria-expanded"),
      visiblePanels: [...document.querySelectorAll("#viewerPanels .viewerPanel")].filter((p) => !p.hidden).map((p) => p.id),
      sideOverflowX: side.scrollWidth - side.clientWidth,
      button: { width: btn.getBoundingClientRect().width, height: btn.getBoundingClientRect().height },
    };
  });
  out.stl = { before: beforeStl, afterStl: await stlState() };
  await page.click("#sampleModel");
  await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
  await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  out.stl.backToBrep = await stlState();
} else {
  out.stl = { skipped: true, reason: `STL fixture not found: ${stlPath}` };
}

const l0 = out.layouts;
const layoutOpenOk = layoutOkOpen(l0.open1440) && layoutOkOpen(l0.open1920) && layoutOkOpen(l0.open560);
const canvasStable = Math.abs(l0.closed1440.canvasWidth - l0.open1440.canvasWidth) < 0.5 &&
  Math.abs(l0.closed1920.canvasWidth - l0.open1920.canvasWidth) < 0.5 &&
  Math.abs(l0.closed560.canvasWidth - l0.open560.canvasWidth) < 0.5;
const closeOk = l0.closeX.hidden === true && l0.closeX.expanded === "false" && l0.closeX.activeId === "lighttoggle023" &&
  l0.closeToggle.hidden === true && l0.closeToggle.expanded === "false" && l0.closeToggle.activeId === "lighttoggle023" &&
  l0.closeEscape.hidden === true && l0.closeEscape.expanded === "false" && l0.closeEscape.activeId === "lighttoggle023";
const outsideOk = out.outside.state.visible.join(",") === "lighting" && out.outside.state.expanded.lighting === "true" &&
  out.outside.measure.hidden === false && out.outside.measure.expanded === "true" && out.outside.measure.noCanvasOverlap;
const scrollOk = l0.open560.sidebar.scrollHeight > l0.open560.sidebar.clientHeight &&
  out.layouts.scroll560.after > 0 && out.layouts.scroll560.after > out.layouts.scroll560.before &&
  out.layouts.scroll560.panelHidden === false && out.layouts.scroll560.closeVisible;
const initialOk = out.initial.hidden === true && out.initial.expanded === "false" &&
  out.initial.inViewerPanels && out.initial.inSidebar && out.initial.viewerPanel &&
  out.initial.role === "dialog" && out.initial.labelledby === "lighting18Title" &&
  out.initial.titleText === "Lighting" && out.initial.closeLabel === "Close lighting settings" &&
  out.initial.button.width === 38 && out.initial.button.height === 38 &&
  out.initial.button.title === "Lighting" && out.initial.button.aria === "Lighting" &&
  out.initial.button.controls === "lightpop023" && out.initial.button.haspopup === false;
const mutualOk = out.mutual.steps.length === 15 && out.mutual.steps.every((s) => s.ok) &&
  out.mutual.final.visible.length === 0 && out.mutual.final.viewsOpen === false &&
  Object.values(out.mutual.final.expanded).every((v) => v === "false");
const r = out.render;
const renderOk = r.keyOff.checked === false && r.keyOff.nav.lights.join(",") === "false,true,true" &&
  r.keyOff.diff.changedFraction > 0.005 &&
  r.keyOn.nav.lights.join(",") === "true,true,true" && r.keyOn.diff.changedFraction < 0.02 &&
  r.fillOff.checked === false && r.fillOff.nav.lights.join(",") === "true,false,true" &&
  r.fillOff.diff.changedFraction > 0.002 &&
  r.fillOn.nav.lights.join(",") === "true,true,true" &&
  r.accentOff.checked === false && r.accentOff.nav.lights.join(",") === "true,true,false" &&
  r.accentOff.diff.changedFraction > 0.001 &&
  r.accentOn.nav.lights.join(",") === "true,true,true" &&
  r.exposure150.nav.exposure === 150 && r.exposure150.output === "150%" && r.exposure150.diff.changedFraction > 0.005 &&
  r.exposure100.nav.exposure === 100 && r.exposure100.output === "100%" &&
  r.adaptiveOff.nav.adaptive === false && r.adaptiveOff.checked === false &&
  r.adaptiveOn.nav.adaptive === true && r.adaptiveOn.checked === true &&
  r.panelAfter.hidden === false && r.panelAfter.expanded === "true" && r.panelAfter.noCanvasOverlap &&
  r.canvasWidthStable;
let stlOk = true;
if (out.stl && !out.stl.skipped) {
  const a = out.stl.afterStl, b = out.stl.backToBrep;
  stlOk = out.stl.before.visible.join(",") === "lighting" &&
    a.mesh && !a.buttonVisible && a.panelHidden === true && a.panelDisplay === "none" &&
    a.expanded === "false" && a.visiblePanels.length === 0 && a.sideOverflowX <= 1 &&
    b.mesh === false && b.buttonVisible && b.panelHidden === true && b.expanded === "false" &&
    b.visiblePanels.length === 0 && Math.abs(b.button.width - 38) < 1 && Math.abs(b.button.height - 38) < 1;
}

out.checks = { initialOk, layoutOpenOk, canvasStable, closeOk, outsideOk, scrollOk, mutualOk, renderOk, stlOk };
out.ok = Object.values(out.checks).every(Boolean) && errors.length === 0 && consoleErrors.length === 0;
console.log(JSON.stringify(out, null, 2));
await browser.close();
if (!out.ok) process.exit(1);
