#!/usr/bin/env node
/**
 * V0.9.2: compact icon toolbar, native-select icon overlays and dynamic hover labels.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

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
await page.evaluate(() => {
  window.__tb = {
    box(el) {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom, top: r.top, left: r.left };
    },
    iconState(id) {
      const sel = document.getElementById(id);
      const wrap = sel.closest(".toolSel092");
      return {
        value: sel.value,
        title: sel.title,
        aria: sel.getAttribute("aria-label"),
        wrapValue: wrap?.dataset.value ?? null,
        icons: [...wrap.querySelectorAll(".toolIco092")]
          .filter((e) => getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0)
          .map((e) => e.dataset.icon),
      };
    },
    viewState() {
      const sel = document.getElementById("views022");
      const wrap = document.getElementById("views022Wrap");
      const btn = document.getElementById("views022Btn");
      const menu = document.getElementById("views092Menu");
      const faces = [...btn.querySelectorAll(".viewFace092")]
        .filter((e) => getComputedStyle(e).display !== "none")
        .map((e) => ({ face: e.dataset.face, fill: getComputedStyle(e).fill }));
      const br = btn.getBoundingClientRect();
      const ir = btn.querySelector(".toolViewCube092").getBoundingClientRect();
      return {
        value: sel.value,
        view: wrap.dataset.view,
        title: btn.title,
        aria: btn.getAttribute("aria-label"),
        expanded: btn.getAttribute("aria-expanded"),
        faces: faces.map((f) => f.face),
        faceFill: faces[0]?.fill ?? null,
        restore: document.getElementById("restore023").title,
        menuHidden: menu.hidden,
        activeId: document.activeElement?.id || null,
        activeView: document.activeElement?.dataset?.view || null,
        currentRows: [...menu.querySelectorAll(".is-current")].map((r) => r.dataset.view),
        btnWidth: br.width,
        btnHeight: br.height,
        icon: { width: ir.width, height: ir.height, display: getComputedStyle(btn.querySelector(".toolViewCube092")).display },
      };
    },
    layout() {
      const tb = document.querySelector(".toolbar031");
      const tr = tb.getBoundingClientRect();
      const toolbarIds = [
        "open16", "sampleModel", "fit",
        "meshMode037", "meshFilter037", "meshUnit037", "meshClear037",
        "measureMode5Wrap", "clearMeasure5",
        "colorMode024Wrap", "mode023Wrap", "views022Wrap",
        "wcs025Btn", "sections080Btn", "lighttoggle023",
      ];
      const controls = toolbarIds.map((id) => {
        const el = document.getElementById(id);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const visible = cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
        if (!visible) return { id, visible: false };
        const isViews = id === "views022Wrap";
        const target = isViews ? el.querySelector("#views022Btn") : el.matches(".toolSel092") ? el.querySelector("select") : el;
        const hitEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const hit = hitEl === target || target.contains(hitEl) || hitEl === el;
        const inside = r.left >= tr.left - 1 && r.right <= tr.right + 1 && r.top >= tr.top - 1 && r.bottom <= tr.bottom + 1;
        const svg = isViews ? el.querySelector(".toolViewCube092") : el.matches(".toolSel092") ? el.querySelector(".toolIco092") : el.querySelector(":scope > svg");
        const s = svg ? svg.getBoundingClientRect() : null;
        return {
          id, visible, hit, inside,
          x: r.x, y: r.y, width: r.width, height: r.height, right: r.right,
          icon: s ? { width: s.width, height: s.height, display: getComputedStyle(svg).display } : null,
          title: target.title,
          aria: target.getAttribute("aria-label"),
        };
      });
      const headerBtn = (id) => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        const svg = el.querySelector(":scope > svg");
        const s = svg?.getBoundingClientRect();
        return {
          id, width: r.width, height: r.height, text: el.textContent.trim(),
          title: el.title, aria: el.getAttribute("aria-label"),
          svg: s ? { width: s.width, height: s.height } : null,
        };
      };
      const open = document.getElementById("open16").getBoundingClientRect();
      const name = document.getElementById("filename16");
      const nr = name.getBoundingClientRect();
      return {
        viewport: [innerWidth, innerHeight],
        headerHeight: document.querySelector("header").getBoundingClientRect().height,
        toolbar: {
          left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom,
          clientWidth: tb.clientWidth, scrollWidth: tb.scrollWidth,
          overflowX: tb.scrollWidth - tb.clientWidth,
        },
        controls,
        settings: headerBtn("settings032Btn"),
        about: headerBtn("about030Btn"),
        filename: {
          text: name.textContent,
          title: name.title,
          gap: nr.left - open.right,
          centerDelta: Math.abs((nr.top + nr.height / 2) - (open.top + open.height / 2)),
          width: nr.width,
          visible: getComputedStyle(name).display !== "none" && nr.width > 0,
        },
      };
    },
  };
});

const out = {
  html: path.basename(htmlPath),
  layouts: {},
  options: null,
  texts: null,
  initialIcons: null,
  focus: null,
  dynamics: { mode: {}, color: {}, display: {} },
  views: { menuSelections: [] },
  keyboard: null,
  wcs: {},
  lighting: {},
  modals: {},
  sections: {},
  stl: null,
  errors,
  consoleErrors,
};

const layoutAt = async (width) => {
  await page.setViewportSize({ width, height: 1000 });
  await page.waitForTimeout(220);
  return await page.evaluate(() => window.__tb.layout());
};
const layoutOk = (l) => {
  const visible = l.controls.filter((c) => c.visible);
  return l.toolbar.overflowX <= 1 &&
    Math.abs(l.headerHeight - 70) < 1 &&
    visible.every((c) =>
      c.inside && c.hit && Math.abs(c.height - 38) <= 1 &&
      c.icon && c.icon.width === 20 && c.icon.height === 20 && c.icon.display !== "none" &&
      !!c.title && !!c.aria,
    ) &&
    l.filename.visible && l.filename.gap >= 4 && l.filename.gap <= 10 && l.filename.centerDelta <= 2;
};

out.layouts.initial1440 = await layoutAt(1440);
out.layouts.initial1920 = await layoutAt(1920);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(220);

// Native option names stay intact even though the select text is covered by an icon.
out.options = await page.evaluate(() => {
  const opts = (id) => [...document.querySelectorAll(`#${id} option`)].map((o) => [o.value, o.textContent]);
  return {
    measureMode5: opts("measureMode5"),
    colorMode024: opts("colorMode024"),
    mode023: opts("mode023"),
    views022: opts("views022"),
  };
});

// Initial labels, ARIA names, visible icons and rendered text.
out.texts = await page.evaluate(() => {
  const t = (id) => {
    const e = document.getElementById(id);
    return { title: e.title, aria: e.getAttribute("aria-label"), text: e.textContent.trim() };
  };
  return {
    open16: t("open16"),
    sampleModel: t("sampleModel"),
    fit: t("fit"),
    clearMeasure5: t("clearMeasure5"),
    wcs025Btn: t("wcs025Btn"),
    wcsBadge: document.getElementById("wcs025Badge").textContent,
    sections080Btn: t("sections080Btn"),
    sectionsBadge: document.getElementById("sections080Badge").textContent,
    lighttoggle023: { ...t("lighttoggle023"), expanded: document.getElementById("lighttoggle023").getAttribute("aria-expanded") },
    settings032Btn: t("settings032Btn"),
    about030Btn: t("about030Btn"),
  };
});
out.initialIcons = await page.evaluate(() => ({
  mode: window.__tb.iconState("measureMode5"),
  color: window.__tb.iconState("colorMode024"),
  display: window.__tb.iconState("mode023"),
  views: window.__tb.viewState(),
}));

// Native-select keyboard focus shows the wrapper ring; ArrowDown updates icon and label.
const selectDynamics = async (selectId, values) => {
  const results = {};
  for (const [value, label, icon] of values) {
    await page.selectOption(`#${selectId}`, value);
    await page.waitForTimeout(140);
    const state = await page.evaluate((id) => window.__tb.iconState(id), selectId);
    results[value] = { ...state, expectedLabel: label, expectedIcon: icon };
  }
  return results;
};

const modeDynamics = await selectDynamics("measureMode5", [
  ["measure", "Measure Distance", "measure"],
  ["angle", "Measure Angle", "angle"],
  ["radius", "Local Radius", "radius"],
  ["inspect", "Inspect", "inspect"],
]);
for (const [value, state] of Object.entries(modeDynamics)) {
  out.dynamics.mode[value] = {
    value: state.value, title: state.title, aria: state.aria, wrapValue: state.wrapValue, icons: state.icons,
    ok: state.value === value &&
      state.title === `Mode: ${state.expectedLabel}` &&
      state.aria === `Mode: ${state.expectedLabel}` &&
      state.wrapValue === value &&
      state.icons.length === 1 && state.icons[0] === state.expectedIcon,
  };
}

const colorDynamics = await selectDynamics("colorMode024", [
  ["mono", "Monochrome", "mono"],
  ["cad", "CAD Colors", "cad"],
]);
for (const [value, state] of Object.entries(colorDynamics)) {
  out.dynamics.color[value] = {
    value: state.value, title: state.title, aria: state.aria, wrapValue: state.wrapValue, icons: state.icons,
    ok: state.value === value &&
      state.title === `Colors: ${state.expectedLabel}` &&
      state.aria === `Colors: ${state.expectedLabel}` &&
      state.wrapValue === value &&
      state.icons.length === 1 && state.icons[0] === state.expectedIcon,
  };
}

const displayDynamics = await selectDynamics("mode023", [
  ["solid", "Shaded Solid", "solid"],
  ["wire", "CAD Wireframe", "wire"],
  ["edges", "Solid + CAD Edges", "edges"],
]);
for (const [value, state] of Object.entries(displayDynamics)) {
  out.dynamics.display[value] = {
    value: state.value, title: state.title, aria: state.aria, wrapValue: state.wrapValue, icons: state.icons,
    ok: state.value === value &&
      state.title === `Display: ${state.expectedLabel}` &&
      state.aria === `Display: ${state.expectedLabel}` &&
      state.wrapValue === value &&
      state.icons.length === 1 && state.icons[0] === state.expectedIcon,
  };
}

// Views: custom cube-icon menu with dynamic toolbar trigger.
const viewLabels = { iso: "ISO", front: "Front", back: "Rear", right: "Right", left: "Left", top: "Top", bottom: "Bottom" };
const viewOrder = ["iso", "front", "back", "right", "left", "top", "bottom"];
const viewState = () => page.evaluate(() => window.__tb.viewState());
const viewMenuBox = () => page.evaluate(() => {
  const menu = document.getElementById("views092Menu");
  const btn = document.getElementById("views022Btn");
  const r = menu.getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  return {
    hidden: menu.hidden, parent: menu.parentElement.tagName, inToolbar: !!menu.closest(".toolbar031"),
    rect: { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom },
    trigger: { left: br.left, right: br.right, top: br.top, bottom: br.bottom },
    viewport: [innerWidth, innerHeight],
    within: r.left >= 0 && r.top >= br.bottom && r.right <= innerWidth && r.bottom <= innerHeight,
    activeView: document.activeElement?.dataset?.view || null,
  };
});
out.views.initial = await viewState();
await page.click("#views022Btn");
await page.waitForTimeout(220);
out.views.menu = await viewMenuBox();
out.views.menu.details = await page.evaluate(() => {
  const menu = document.getElementById("views092Menu");
  const btn = document.getElementById("views022Btn");
  return {
    role: menu.getAttribute("role"), ariaLabel: menu.getAttribute("aria-label"),
    expanded: btn.getAttribute("aria-expanded"), buttonTitle: btn.title, buttonAria: btn.getAttribute("aria-label"),
    rowCount: menu.querySelectorAll("[data-view]").length,
    activeId: document.activeElement?.id || null,
    rows: [...menu.querySelectorAll("[data-view]")].map((row) => {
      const svg = row.querySelector("svg");
      const face = row.querySelector(".viewFace092");
      const sr = svg?.getBoundingClientRect();
      const rr = row.getBoundingClientRect();
      return {
        view: row.dataset.view, text: row.querySelector("span")?.textContent || "",
        role: row.getAttribute("role"), current: row.getAttribute("aria-current"),
        rowHeight: rr.height,
        svg: sr ? { width: sr.width, height: sr.height } : null,
        face: face ? { display: getComputedStyle(face).display, fill: getComputedStyle(face).fill } : null,
      };
    }),
  };
});

for (let i = 0; i < viewOrder.length; i++) {
  const view = viewOrder[i];
  const label = viewLabels[view];
  if (i > 0) {
    await page.click("#views022Btn");
    await page.waitForTimeout(140);
  }
  await page.click(`#views092Menu [data-view="${view}"]`);
  await page.waitForTimeout(170);
  const st = await viewState();
  out.views.menuSelections.push({
    requested: view, ...st,
    ok: st.view === view &&
      st.title === `Views: ${label}` && st.aria === `Views: ${label}` &&
      st.restore === `Restore view: ${label}` &&
      st.menuHidden === true && st.expanded === "false" && st.activeId === "views022Btn" &&
      st.value === "" && st.faces.join(",") === (view === "iso" ? "" : view) &&
      st.faceFill === (view === "iso" ? null : "rgb(66, 211, 255)") &&
      st.currentRows.join(",") === view &&
      Math.abs(st.btnWidth - 38) < 1 && Math.abs(st.btnHeight - 38) < 1 &&
      st.icon.width === 20 && st.icon.height === 20 && st.icon.display !== "none",
  });
}

// The hidden native select remains compatible with existing scripts/tests.
await page.selectOption("#views022", "top");
await page.waitForTimeout(180);
out.views.nativeTop = await viewState();
await page.selectOption("#views022", "iso");
await page.waitForTimeout(160);
out.views.nativeIso = await viewState();

// Programmatic API follows the same toolbar and Restore view sync.
await page.evaluate(() => window.CADInspector022.setView("front"));
await page.waitForTimeout(150);
out.views.apiFront = await viewState();
await page.evaluate(() => window.CADInspector022.setView("iso"));
await page.waitForTimeout(150);
out.views.apiIso = await viewState();

// Menu stays inside the viewport at 1920px too.
await page.setViewportSize({ width: 1920, height: 1000 });
await page.waitForTimeout(230);
await page.click("#views022Btn");
await page.waitForTimeout(180);
out.views.menu1920 = await viewMenuBox();
await page.keyboard.press("Escape");
await page.waitForTimeout(160);
out.views.menu1920.closed = await viewState();
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(230);

// Keyboard: open on current row, cycle, Home/End, Enter, ArrowUp opens last, Esc closes.
await page.focus("#views022Btn");
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(160);
out.views.keyboardOpen = await viewState();
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(90);
out.views.keyboardFrontFocus = await viewState();
await page.keyboard.press("End");
await page.waitForTimeout(90);
out.views.keyboardEnd = await viewState();
await page.keyboard.press("Home");
await page.waitForTimeout(90);
out.views.keyboardHome = await viewState();
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(90);
await page.keyboard.press("Enter");
await page.waitForTimeout(190);
out.views.keyboardSelect = await viewState();
await page.keyboard.press("ArrowUp");
await page.waitForTimeout(160);
out.views.arrowUpOpen = await viewState();
await page.keyboard.press("Escape");
await page.waitForTimeout(180);
out.views.escape = await viewState();

// Tab closes the menu and moves focus to the neighboring toolbar control.
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(150);
const beforeTab = await viewState();
await page.keyboard.press("Tab");
await page.waitForTimeout(160);
out.views.tabForward = { before: beforeTab, after: await viewState() };
await page.focus("#views022Btn");
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(150);
await page.keyboard.press("Shift+Tab");
await page.waitForTimeout(160);
out.views.tabBackward = await viewState();

// Outside click and trigger toggle close the menu without changing the view.
await page.click("#views022Btn");
await page.waitForTimeout(150);
await page.mouse.click(120, 975);
await page.waitForTimeout(170);
out.views.outside = await viewState();
await page.click("#views022Btn");
await page.waitForTimeout(150);
const toggleOpen = await viewState();
await page.click("#views022Btn");
await page.waitForTimeout(170);
out.views.toggle = { open: toggleOpen, closed: await viewState() };
await page.selectOption("#views022", "iso");
await page.waitForTimeout(150);
await page.evaluate(() => document.activeElement?.blur());

await page.focus("#measureMode5");
await page.waitForTimeout(80);
out.focus = await page.evaluate(() => {
  const wrap = document.getElementById("measureMode5Wrap");
  const cs = getComputedStyle(wrap);
  return { activeId: document.activeElement?.id, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor };
});
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(160);
out.keyboard = await page.evaluate(() => window.__tb.iconState("measureMode5"));
await page.selectOption("#measureMode5", "inspect");
await page.waitForTimeout(120);
await page.evaluate(() => document.activeElement?.blur());

// WCS icon + existing badge, cycle off -> depth -> front -> off (Shift+click from front).
const wcsState = () => page.evaluate(() => {
  const b = document.getElementById("wcs025Btn");
  const badge = document.getElementById("wcs025Badge");
  const r = b.getBoundingClientRect();
  const br = badge.getBoundingClientRect();
  const svg = b.querySelector(":scope > svg");
  return {
    mode: b.dataset.mode, pressed: b.getAttribute("aria-pressed"), title: b.title, aria: b.getAttribute("aria-label"),
    badge: badge.textContent, width: r.width, height: r.height,
    badgeVisible: getComputedStyle(badge).display !== "none",
    badgeInside: br.width > 0 && br.left >= r.left && br.right <= r.right + 1 && br.top >= r.top && br.bottom <= r.bottom + 1,
    icon: svg ? { width: svg.getBoundingClientRect().width, height: svg.getBoundingClientRect().height } : null,
  };
});
out.wcs.initial = await wcsState();
await page.click("#wcs025Btn");
await page.waitForTimeout(160);
out.wcs.depth = await wcsState();
await page.click("#wcs025Btn");
await page.waitForTimeout(160);
out.wcs.front = await wcsState();
await page.keyboard.down("Shift");
await page.click("#wcs025Btn");
await page.keyboard.up("Shift");
await page.waitForTimeout(160);
out.wcs.off = await wcsState();

// Lighting is a docked right-sidebar panel; outside clicks do not close it.
const lightingState = () => page.evaluate(() => {
  const pop = document.getElementById("lightpop023");
  const b = document.getElementById("lighttoggle023");
  const r = pop.getBoundingClientRect();
  const br = b.getBoundingClientRect();
  const side = document.querySelector("aside.side.right").getBoundingClientRect();
  const vp = document.getElementById("viewport").getBoundingClientRect();
  return {
    hidden: pop.hidden,
    expanded: b.getAttribute("aria-expanded"),
    title: b.title, aria: b.getAttribute("aria-label"),
    width: br.width, height: br.height,
    activeId: document.activeElement?.id || null,
    inViewerPanels: pop.parentElement?.id === "viewerPanels",
    inRightSidebar: !!pop.closest("aside.side.right"),
    noCanvasOverlap: r.width === 0 || r.left >= vp.right - 1,
    panel: { width: r.width, height: r.height, left: r.left, top: r.top, withinSidebar: r.width === 0 || (r.left >= side.left - 1 && r.right <= side.right + 1) },
  };
});
await page.click("#lighttoggle023");
await page.waitForTimeout(170);
out.lighting.open = await lightingState();
await page.mouse.click(100, 500);
await page.waitForTimeout(170);
out.lighting.outside = await lightingState();
await page.click("#lighting18Close");
await page.waitForTimeout(170);
out.lighting.closedByX = await lightingState();
await page.click("#lighttoggle023");
await page.waitForTimeout(120);
await page.keyboard.press("Escape");
await page.waitForTimeout(170);
out.lighting.escape = await lightingState();
await page.click("#lighttoggle023");
await page.waitForTimeout(120);
await page.click("#lighttoggle023");
await page.waitForTimeout(170);
out.lighting.toggle = await lightingState();

// Settings/About icon buttons still open their dialogs.
await page.click("#settings032Btn");
await page.waitForTimeout(180);
out.modals.settingsOpen = await page.evaluate(() => ({ settingsHidden: document.getElementById("settings032").hidden, settingsDisplay: getComputedStyle(document.getElementById("settings032")).display }));
await page.click("#settings032Close");
await page.waitForTimeout(160);
out.modals.settingsClosed = await page.evaluate(() => document.getElementById("settings032").hidden);
await page.click("#about030Btn");
await page.waitForTimeout(180);
out.modals.aboutOpen = await page.evaluate(() => ({ aboutHidden: document.getElementById("about030").hidden, aboutDisplay: getComputedStyle(document.getElementById("about030")).display }));
await page.click("#about030Close");
await page.waitForTimeout(160);
out.modals.aboutClosed = await page.evaluate(() => document.getElementById("about030").hidden);

// Load the sample model to exercise the Sections button badge on a live model.
await page.click("#sampleModel");
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);
out.layouts.brep1440 = await layoutAt(1440);

const sectionsState = () => page.evaluate(() => {
  const b = document.getElementById("sections080Btn");
  const badge = document.getElementById("sections080Badge");
  const r = b.getBoundingClientRect();
  const br = badge.getBoundingClientRect();
  return {
    pressed: b.getAttribute("aria-pressed"), expanded: b.getAttribute("aria-expanded"),
    title: b.title, aria: b.getAttribute("aria-label"), badge: badge.textContent,
    width: r.width, height: r.height,
    badgeVisible: getComputedStyle(badge).display !== "none",
    badgeInside: br.width > 0 && br.left >= r.left && br.right <= r.right + 1 && br.top >= r.top && br.bottom <= r.bottom + 1,
    panelHidden: document.getElementById("sections080Pop").hidden,
  };
});
out.sections.initial = await sectionsState();
await page.click("#sections080Btn");
await page.waitForTimeout(180);
out.sections.opened = await sectionsState();
await page.check("#sections080xOn");
await page.waitForTimeout(220);
out.sections.active = await sectionsState();
await page.click("#sections080Clear");
await page.waitForTimeout(200);
out.sections.cleared = await sectionsState();
await page.click("#sections080Close");
await page.waitForTimeout(150);
out.sections.closed = await sectionsState();

// STL mode: native mesh controls remain usable, B-Rep-only icon controls hide cleanly.
if (fs.existsSync(stlPath)) {
  await page.setInputFiles("#file", stlPath);
  await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
  await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(650);
  out.stl = {
    meshClass: await page.evaluate(() => document.body.classList.contains("mesh037")),
    layout1440: await layoutAt(1440),
    layout1920: await layoutAt(1920),
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(220);
  await page.click("#views022Btn");
  await page.waitForTimeout(160);
  await page.click('#views092Menu [data-view="top"]');
  await page.waitForTimeout(180);
  out.stl.viewMenu = await viewState();
  await page.click("#views022Btn");
  await page.waitForTimeout(160);
  await page.click('#views092Menu [data-view="iso"]');
  await page.waitForTimeout(160);
} else {
  out.stl = { skipped: true, reason: `STL fixture not found: ${stlPath}` };
}

const resultsOk = (map) => Object.values(map).every((x) => x.ok);
const l0 = out.layouts.initial1440;
const l1 = out.layouts.initial1920;
const allControls = (l) => {
  const m = Object.fromEntries(l.controls.map((c) => [c.id, c]));
  return m;
};
const initControls = allControls(out.layouts.initial1440);
const optionOk = JSON.stringify(out.options.measureMode5) === JSON.stringify([["inspect", "Inspect"], ["measure", "Measure Distance"], ["angle", "Measure Angle"], ["radius", "Local Radius"]]) &&
  JSON.stringify(out.options.colorMode024) === JSON.stringify([["cad", "CAD Colors"], ["mono", "Monochrome"]]) &&
  JSON.stringify(out.options.mode023) === JSON.stringify([["edges", "Solid + CAD Edges"], ["solid", "Shaded Solid"], ["wire", "CAD Wireframe"]]) &&
  JSON.stringify(out.options.views022) === JSON.stringify([["", "Views"], ["front", "Front"], ["back", "Rear"], ["right", "Right"], ["left", "Left"], ["top", "Top"], ["bottom", "Bottom"], ["iso", "ISO"]]);
const textsOk = out.texts.open16.title === "Open File" && out.texts.open16.aria === "Open File" && out.texts.open16.text === "" &&
  out.texts.sampleModel.title === "Sample Model" && out.texts.sampleModel.aria === "Sample Model" && out.texts.sampleModel.text === "" &&
  out.texts.fit.title === "Fit" && out.texts.fit.aria === "Fit" && out.texts.fit.text === "" &&
  out.texts.clearMeasure5.title === "Clear" && out.texts.clearMeasure5.aria === "Clear" && out.texts.clearMeasure5.text === "" &&
  out.texts.wcs025Btn.title.startsWith("WCS: off") && out.texts.wcs025Btn.aria.startsWith("WCS: off") && out.texts.wcsBadge === "" &&
  out.texts.sections080Btn.title === "Section planes (X/Y/Z)" && out.texts.sections080Btn.aria === "Section planes off" && out.texts.sectionsBadge === "" &&
  out.texts.lighttoggle023.title === "Lighting" && out.texts.lighttoggle023.aria === "Lighting" && out.texts.lighttoggle023.text === "" && out.texts.lighttoggle023.expanded === "false" &&
  out.texts.settings032Btn.title === "Tessellation Settings" && out.texts.settings032Btn.aria === "Tessellation Settings" && out.texts.settings032Btn.text === "" &&
  out.texts.about030Btn.title === "About CAD Inspector" && out.texts.about030Btn.aria === "About CAD Inspector" && out.texts.about030Btn.text === "";
const initialIconsOk = out.initialIcons.mode.title === "Mode: Inspect" && out.initialIcons.mode.aria === "Mode: Inspect" &&
  out.initialIcons.mode.wrapValue === "inspect" && out.initialIcons.mode.icons.join(",") === "inspect" &&
  out.initialIcons.color.title === "Colors: CAD Colors" && out.initialIcons.color.aria === "Colors: CAD Colors" &&
  out.initialIcons.color.wrapValue === "cad" && out.initialIcons.color.icons.join(",") === "cad" &&
  out.initialIcons.display.title === "Display: Solid + CAD Edges" && out.initialIcons.display.aria === "Display: Solid + CAD Edges" &&
  out.initialIcons.display.wrapValue === "edges" && out.initialIcons.display.icons.join(",") === "edges" &&
  out.initialIcons.views.view === "iso" && out.initialIcons.views.title === "Views: ISO" &&
  out.initialIcons.views.aria === "Views: ISO" && out.initialIcons.views.expanded === "false" &&
  out.initialIcons.views.menuHidden === true && out.initialIcons.views.faces.length === 0 &&
  out.initialIcons.views.faceFill === null && out.initialIcons.views.restore === "Restore view: ISO" &&
  out.initialIcons.views.currentRows.join(",") === "iso" && out.initialIcons.views.value === "" &&
  Math.abs(out.initialIcons.views.btnWidth - 38) < 1 && Math.abs(out.initialIcons.views.btnHeight - 38) < 1 &&
  out.initialIcons.views.icon.width === 20 && out.initialIcons.views.icon.height === 20 && out.initialIcons.views.icon.display !== "none";
const focusOk = out.focus.activeId === "measureMode5" && out.focus.outlineStyle === "solid" && out.focus.outlineWidth === "2px";
const keyboardOk = out.keyboard.value === "measure" && out.keyboard.title === "Mode: Measure Distance" &&
  out.keyboard.aria === "Mode: Measure Distance" && out.keyboard.wrapValue === "measure" && out.keyboard.icons.join(",") === "measure";
const dynamicsOk = resultsOk(out.dynamics.mode) && resultsOk(out.dynamics.color) && resultsOk(out.dynamics.display);
const vm = out.views.menu;
const vd = vm.details;
const viewMenuOk = vm.hidden === false && vm.parent === "BODY" && !vm.inToolbar && vm.within &&
  vm.activeView === "iso" && vd.role === "menu" && vd.ariaLabel === "Views" &&
  vd.expanded === "true" && vd.buttonTitle === "Views: ISO" && vd.buttonAria === "Views: ISO" &&
  vd.rowCount === 7 && vd.activeId === null &&
  vd.rows.map((r) => r.view).join(",") === "iso,front,back,right,left,top,bottom" &&
  vd.rows.map((r) => r.text).join(",") === "ISO,Front,Rear,Right,Left,Top,Bottom" &&
  vd.rows.every((r) => r.role === "menuitem" && r.rowHeight >= 36 && r.svg && r.svg.width === 30 && r.svg.height === 30) &&
  vd.rows[0].face === null && vd.rows[0].current === "true" &&
  vd.rows.slice(1).every((r) => r.face && r.face.display !== "none" && r.face.fill === "rgb(66, 211, 255)" && r.current === null) &&
  vm.rect.width >= 180 && vm.rect.height > 250 && vm.rect.y >= vm.trigger.bottom;
const viewSelectionsOk = out.views.menuSelections.length === 7 && out.views.menuSelections.every((x) => x.ok);
const viewNativeOk = out.views.nativeTop.view === "top" && out.views.nativeTop.title === "Views: Top" &&
  out.views.nativeTop.aria === "Views: Top" && out.views.nativeTop.restore === "Restore view: Top" &&
  out.views.nativeTop.faces.join(",") === "top" && out.views.nativeTop.faceFill === "rgb(66, 211, 255)" &&
  out.views.nativeTop.menuHidden === true && out.views.nativeTop.expanded === "false" &&
  out.views.nativeTop.value === "" && out.views.nativeTop.currentRows.join(",") === "top" &&
  out.views.nativeIso.view === "iso" && out.views.nativeIso.title === "Views: ISO" &&
  out.views.nativeIso.aria === "Views: ISO" && out.views.nativeIso.restore === "Restore view: ISO" &&
  out.views.nativeIso.faces.length === 0 && out.views.nativeIso.faceFill === null &&
  out.views.nativeIso.value === "" && out.views.nativeIso.currentRows.join(",") === "iso";
const viewApiOk = out.views.apiFront.view === "front" && out.views.apiFront.title === "Views: Front" &&
  out.views.apiFront.aria === "Views: Front" && out.views.apiFront.restore === "Restore view: Front" &&
  out.views.apiFront.faces.join(",") === "front" && out.views.apiFront.faceFill === "rgb(66, 211, 255)" &&
  out.views.apiIso.view === "iso" && out.views.apiIso.title === "Views: ISO" &&
  out.views.apiIso.restore === "Restore view: ISO" && out.views.apiIso.faces.length === 0;
const viewMenu1920Ok = out.views.menu1920.hidden === false && out.views.menu1920.within &&
  out.views.menu1920.parent === "BODY" && out.views.menu1920.activeView === "iso" &&
  out.views.menu1920.closed.menuHidden === true && out.views.menu1920.closed.expanded === "false" &&
  out.views.menu1920.closed.view === "iso" && out.views.menu1920.closed.activeId === "views022Btn";
const viewKeyboardOk = out.views.keyboardOpen.menuHidden === false && out.views.keyboardOpen.expanded === "true" &&
  out.views.keyboardOpen.activeView === "iso" && out.views.keyboardOpen.currentRows.join(",") === "iso" &&
  out.views.keyboardFrontFocus.activeView === "front" && out.views.keyboardFrontFocus.menuHidden === false &&
  out.views.keyboardEnd.activeView === "bottom" && out.views.keyboardHome.activeView === "iso" &&
  out.views.keyboardSelect.view === "front" && out.views.keyboardSelect.title === "Views: Front" &&
  out.views.keyboardSelect.aria === "Views: Front" && out.views.keyboardSelect.restore === "Restore view: Front" &&
  out.views.keyboardSelect.faces.join(",") === "front" && out.views.keyboardSelect.faceFill === "rgb(66, 211, 255)" &&
  out.views.keyboardSelect.menuHidden === true && out.views.keyboardSelect.expanded === "false" &&
  out.views.keyboardSelect.activeId === "views022Btn" && out.views.keyboardSelect.currentRows.join(",") === "front" &&
  out.views.keyboardSelect.value === "" &&
  out.views.arrowUpOpen.menuHidden === false && out.views.arrowUpOpen.expanded === "true" &&
  out.views.arrowUpOpen.activeView === "bottom" && out.views.arrowUpOpen.currentRows.join(",") === "front" &&
  out.views.escape.menuHidden === true && out.views.escape.expanded === "false" &&
  out.views.escape.activeId === "views022Btn" && out.views.escape.view === "front" &&
  out.views.escape.title === "Views: Front";
const viewTabOk = out.views.tabForward.before.menuHidden === false && out.views.tabForward.before.activeView === "front" &&
  out.views.tabForward.after.menuHidden === true && out.views.tabForward.after.expanded === "false" &&
  out.views.tabForward.after.activeId === "wcs025Btn" && out.views.tabForward.after.view === "front" &&
  out.views.tabBackward.menuHidden === true && out.views.tabBackward.expanded === "false" &&
  out.views.tabBackward.activeId === "mode023" && out.views.tabBackward.view === "front";
const viewCloseOk = out.views.outside.menuHidden === true && out.views.outside.expanded === "false" &&
  out.views.outside.view === "front" && out.views.outside.title === "Views: Front" &&
  out.views.toggle.open.menuHidden === false && out.views.toggle.open.expanded === "true" &&
  out.views.toggle.open.activeView === "front" &&
  out.views.toggle.closed.menuHidden === true && out.views.toggle.closed.expanded === "false" &&
  out.views.toggle.closed.view === "front" && out.views.toggle.closed.title === "Views: Front";
const viewsOk = viewMenuOk && viewSelectionsOk && viewNativeOk && viewApiOk && viewMenu1920Ok &&
  viewKeyboardOk && viewTabOk && viewCloseOk;
const wcsOk = out.wcs.initial.mode === "off" && out.wcs.initial.badge === "" && out.wcs.initial.pressed === "false" &&
  out.wcs.depth.mode === "depth" && out.wcs.depth.badge === "3D" && out.wcs.depth.pressed === "true" &&
  out.wcs.depth.title.startsWith("WCS: depth-tested") && out.wcs.depth.badgeInside && out.wcs.depth.badgeVisible &&
  out.wcs.front.mode === "front" && out.wcs.front.badge === "TOP" && out.wcs.front.pressed === "true" &&
  out.wcs.front.title.startsWith("WCS: always on top") && out.wcs.front.badgeInside && out.wcs.front.badgeVisible &&
  out.wcs.off.mode === "off" && out.wcs.off.badge === "" && out.wcs.off.pressed === "false" && !out.wcs.off.badgeVisible &&
  [out.wcs.initial, out.wcs.depth, out.wcs.front, out.wcs.off].every((s) => Math.abs(s.width - 38) < 1 && Math.abs(s.height - 38) < 1 && s.icon && s.icon.width === 20 && s.icon.height === 20);
const lightingOk = out.lighting.open.hidden === false && out.lighting.open.expanded === "true" &&
  out.lighting.open.inViewerPanels && out.lighting.open.inRightSidebar && out.lighting.open.noCanvasOverlap &&
  out.lighting.open.panel.width > 200 && out.lighting.open.panel.withinSidebar &&
  out.lighting.open.activeId === "lighting18Close" &&
  out.lighting.outside.hidden === false && out.lighting.outside.expanded === "true" &&
  out.lighting.closedByX.hidden === true && out.lighting.closedByX.expanded === "false" &&
  out.lighting.closedByX.activeId === "lighttoggle023" &&
  out.lighting.escape.hidden === true && out.lighting.escape.expanded === "false" &&
  out.lighting.escape.activeId === "lighttoggle023" &&
  out.lighting.toggle.hidden === true && out.lighting.toggle.expanded === "false" &&
  out.lighting.toggle.activeId === "lighttoggle023" &&
  [out.lighting.open, out.lighting.outside, out.lighting.closedByX, out.lighting.escape, out.lighting.toggle].every((s) => s.width === 38 && s.height === 38 && s.title === "Lighting" && s.aria === "Lighting");
const modalsOk = out.modals.settingsOpen.settingsHidden === false && out.modals.settingsOpen.settingsDisplay !== "none" &&
  out.modals.settingsClosed === true &&
  out.modals.aboutOpen.aboutHidden === false && out.modals.aboutOpen.aboutDisplay !== "none" &&
  out.modals.aboutClosed === true;
const sectionsOk = out.sections.initial.pressed === "false" && out.sections.initial.badge === "" && out.sections.initial.title === "Section planes (X/Y/Z)" &&
  out.sections.initial.aria === "Section planes off" && out.sections.initial.panelHidden === true &&
  out.sections.opened.panelHidden === false && out.sections.opened.expanded === "true" &&
  out.sections.active.pressed === "true" && out.sections.active.badge === "1" &&
  out.sections.active.title === "Section planes: 1 active" && out.sections.active.aria === "Section planes: 1 active" &&
  out.sections.active.badgeVisible && out.sections.active.badgeInside && Math.abs(out.sections.active.width - 38) < 1 && Math.abs(out.sections.active.height - 38) < 1 &&
  out.sections.cleared.pressed === "false" && out.sections.cleared.badge === "" &&
  out.sections.cleared.title === "Section planes (X/Y/Z)" && out.sections.cleared.aria === "Section planes off" &&
  out.sections.closed.panelHidden === true && out.sections.closed.expanded === "false";
const headerButtonsOk = [l0.settings, l0.about, l1.settings, l1.about].every((b) =>
  Math.abs(b.width - 38) < 1 && Math.abs(b.height - 38) < 1 && b.text === "" && b.svg && b.svg.width === 20 && b.svg.height === 20 && b.title && b.aria);
const filenameOk = l0.filename.text === "No file selected" && l0.filename.title === "No file selected" && l0.filename.width > 60;

let stlOk = true;
if (out.stl && !out.stl.skipped) {
  const s1440 = allControls(out.stl.layout1440);
  const vis = (l, id) => l.controls.find((c) => c.id === id)?.visible === true;
  const hid = (l, id) => l.controls.find((c) => c.id === id)?.visible === false;
  const stlIconIds = ["open16", "sampleModel", "fit", "views022Wrap", "wcs025Btn", "sections080Btn"];
  const layoutStlOk = (l) => l.controls.filter((c) => c.visible).every((c) =>
      c.inside && c.hit && Math.abs(c.height - 38) <= 1 &&
      (!stlIconIds.includes(c.id) || (!!c.title && !!c.aria))) &&
    l.about.width === 38 && l.about.height === 38 && l.about.title && l.about.aria;
  stlOk = out.stl.meshClass &&
    layoutStlOk(out.stl.layout1440) && layoutStlOk(out.stl.layout1920) &&
    out.stl.layout1440.toolbar.overflowX <= 1 && out.stl.layout1920.toolbar.overflowX <= 1 &&
    out.stl.layout1440.filename.text === "cubo.stl" && out.stl.layout1440.filename.title === "cubo.stl" &&
    out.stl.layout1440.filename.gap >= 4 && out.stl.layout1440.filename.gap <= 10 &&
    ["meshMode037", "meshFilter037", "meshUnit037", "meshClear037", "views022Wrap", "wcs025Btn", "sections080Btn"].every((id) => vis(out.stl.layout1440, id)) &&
    ["measureMode5Wrap", "clearMeasure5", "colorMode024Wrap", "mode023Wrap", "lighttoggle023"].every((id) => hid(out.stl.layout1440, id)) &&
    ["views022Wrap", "wcs025Btn", "sections080Btn"].every((id) => Math.abs(s1440[id].width - 38) <= 1) &&
    s1440.meshClear037.width > 38 &&
    out.stl.viewMenu.view === "top" && out.stl.viewMenu.title === "Views: Top" &&
    out.stl.viewMenu.aria === "Views: Top" && out.stl.viewMenu.restore === "Restore view: Top" &&
    out.stl.viewMenu.faces.join(",") === "top" && out.stl.viewMenu.menuHidden === true &&
    out.stl.viewMenu.expanded === "false" && out.stl.viewMenu.value === "" &&
    Math.abs(out.stl.viewMenu.btnWidth - 38) < 1 && Math.abs(out.stl.viewMenu.btnHeight - 38) < 1 &&
    out.stl.viewMenu.icon.width === 20 && out.stl.viewMenu.icon.height === 20;
}

out.checks = {
  layout1440: layoutOk(out.layouts.initial1440),
  layout1920: layoutOk(out.layouts.initial1920),
  layoutBrep1440: layoutOk(out.layouts.brep1440),
  numbersRow: [initControls.open16, initControls.sampleModel, initControls.fit, initControls.measureMode5Wrap, initControls.clearMeasure5,
    initControls.colorMode024Wrap, initControls.mode023Wrap, initControls.views022Wrap, initControls.wcs025Btn, initControls.sections080Btn, initControls.lighttoggle023]
    .every((c) => c.visible && Math.abs(c.width - 38) < 1 && Math.abs(c.height - 38) < 1),
  headerButtonsOk, filenameOk, optionOk, textsOk, initialIconsOk, focusOk, keyboardOk, dynamicsOk, viewsOk, wcsOk, lightingOk, modalsOk, sectionsOk, stlOk,
};

out.ok = Object.values(out.checks).every(Boolean) && errors.length === 0 && consoleErrors.length === 0;
console.log(JSON.stringify(out, null, 2));
await browser.close();
if (!out.ok) process.exit(1);
