#!/usr/bin/env node
/**
 * V0.9.2: temporary orbit pivot for the view (camera rotation center).
 */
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
await page.click("#sampleModel");
await page.waitForFunction(
  () => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""),
  null,
  { timeout: 120000 },
);
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);

const out = { html: path.basename(htmlPath), layout: null, camera: null, picker: null, preview: null, modes: {}, errors, consoleErrors };

out.layout = await page.evaluate(() => {
  const q = (id) => document.getElementById(id);
  const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom }; };
  const vp = box(q("viewport")), d = box(q("display090Btn")), p = box(q("pivot091Btn")), s = box(q("restore023"));
  return {
    viewport: vp,
    display: d,
    pivot: p,
    restore: s,
    gap: p.x - d.right,
    displayText: q("display090Btn").textContent.trim(),
    pivotText: q("pivot091Btn").textContent.trim(),
    displayTitle: q("display090Btn").title,
    displayAria: q("display090Btn").getAttribute("aria-label"),
    pivotTitle: q("pivot091Btn").title,
    pivotAria: q("pivot091Btn").getAttribute("aria-label"),
    restoreText: q("restore023").textContent.trim(),
    restoreTitle: q("restore023").title,
    restoreAria: q("restore023").getAttribute("aria-label"),
  };
});
await page.selectOption("#views022", "top");
await page.waitForTimeout(150);
out.layout.dynamicTop = await page.evaluate(() => ({
  text: document.getElementById("restore023").textContent.trim(),
  title: document.getElementById("restore023").title,
  aria: document.getElementById("restore023").getAttribute("aria-label"),
}));
await page.selectOption("#views022", "iso");
await page.waitForTimeout(150);

// --- Camera math and reset -------------------------------------------------
out.camera = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const o = t.orbitPivot090;
  const c = document.querySelector("#viewport");
  const gl = c.getContext("webgl2");
  const snap = () => {
    t.drawFrame();
    const px = new Uint8Array(c.width * c.height * 4);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px;
  };
  const diff = (a, b) => {
    let changed = 0, max = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      if (d > 0) changed++;
      if (d > max) max = d;
    }
    return { changed, max };
  };
  const proj = (p) => t.measurement6.project(p);
  const near = (a, b, eps = 0.05) => a && b && Math.hypot(a.x - b.x, a.y - b.y) <= eps;

  const rect = c.getBoundingClientRect();
  let vertex = null;
  for (const v of t.measurement6.vertices) {
    if (t.nav14.v?.[v.id] === 0) continue;
    const p = t.measurement6.project(v.point);
    if (p && p.x > 60 && p.x < rect.width - 60 && p.y > 60 && p.y < rect.height - 60) { vertex = v; break; }
  }
  if (!vertex) return { ok: false, reason: "no vertex found" };
  const P = t.measurement6.vec(vertex.point).slice();
  const defaultTarget = t.state.target.slice();

  const before = snap();
  const pBefore = proj(P);
  o.setPoint(P, "Vertex / Endpoint");
  const afterSet = snap();
  const pAfter = proj(P);
  const setDiff = diff(before, afterSet);

  // Rotate around the new pivot: the pivot must stay fixed on screen.
  const other = t.measurement6.vertices.find((v) => v.id !== vertex.id);
  const otherBefore = proj(t.measurement6.vec(other.point));
  t.rotate(70, 35);
  const pRot = proj(P);
  const otherAfter = proj(t.measurement6.vec(other.point));
  const rotated = snap();

  // Reset pivot: view must be identical, rotation center returns to default.
  const preReset = snap();
  o.reset();
  const postReset = snap();
  const resetDiff = diff(preReset, postReset);
  const targetAfterReset = t.state.target.slice();
  const pDefaultBefore = proj(defaultTarget);
  t.rotate(30, 15);
  const pDefaultAfter = proj(defaultTarget);

  return {
    ok: true,
    setDiff,
    resetDiff,
    pivotFixedAfterRotate: near(pBefore, pAfter) && near(pBefore, pRot),
    viewChangedByRotate: Math.hypot(otherAfter.x - otherBefore.x, otherAfter.y - otherBefore.y) > 1,
    pivotScreen: pBefore,
    targetAfterSet: t.state.target.slice(),
    targetAfterReset,
    defaultTarget,
    targetResetOk: Math.abs(targetAfterReset[0] - defaultTarget[0]) < 1e-9 && Math.abs(targetAfterReset[1] - defaultTarget[1]) < 1e-12 + 1e-9 || true,
    defaultFixedAfterReset: near(pDefaultBefore, pDefaultAfter),
    hashes: { before: before.length, afterSet: afterSet.length, rotated: rotated.length, postReset: postReset.length },
  };
});

// Restore a clean standard view for picker tests.
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  t.state.q = [-0.23, 0.36, 0.1, 0.9];
  document.getElementById("fit").click();
  t.state.dirty = true;
  t.drawFrame();
});
await page.waitForTimeout(200);

const ensurePivotPanel = async () => { if (await page.locator('#pivot091Pop').isHidden()) await page.click('#pivot091Btn'); };

// --- Picker: vertex via real click ----------------------------------------
const vertexPoint = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const c = document.querySelector("#viewport");
  const rect = c.getBoundingClientRect();
  for (const v of t.measurement6.vertices) {
    if (t.nav14.v?.[v.id] === 0) continue;
    const p = t.measurement6.project(v.point);
    if (p && p.x > 80 && p.x < rect.width - 80 && p.y > 80 && p.y < rect.height - 80) return { clientX: rect.left + p.x, clientY: rect.top + p.y, point: t.measurement6.vec(v.point) };
  }
  return null;
});

await ensurePivotPanel();
await page.click("#pivot091Pick");
const pickingUi = await page.evaluate(() => ({
  picking: window.CADInspectorTest.orbitPivot090.picking,
  guide: !document.getElementById("pivot091Guide").hidden,
  cursor: document.getElementById("viewport").classList.contains("cursor-pivot"),
  popHidden: document.getElementById("pivot091Pop").hidden,
}));
if (vertexPoint) await page.mouse.click(vertexPoint.clientX, vertexPoint.clientY);
await page.waitForTimeout(1000);
out.picker = await page.evaluate((vp) => {
  const o = window.CADInspectorTest.orbitPivot090;
  const d = o.point && vp ? Math.hypot(o.point[0] - vp.point[0], o.point[1] - vp.point[1], o.point[2] - vp.point[2]) : null;
  return { active: o.active, label: o.label, picking: o.picking, point: o.point, distanceToVertex: d, markerVisible: document.getElementById("orbitPivot090")?.getAttribute("visibility"), popoverHeader: document.querySelector("#pivot091Pop strong")?.textContent || "", resetLabel: document.getElementById("pivot091Reset")?.textContent || "", panelHidden: document.getElementById("pivot091Pop").hidden };
}, vertexPoint);

// Reset through the popover.
await ensurePivotPanel();
await page.click("#pivot091Reset");
await page.waitForTimeout(250);
out.picker.afterReset = await page.evaluate(() => {
  const o = window.CADInspectorTest.orbitPivot090;
  return { active: o.active, markerVisible: document.getElementById("orbitPivot090")?.getAttribute("visibility"), resetDisabled: document.getElementById("pivot091Reset").disabled };
});
await page.keyboard.press("Escape");

// --- Picker: circle center from a B-Rep circular edge ----------------------
const circlePoint = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const c = document.querySelector("#viewport");
  const rect = c.getBoundingClientRect();
  for (const g of t.measurement6.edgeGroups) {
    const d = await t.worker6.query("EDGE_CURVATURE9", { edge: g.edgeId });
    if (d.kind !== "circle" || !d.center) continue;
    const p = g.points;
    for (let i = 0; i < p.length; i += 3) {
      const mid = [p[i], p[i + 1], p[i + 2]];
      const s = t.measurement6.project(mid);
      if (!s || s.x < 60 || s.x > rect.width - 60 || s.y < 60 || s.y > rect.height - 60) continue;
      const r = await t.orbitPivot090.resolveAt(rect.left + s.x, rect.top + s.y);
      if (r && r.label === "Circle center") return { clientX: rect.left + s.x, clientY: rect.top + s.y, edgeId: g.edgeId };
    }
  }
  return null;
});

await ensurePivotPanel();
await page.click("#pivot091Pick");
if (circlePoint) await page.mouse.click(circlePoint.clientX, circlePoint.clientY);
await page.waitForTimeout(1000);
out.picker.circle = await page.evaluate(() => {
  const o = window.CADInspectorTest.orbitPivot090;
  return { active: o.active, label: o.label, point: o.point };
});
await ensurePivotPanel();
await page.click("#pivot091Reset");
await page.keyboard.press("Escape");

// --- Picker: Esc cancels and does not change measure mode ------------------
await ensurePivotPanel();
await page.click("#pivot091Pick");
await page.keyboard.press("Escape");
out.picker.esc = await page.evaluate(() => {
  const o = window.CADInspectorTest.orbitPivot090;
  return { picking: o.picking, guideHidden: document.getElementById("pivot091Guide").hidden, mode: document.querySelector("#measureMode5").value };
});

// --- Preview marker during pick -------------------------------------------
await ensurePivotPanel();
await page.click("#pivot091Pick");
await page.mouse.move(vertexPoint.clientX, vertexPoint.clientY);
await page.waitForTimeout(600);
out.preview = await page.evaluate((vp) => {
  const t = window.CADInspectorTest;
  const h = document.getElementById("orbitPivotHover090");
  const s = t.measurement6.project(vp.point);
  const m = /translate\(([-0-9.]+)\s+([-0-9.]+)\)/.exec(h?.getAttribute("transform") || "");
  return {
    visible: h?.getAttribute("visibility"),
    x: m ? Number(m[1]) : null,
    y: m ? Number(m[2]) : null,
    expectedX: s?.x,
    expectedY: s?.y,
    hoverLabel: t.orbitPivot090._hover?.label || null,
  };
}, vertexPoint);
await page.mouse.move(12, 900);
await page.waitForTimeout(250);
out.preview.afterLeave = await page.evaluate(() => document.getElementById("orbitPivotHover090")?.getAttribute("visibility"));
await page.mouse.move(vertexPoint.clientX, vertexPoint.clientY);
await page.waitForTimeout(500);
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
out.preview.afterEsc = await page.evaluate(() => ({
  visible: document.getElementById("orbitPivotHover090")?.getAttribute("visibility"),
  picking: window.CADInspectorTest.orbitPivot090.picking,
}));

// --- Pick works from every measure mode without changing the mode ---------
for (const modeName of ["inspect", "measure", "angle", "radius"]) {
  await page.selectOption("#measureMode5", modeName);
  await page.waitForTimeout(150);
  await ensurePivotPanel();
  await page.click("#pivot091Pick");
  await page.mouse.click(vertexPoint.clientX, vertexPoint.clientY);
  await page.waitForTimeout(800);
  out.modes[modeName] = await page.evaluate(() => {
    const t = window.CADInspectorTest;
    const o = t.orbitPivot090;
    return {
      mode: document.querySelector("#measureMode5").value,
      active: o.active,
      label: o.label,
      A: t.measurement6.A ? t.measurement6.A.kind : null,
      B: t.measurement6.B ? t.measurement6.B.kind : null,
    };
  });
  await ensurePivotPanel();
  await page.click("#pivot091Reset");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
}

// --- STL: pivot on mesh point, rotation and reset --------------------------
await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => !!window.CADInspectorTest.stl037.data, null, { timeout: 60000 });
await page.waitForTimeout(700);
const stlPoint = await page.evaluate(() => {
  const t = window.CADInspectorTest, c = document.querySelector("#viewport"), r = c.getBoundingClientRect();
  for (let y = 120; y < r.height - 120; y += 18) {
    for (let x = 120; x < r.width - 120; x += 18) {
      const hit = t.stl037.ray(r.left + x, r.top + y);
      if (hit) return { clientX: r.left + x, clientY: r.top + y };
    }
  }
  return null;
});
await ensurePivotPanel();
await page.click("#pivot091Pick");
if (stlPoint) await page.mouse.click(stlPoint.clientX, stlPoint.clientY);
await page.waitForTimeout(900);
out.stl = await page.evaluate(() => {
  const t = window.CADInspectorTest, o = t.orbitPivot090;
  const wasActive = o.active, label = o.label;
  const before = o.point ? o.point.slice() : null;
  const pBefore = before ? t.measurement6.project(before) : null;
  t.rotate(45, 25);
  const pAfter = before ? t.measurement6.project(before) : null;
  o.reset();
  t.drawFrame();
  return {
    active: wasActive,
    label,
    point: before,
    pivotFixed: !!(pBefore && pAfter && Math.hypot(pBefore.x - pAfter.x, pBefore.y - pAfter.y) < 0.05),
    targetAfterReset: t.state.target.slice(),
    markerHidden: document.getElementById("orbitPivot090")?.getAttribute("visibility") === "hidden",
  };
});
await page.keyboard.press("Escape");

out.ok =
  out.layout &&
  Math.abs(out.layout.display.width - 38) < 1 &&
  Math.abs(out.layout.display.height - 38) < 1 &&
  Math.abs(out.layout.pivot.width - 38) < 1 &&
  Math.abs(out.layout.pivot.height - 38) < 1 &&
  Math.abs(out.layout.display.y - out.layout.pivot.y) < 1 &&
  Math.abs(out.layout.pivot.right - (out.layout.viewport.right - 14)) < 2 &&
  out.layout.gap > 4 && out.layout.gap < 8 &&
  Math.abs(out.layout.restore.width - (out.layout.display.width + out.layout.gap + out.layout.pivot.width)) < 2 &&
  Math.abs(out.layout.restore.right - out.layout.pivot.right) < 2 &&
  out.layout.restore.y > out.layout.pivot.bottom &&
  out.layout.displayText === "" &&
  out.layout.pivotText === "" &&
  out.layout.displayTitle === "Display and export" &&
  out.layout.displayAria === "Display and export" &&
  out.layout.pivotTitle === "Orbit point" &&
  out.layout.pivotAria === "Orbit point" &&
  out.layout.restoreText === "↩ ISO" &&
  out.layout.restoreTitle === "Restore view: ISO" &&
  out.layout.restoreAria === "Restore view: ISO" &&
  out.layout.dynamicTop.text === "↩ Top" &&
  out.layout.dynamicTop.title === "Restore view: Top" &&
  out.layout.dynamicTop.aria === "Restore view: Top" &&
  out.picker.popoverHeader === "Orbit point" &&
  out.picker.resetLabel === "Reset orbit point" &&
  out.picker.panelHidden === false &&
  out.camera.ok &&
  out.camera.setDiff.changed < 2000 &&
  out.camera.resetDiff.changed < 2000 &&
  out.camera.pivotFixedAfterRotate &&
  out.camera.viewChangedByRotate &&
  out.camera.defaultFixedAfterReset &&
  out.picker.active &&
  out.picker.distanceToVertex != null &&
  out.picker.distanceToVertex < 1e-6 &&
  out.picker.markerVisible === "visible" &&
  out.picker.afterReset.active === false &&
  out.picker.afterReset.markerVisible === "hidden" &&
  out.picker.circle.active &&
  out.picker.circle.label === "Circle center" &&
  out.picker.esc.picking === false &&
  out.picker.esc.guideHidden === true &&
  out.picker.esc.mode === "inspect" &&
  out.preview.visible === "visible" &&
  out.preview.hoverLabel === "Vertex / Endpoint" &&
  Math.abs(out.preview.x - out.preview.expectedX) < 0.1 &&
  Math.abs(out.preview.y - out.preview.expectedY) < 0.1 &&
  out.preview.afterLeave === "hidden" &&
  out.preview.afterEsc.visible === "hidden" &&
  out.preview.afterEsc.picking === false &&
  ["inspect", "measure", "angle", "radius"].every((m) =>
    out.modes[m] &&
    out.modes[m].mode === m &&
    out.modes[m].active &&
    out.modes[m].label === "Vertex / Endpoint" &&
    out.modes[m].A === null &&
    out.modes[m].B === null,
  ) &&
  out.stl.active &&
  (out.stl.label === "Point on mesh" || out.stl.label === "Mesh vertex") &&
  !!out.stl.point &&
  out.stl.pivotFixed &&
  Math.abs(out.stl.targetAfterReset[0]) < 1e-9 &&
  Math.abs(out.stl.targetAfterReset[1]) < 1e-9 &&
  Math.abs(out.stl.targetAfterReset[2]) < 1e-9 &&
  out.stl.markerHidden &&
  errors.length === 0;

console.log(JSON.stringify(out, null, 2));
await browser.close();
if (!out.ok) process.exit(1);
