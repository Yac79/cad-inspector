#!/usr/bin/env node
/**
 * Final UI regression using the test-hooks build.
 * Covers: independent line length, B-Rep face/edge distance, angle snap,
 * Tangent, local radius, and STL mesh distance.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "build/archive/CAD_Inspector_V0.8.1_BUILD1_TEST.html");
const stlPath = path.resolve(
  process.argv[3] || path.join(root, "..", "cad-portable", "samples", "cubo.stl"),
);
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
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);

const hooks = await page.evaluate(() => !!window.CADInspectorTest);
if (!hooks) throw new Error("Test hooks are missing; build with --test-hooks");

const out = { html: path.basename(htmlPath), hooks, edgeMapping: null, independent: {}, distance: [], distanceEdge: null, angle: [], angleSnap: null, radius: null, stl: [], errors, consoleErrors };

// Edge group IDs must map to the correct worker EDGES index; otherwise hover
// preselects one edge and highlights another.
out.edgeMapping = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mismatches = [];
  for (const g of t.measurement6.edgeGroups) {
    let pts = null;
    try { pts = await t.worker6.query("EDGE_GEOMETRY", { edge: g.edgeId }); } catch (_e) {}
    if (!Number.isInteger(g.edgeId) || !pts || pts.length < 6) {
      mismatches.push({ id: g.id, edgeId: g.edgeId, reason: "missing geometry" });
      continue;
    }
    const at = (arr, i) => [arr[i], arr[i + 1], arr[i + 2]];
    const p = at(g.points, 0), q = at(pts, 0);
    const max = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (max > 1e-3) mismatches.push({ id: g.id, edgeId: g.edgeId, max });
  }

  const mode = document.querySelector("#measureMode5");
  mode.value = "angle";
  mode.dispatchEvent(new Event("change"));
  t.snap7.angleEnabled = new Set(["line"]);
  t.snap7.refresh();
  const g = t.measurement6.edgeGroups.find((e) => e.id === 15);
  const p = g.points;
  const a = [p[0], p[1], p[2]], b = [p[p.length - 3], p[p.length - 2], p[p.length - 1]];
  const mid = a.map((v, k) => (v + b[k]) / 2);
  const pm = t.measurement6.project(mid);
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const refs = await t.angle036.pickAll(rect.left + pm.x, rect.top + pm.y, () => true);
  const r = refs[0] || null;
  if (r) t.measurement6.fetchEdge(r);
  await wait(300);
  const cached = r ? t.measurement6.edgeCache.get(r.id) : null;
  const geometryDelta = cached ? Math.hypot(p[0] - cached[0], p[1] - cached[1], p[2] - cached[2]) : null;
  return {
    count: t.measurement6.edgeGroups.length,
    mismatches,
    hover: r ? { id: r.id, edgeId: r.edgeId, label: t.angle036.label(r), geometryDelta } : null,
  };
});

// Independent geometry length is a UI-visible length check.
out.independent.line = await page.locator("#tree").innerText().then((t) => (t.match(/Line 1 · [\d.]+ mm/) || [null])[0]);

// Expand every body so all face rows are available.
const arrows = page.locator("button.nav15arrow");
for (let i = 0; i < await arrows.count(); i++) {
  const a = arrows.nth(i);
  if ((await a.getAttribute("aria-expanded")) === "false") await a.click();
}
await page.waitForTimeout(400);

// B-Rep face-to-face distance.
await page.selectOption("#measureMode5", "measure");
for (const [a, b] of [[0, 1], [0, 5], [0, 10], [0, 20]]) {
  await page.click("#clearMeasure5").catch(() => undefined);
  await page.click(`#f${a}`).catch(() => undefined);
  await page.waitForTimeout(150);
  await page.click(`#f${b}`).catch(() => undefined);
  await page
    .waitForFunction(() => !/Calculating/i.test(document.querySelector("#measureResult5")?.textContent || ""), null, { timeout: 30000 })
    .catch(() => undefined);
  await page.waitForTimeout(150);
  out.distance.push({ a, b, text: await page.locator("#measureResult5").textContent() });
}

// Distance edge picks, including an exact boundary click with no face hit.
out.distanceEdge = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const edgePoint = (id) => {
    const g = t.measurement6.edgeGroups.find((e) => e.id === id);
    if (!g) return null;
    const i = Math.floor(g.points.length / 6) * 3;
    return t.measurement6.project([g.points[i], g.points[i + 1], g.points[i + 2]]);
  };
  const edgeMid = (id) => {
    const g = t.measurement6.edgeGroups.find((e) => e.id === id);
    if (!g) return null;
    const p = g.points;
    const a = [p[0], p[1], p[2]];
    const b = [p[p.length - 3], p[p.length - 2], p[p.length - 1]];
    return t.measurement6.project(a.map((v, k) => (v + b[k]) / 2));
  };
  const state = () => ({
    A: t.measurement6.A ? { kind: t.measurement6.A.kind, id: t.measurement6.A.id } : null,
    text: document.querySelector("#measureResult5").textContent,
  });
  const pickEdge = async (id, point) => {
    t.measurement6.reset();
    await wait(100);
    const p = point || edgePoint(id);
    if (!p) return { id, missing: true };
    t.measurement6.click(rect.left + p.x, rect.top + p.y);
    await wait(1000);
    return { id, ...state() };
  };
  const edge26 = await pickEdge(26);
  const edge29 = await pickEdge(29);
  const edge13 = await pickEdge(13);
  const edge9Mid = await pickEdge(9, edgeMid(9));
  const edgeFace = await (async () => {
    t.measurement6.reset();
    await wait(100);
    const p = edgePoint(29);
    t.measurement6.click(rect.left + p.x, rect.top + p.y);
    await wait(900);
    t.select(3);
    await wait(1500);
    return state();
  })();
  return { edge26, edge29, edge13, edge9Mid, edgeFace };
});

// Angle between planar faces through the treeFace path.
await page.selectOption("#measureMode5", "angle");
await page.waitForTimeout(200);
for (const [a, b] of [[3, 5], [3, 7], [4, 6], [5, 7]]) {
  await page.evaluate(({ a, b }) => {
    const t = window.CADInspectorTest;
    t.measurement6.A = t.measurement6.B = null;
    t.angle036.select(null, null, a);
    setTimeout(() => t.angle036.select(null, null, b), 100);
  }, { a, b });
  await page
    .waitForFunction(() => /°/.test(document.querySelector("#measureResult5")?.textContent || ""), null, { timeout: 15000 })
    .catch(() => undefined);
  await page.waitForTimeout(150);
  out.angle.push({ a, b, text: await page.locator("#measureResult5").textContent() });
}

// Angle snap palette: planes, lines, axes and curve planes.
out.angleSnap = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mode = document.querySelector("#measureMode5");
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const setSnap = (types) => {
    t.snap7.angleEnabled = new Set(types);
    t.snap7.refresh();
  };
  const reset = (types) => {
    t.measurement6.reset();
    t.measure5.reset();
    mode.value = "angle";
    mode.dispatchEvent(new Event("change"));
    setSnap(types);
  };
  const clickPoint = (p) => {
    if (p) t.angle036.select(rect.left + p.x, rect.top + p.y);
  };
  const edgePoint = (id) => {
    const g = t.measurement6.edgeGroups.find((e) => e.id === id);
    if (!g) return null;
    const i = Math.floor(g.points.length / 6) * 3;
    return t.measurement6.project([g.points[i], g.points[i + 1], g.points[i + 2]]);
  };
  const edgeMid = (id) => {
    const g = t.measurement6.edgeGroups.find((e) => e.id === id);
    if (!g) return null;
    const p = g.points;
    const a = [p[0], p[1], p[2]];
    const b = [p[p.length - 3], p[p.length - 2], p[p.length - 1]];
    return t.measurement6.project(a.map((v, k) => (v + b[k]) / 2));
  };
  const independentCircle = 4;
  const circlePoint = (idx) => {
    const c = t.curves23.items[idx];
    return t.measurement6.project(c.center.map((v, k) => v + c.x[k] * c.radius));
  };
  const state = () => ({
    A: t.measurement6.A ? t.angle036.label(t.measurement6.A) : null,
    B: t.measurement6.B ? t.angle036.label(t.measurement6.B) : null,
    text: document.querySelector("#measureResult5").textContent,
  });
  const run = async (name, types, first, second, expected) => {
    reset(types);
    await wait(100);
    if (first.face != null) t.angle036.select(null, null, first.face);
    else clickPoint(first.point);
    await wait(900);
    if (second) {
      if (second.face != null) t.angle036.select(null, null, second.face);
      else clickPoint(second.point);
      await wait(1200);
    }
    const s = state();
    const match = s.text.match(/([\d.]+)°/);
    const value = match ? Number(match[1]) : null;
    const ok = expected == null
      ? value == null && /unavailable/i.test(s.text)
      : value != null && Math.abs(value - expected) < 1e-4;
    return { name, ...s, expected, ok };
  };

  const results = [];
  results.push(await run("circular-edge-plane", ["plane", "curve-plane"], { point: edgePoint(0) }, { face: 3 }, 0));
  results.push(await run("circular-edge-axis", ["plane", "line", "axis"], { point: edgePoint(0) }, { face: 3 }, 90));
  results.push(await run("cone-axis", ["plane", "line", "axis", "curve-plane"], { face: 14 }, { face: 3 }, 0));
  results.push(await run("torus-axis", ["plane", "line", "axis", "curve-plane"], { face: 15 }, { face: 3 }, 0));
  results.push(await run("cylinder-axis", ["plane", "line", "axis", "curve-plane"], { face: 1 }, { face: 3 }, 90));
  results.push(await run("independent-circle-axis", ["plane", "line", "axis"], { point: circlePoint(independentCircle) }, { face: 3 }, 90));
  results.push(await run("independent-circle-plane", ["plane", "curve-plane"], { point: circlePoint(independentCircle) }, { face: 3 }, 0));
  results.push(await run("bspline-curve-plane", ["plane", "curve-plane"], { point: edgePoint(1) }, { face: 3 }, 90));
  results.push(await run("line-edge", ["plane", "line", "axis", "curve-plane"], { point: edgeMid(9) }, { face: 3 }, 0));
  results.push(await run("line-edge-mid", ["plane", "line", "axis", "curve-plane"], { point: edgeMid(9) }, { face: 3 }, 0));
  results.push(await run("line-bspline-straight", ["plane", "line", "axis", "curve-plane"], { point: edgeMid(5) }, { face: 3 }, 90));
  results.push(await run("edge-tangent-fallback", ["plane", "tangent"], { point: edgeMid(5) }, { face: 3 }, 90));
  results.push(await run("priority-brep-over-independent", ["plane", "curve-plane"], { point: circlePoint(2) }, { face: 3 }, 90));

  reset(["plane", "line", "axis", "curve-plane"]);
  await wait(100);
  const cyclePoint = edgePoint(0);
  clickPoint(cyclePoint);
  await wait(1000);
  const cycleFirst = state();
  clickPoint(cyclePoint);
  await wait(1000);
  const cycleSecond = state();
  results.push({
    name: "circular-edge-cycle",
    first: cycleFirst,
    second: cycleSecond,
    ok: /^Circular edge plane/.test(cycleFirst.A || "") && /^Circular edge axis/.test(cycleSecond.B || ""),
  });

  reset(["plane"]);
  await wait(100);
  t.angle036.select(null, null, 14);
  await wait(1200);
  const disabled = state();
  results.push({
    name: "axis-disabled",
    ...disabled,
    expected: null,
    ok: !disabled.A && /unavailable/i.test(disabled.text),
  });

  const body = t.nav14.faceBodies17[14]?.[0];
  if (body != null) {
    t.nav14.shown[body] = false;
    t.nav14.apply();
    reset(["plane", "line", "axis", "curve-plane"]);
    await wait(100);
    t.angle036.select(null, null, 14);
    await wait(1200);
    const hidden = state();
    results.push({
      name: "hidden-cone",
      ...hidden,
      expected: null,
      ok: !hidden.A && /unavailable/i.test(hidden.text),
    });
    t.nav14.shown.fill(true);
    t.nav14.apply();
  }

  reset(["plane", "line", "axis", "curve-plane"]);
  await wait(100);
  const initialCount = document.querySelector("#snapCount7").textContent;
  const axisButton = document.querySelector('#snapAngleButtons7 [data-snap="axis"]');
  axisButton.click();
  await wait(100);
  const toggledOff = {
    count: document.querySelector("#snapCount7").textContent,
    pressed: axisButton.getAttribute("aria-pressed"),
  };
  const tangentPressed = document.querySelector('#snapAngleButtons7 [data-snap="tangent"]').getAttribute("aria-pressed");
  document.querySelector("#snapAll7").click();
  await wait(100);
  const toggledAll = { count: document.querySelector("#snapCount7").textContent };
  const panel = {
    visible: !document.querySelector("#snapPanel7").hidden,
    title: document.querySelector("#snapTitleText7").textContent,
    count: document.querySelector("#snapCount7").textContent,
    filterPresent: !!document.querySelector("#measureFilter5"),
    distHidden: document.querySelector("#snapButtons7").hidden,
    angleHidden: document.querySelector("#snapAngleButtons7").hidden,
    worldVisible: !document.querySelector("#snapWorld7").hidden,
    worldToggleVisible: !document.querySelector("#snapWorldToggle7").hidden,
    directionVisible: !document.querySelector("#snapDirection7").hidden,
    initialCount,
    tangentPressed,
    toggledOff,
    toggledAll,
  };
  return { results, panel };
});

// V0.8.1 snap profiles: Inspect elements, Radius palette, Normal/world/direction.
out.snapProfiles = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mode = document.querySelector("#measureMode5");
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const setMode = async (v) => { mode.value = v; mode.dispatchEvent(new Event("change")); await wait(200); };
  const setInspect = (keys) => { t.snap7.inspectEnabled = new Set(keys); t.snap7.refresh(); };
  const setAngle = (keys) => { t.snap7.angleEnabled = new Set(keys); t.snap7.refresh(); };
  const findFacePoint = (pred) => {
    for (let y = 140; y < rect.height - 140; y += 20) {
      for (let x = 140; x < rect.width - 140; x += 20) {
        const h = t.pick(rect.left + x, rect.top + y, true);
        if (h && pred(t.worker6.kinds[h.id], h.id)) return { x: rect.left + x, y: rect.top + y, face: h.id, point: h.point };
      }
    }
    return null;
  };
  const findFaceAway = (pred) => {
    for (let y = 140; y < rect.height - 140; y += 20) {
      for (let x = 140; x < rect.width - 140; x += 20) {
        const h = t.pick(rect.left + x, rect.top + y, true);
        if (!h || !pred(t.worker6.kinds[h.id], h.id)) continue;
        const e = t.measurement6.edgeScreenCandidates(x, y)[0];
        if (!e || e.dist > 400) return { x: rect.left + x, y: rect.top + y, face: h.id, point: h.point };
      }
    }
    return null;
  };
  const edgeMid = (id) => {
    const g = t.measurement6.edgeGroups.find((e) => e.id === id);
    const p = g.points, a = [p[0], p[1], p[2]], b = [p[p.length - 3], p[p.length - 2], p[p.length - 1]];
    const q = t.measurement6.project(a.map((v, k) => (v + b[k]) / 2));
    return { x: rect.left + q.x, y: rect.top + q.y };
  };
  const vertexPoint = () => {
    for (const v of t.measurement6.vertices) {
      const p = t.measurement6.project(v.point);
      if (p && p.x > 30 && p.y > 30 && p.x < rect.width - 30 && p.y < rect.height - 30) return { x: rect.left + p.x, y: rect.top + p.y, id: v.id };
    }
    return null;
  };
  const props = () => document.querySelector("#props").textContent;
  const result = () => document.querySelector("#measureResult5").textContent;
  const angleLabel = (r) => (r ? t.angle036.label(r) : null);
  const angleState = () => ({ A: angleLabel(t.measurement6.A), B: angleLabel(t.measurement6.B), text: result() });
  const plane = findFaceAway((k) => k === "plane");
  const cylinder = findFaceAway((k) => k === "cylinder");
  const edge = edgeMid(15);
  const vertex = vertexPoint();
  const vertexPts = [];
  for (const v of t.measurement6.vertices) {
    const p = t.measurement6.project(v.point);
    if (p && p.x > 30 && p.y > 30 && p.x < rect.width - 30 && p.y < rect.height - 30) {
      vertexPts.push({ x: rect.left + p.x, y: rect.top + p.y, id: v.id });
      if (vertexPts.length >= 4) break;
    }
  }
  const circle = (() => {
    const i = t.curves23.items.findIndex((c) => c.type === "circle");
    if (i < 0) return null;
    const c = t.curves23.items[i], p = t.measurement6.project(c.center);
    return p ? { x: rect.left + p.x, y: rect.top + p.y, id: i } : null;
  })();

  // Inspect defaults and body/element selection.
  await setMode("inspect");
  await wait(200);
  const inspectDefault = { title: document.querySelector("#snapTitleText7").textContent, count: document.querySelector("#snapCount7").textContent, set: [...t.snap7.inspectEnabled] };
  const collapseOpen = { bodyHidden: document.querySelector("#snapBody7").hidden, panel: document.querySelector("#snapPanel7").classList.contains("collapsed"), arrow: document.querySelector("#snapCollapse7").textContent, expanded: document.querySelector("#snapCollapse7").getAttribute("aria-expanded") };
  document.querySelector("#snapCollapse7").click();
  await wait(150);
  const collapseClosed = { bodyHidden: document.querySelector("#snapBody7").hidden, panel: document.querySelector("#snapPanel7").classList.contains("collapsed"), arrow: document.querySelector("#snapCollapse7").textContent, expanded: document.querySelector("#snapCollapse7").getAttribute("aria-expanded"), set: [...t.snap7.inspectEnabled] };
  await setMode("measure");
  await wait(150);
  const collapseMode = { title: document.querySelector("#snapTitleText7").textContent, count: document.querySelector("#snapCount7").textContent, bodyHidden: document.querySelector("#snapBody7").hidden };
  document.querySelector("#snapCollapse7").click();
  await wait(150);
  const collapseReopen = { bodyHidden: document.querySelector("#snapBody7").hidden, arrow: document.querySelector("#snapCollapse7").textContent };
  await setMode("inspect");
  await wait(150);
  t.inspect17.clearSelection();
  t.inspect17.click(plane.x, plane.y);
  await wait(600);
  const body = { props: props().slice(0, 80), marked: t.nav14.marked.size };
  setInspect(["face"]);
  t.inspect17.click(plane.x, plane.y);
  await wait(500);
  const face = { props: props().slice(0, 60), marked: t.nav14.marked.size, target: t.inspect17.target?.kind || null };
  setInspect(["edge"]);
  t.inspect17.click(edge.x, edge.y);
  await wait(600);
  const edgeSel = { props: props().slice(0, 120), target: t.inspect17.target?.kind, id: t.inspect17.target?.id, overlay: document.querySelector("#inspectEdgeA7").getAttribute("visibility") };
  setInspect(["vertex"]);
  t.inspect17.click(vertex.x, vertex.y);
  await wait(500);
  const vertexSel = { props: props().slice(0, 90), target: t.inspect17.target?.kind, id: t.inspect17.target?.id };
  setInspect(["axis"]);
  t.inspect17.click(cylinder.x, cylinder.y);
  await wait(700);
  const axisSel = { props: props().slice(0, 100), target: t.inspect17.target?.kind };
  const centerSel = circle ? (setInspect(["center"]), t.inspect17.click(circle.x, circle.y), await wait(500), { props: props().slice(0, 90), target: t.inspect17.target?.kind }) : { skipped: true };
  setInspect(["body", "edge"]);
  t.inspect17.click(edge.x, edge.y);
  await wait(500);
  const priorityEdge = { target: t.inspect17.target?.kind, marked: t.nav14.marked.size };
  t.inspect17.click(plane.x, plane.y);
  await wait(500);
  const priorityBody = { target: t.inspect17.target?.kind || null, marked: t.nav14.marked.size, props: props().slice(0, 60) };

  // Radius palette.
  await setMode("radius");
  await wait(200);
  const radiusDefault = { title: document.querySelector("#snapTitleText7").textContent, count: document.querySelector("#snapCount7").textContent, set: [...t.snap7.radiusEnabled] };
  const faceCand = t.measurement6.radiusCandidate(cylinder.x, cylinder.y);
  t.measurement6.radius(faceCand, ++t.measurement6.token);
  await wait(700);
  const radiusFace = { kind: faceCand?.kind, text: result() };
  const edgeCand = t.measurement6.radiusCandidate(edge.x, edge.y);
  t.measurement6.radius(edgeCand, ++t.measurement6.token);
  await wait(700);
  const radiusEdge = { kind: edgeCand?.kind, text: result() };
  const curvePoint = (() => {
    const i = t.curves23.items.findIndex((c) => c.type === "circle" || c.type === "arc");
    if (i < 0) return null;
    const c = t.curves23.items[i], a = (c.startAngle || 0) + (c.type === "circle" ? 2 * Math.PI : c.sweep || 0) * 0.25;
    const p = c.center.map((v, k) => v + c.radius * (c.x[k] * Math.cos(a) + c.y[k] * Math.sin(a)));
    const q = t.measurement6.project(p);
    return q ? { x: rect.left + q.x, y: rect.top + q.y } : null;
  })();
  const curveCand = curvePoint ? t.measurement6.radiusCandidate(curvePoint.x, curvePoint.y) : null;
  if (curveCand) { t.measurement6.radius(curveCand, ++t.measurement6.token); await wait(500); }
  const radiusCurve = { kind: curveCand?.kind, text: result() };
  document.querySelector('#snapButtons7 [data-snap="edge"]').click();
  const edgeCandOff = t.measurement6.radiusCandidate(edge.x, edge.y);
  document.querySelector('#snapButtons7 [data-snap="edge"]').click();

  // Angle normal, world axes and two-point direction.
  await setMode("angle");
  setAngle(["plane", "normal", "line", "axis", "curve-plane"]);
  await wait(200);
  const angleDefault = { count: document.querySelector("#snapCount7").textContent, normal: document.querySelector('#snapAngleButtons7 [data-snap="normal"]').getAttribute("aria-pressed"), worldClosed: document.querySelector("#snapWorld7").hidden, worldToggle: !document.querySelector("#snapWorldToggle7").hidden, direction: !document.querySelector("#snapDirection7").hidden };
  setAngle(["plane", "normal"]);
  t.measurement6.reset();
  await wait(100);
  t.angle036.select(plane.x, plane.y);
  await wait(800);
  const planeFirst = angleState();
  t.angle036.select(plane.x, plane.y);
  await wait(1000);
  const planeCycle = angleState();
  setAngle(["normal"]);
  t.measurement6.reset();
  await wait(100);
  t.angle036.select(cylinder.x, cylinder.y);
  await wait(900);
  const normalA = angleState();
  t.angle036.resetMeasurement();
  await wait(100);
  t.angle036.select(cylinder.x, cylinder.y);
  t.angle036.resetMeasurement();
  await wait(900);
  const pendingCleared = { A: t.measurement6.A, B: t.measurement6.B, text: document.querySelector("#measureResult5").textContent };
  setAngle(["plane"]);
  t.measurement6.reset();
  await wait(100);
  t.angle036.select(null, null, plane.face);
  await wait(700);
  t.snap7.setWorldOpen(true);
  await wait(100);
  const worldOpenBefore = { row: !document.querySelector("#snapWorld7").hidden, graphic: document.querySelector("#worldAxes7").getAttribute("visibility") };
  t.angle036.useWorld(0);
  await wait(900);
  const worldB = { ...angleState(), line: document.querySelector("#worldAxes7").getAttribute("visibility"), triad: document.querySelector("#axis-x").classList.contains("triadActive7") };
  t.measurement6.reset();
  await wait(100);
  t.angle036.useWorld(1);
  await wait(300);
  t.angle036.select(null, null, plane.face);
  await wait(900);
  const worldA = angleState();
  t.angle036.resetMeasurement();
  await wait(300);
  const cleared = { A: t.measurement6.A, B: t.measurement6.B, worldRow: document.querySelector("#snapWorld7").hidden, expanded: document.querySelector("#snapWorldToggle7").getAttribute("aria-expanded"), worldGraphic: document.querySelector("#worldAxes7").getAttribute("visibility"), angleGraphic: document.querySelector("#angleQuota036").getAttribute("visibility"), text: document.querySelector("#measureResult5").textContent, triad: document.querySelector("#axis-x").classList.contains("triadActive7") };
  const directionPoints = [...vertexPts];
  if (circle) directionPoints.push(circle);
  t.measurement6.reset();
  await wait(100);
  t.angle036.beginDirection();
  await wait(100);
  t.angle036.directionClick(directionPoints[0].x, directionPoints[0].y);
  await wait(100);
  t.angle036.directionHover(directionPoints[1].x, directionPoints[1].y, ++t.measurement6.token);
  await wait(150);
  const directionStep = document.querySelector("#guideText7").textContent;
  const directionPreview = document.querySelector("#directionPreview7").getAttribute("visibility");
  const directionLabel = { text: document.querySelector("#directionLabel7").textContent, visible: document.querySelector("#directionLabel7").getAttribute("visibility") };
  t.angle036.directionClick(directionPoints[1].x, directionPoints[1].y);
  await wait(900);
  const directionA = { ...angleState(), line: document.querySelector("#dirA7").getAttribute("visibility") };
  t.angle036.select(null, null, plane.face);
  await wait(900);
  const directionFace = angleState();
  t.measurement6.reset();
  await wait(100);
  t.angle036.beginDirection();
  await wait(100);
  t.angle036.directionClick(directionPoints[0].x, directionPoints[0].y);
  await wait(100);
  t.angle036.directionClick(directionPoints[1].x, directionPoints[1].y);
  await wait(900);
  t.angle036.beginDirection();
  await wait(100);
  const directionBRole = document.querySelector("#guideText7").textContent;
  t.angle036.directionClick(directionPoints[2].x, directionPoints[2].y);
  await wait(100);
  t.angle036.directionClick(directionPoints[3].x, directionPoints[3].y);
  await wait(1000);
  const directionB = { ...angleState(), lineA: document.querySelector("#dirA7").getAttribute("visibility"), lineB: document.querySelector("#dirB7").getAttribute("visibility") };
  t.angle036.beginDirection();
  await wait(100);
  t.angle036.directionClick(directionPoints[0].x, directionPoints[0].y);
  await wait(100);
  t.angle036.resetMeasurement();
  await wait(300);
  const directionCleared = { active: t.angle036.directionActive(), guide: document.querySelector("#guide7").hidden, A: t.measurement6.A, B: t.measurement6.B, worldRow: document.querySelector("#snapWorld7").hidden };

  // Axis vs trimmed edge/face distance.
  await setMode("measure");
  await wait(200);
  const axisData = await t.worker6.query("FACE", { face: cylinder.face });
  const axisRef = { kind: "axis", id: cylinder.face, face: cylinder.face, point: [axisData.location.x, axisData.location.y, axisData.location.z], axis: [axisData.axis.x, axisData.axis.y, axisData.axis.z] };
  const edgeGroup = t.measurement6.edgeGroups.find((g) => g.id === 15);
  const edgeRef = { kind: "edge", id: edgeGroup.id, edgeId: edgeGroup.edgeId, point: edgeGroup.points.slice(0, 3) };
  t.measurement6.reset();
  await wait(100);
  t.measurement6.choose(axisRef);
  await wait(100);
  t.measurement6.choose(edgeRef);
  await wait(1800);
  const axisEdge = { text: document.querySelector("#measureResult5").textContent, result: t.measurement6.lastResult };
  t.measurement6.reset();
  await wait(100);
  t.measurement6.choose(axisRef);
  await wait(100);
  t.measurement6.choose({ kind: "face", id: plane.face, face: plane.face });
  await wait(1800);
  const axisFace = { text: document.querySelector("#measureResult5").textContent, result: t.measurement6.lastResult };

  // Direction graphics must disappear on mode change/rotation and Clear.
  await setMode("angle");
  await wait(150);
  t.measurement6.reset();
  await wait(100);
  t.angle036.beginDirection();
  await wait(100);
  t.angle036.directionClick(directionPoints[0].x, directionPoints[0].y);
  await wait(100);
  t.angle036.directionClick(directionPoints[1].x, directionPoints[1].y);
  await wait(700);
  t.angle036.select(null, null, plane.face);
  await wait(900);
  const directionRefBefore = {
    refLine: document.querySelector("#angleRefLines036").getAttribute("visibility"),
    path: (document.querySelector("#angleRefLines036").getAttribute("d") || "").length,
  };
  await setMode("inspect");
  t.state.q = [-0.31, 0.47, 0.18, 0.81];
  t.state.dirty = true;
  t.measurement6.draw();
  await wait(300);
  const directionModeClear = {
    preview: document.querySelector("#directionPreview7").getAttribute("visibility"),
    refs: document.querySelector("#directionRefs7").getAttribute("visibility"),
    lineA: document.querySelector("#dirA7").getAttribute("visibility"),
    refLine: document.querySelector("#angleRefLines036").getAttribute("visibility"),
    path: (document.querySelector("#angleRefLines036").getAttribute("d") || "").length,
  };
  document.querySelector("#clearMeasure5").click();
  await wait(300);
  const directionAfterClear = {
    preview: document.querySelector("#directionPreview7").getAttribute("visibility"),
    refs: document.querySelector("#directionRefs7").getAttribute("visibility"),
    lineA: document.querySelector("#dirA7").getAttribute("visibility"),
    refLine: document.querySelector("#angleRefLines036").getAttribute("visibility"),
    path: (document.querySelector("#angleRefLines036").getAttribute("d") || "").length,
    guide: document.querySelector("#guide7").hidden,
  };
  await setMode("angle");
  await wait(150);
  t.measurement6.reset();
  await wait(100);
  t.angle036.beginDirection();
  await wait(100);
  t.angle036.directionClick(directionPoints[0].x, directionPoints[0].y);
  await wait(100);
  await setMode("measure");
  await wait(250);
  const directionMidSwitch = {
    active: t.angle036.directionActive(),
    preview: document.querySelector("#directionPreview7").getAttribute("visibility"),
    guide: document.querySelector("#guide7").hidden,
  };

  return { inspectDefault, collapseOpen, collapseClosed, collapseMode, collapseReopen, body, face, edgeSel, vertexSel, axisSel, centerSel, priorityEdge, priorityBody, radiusDefault, radiusFace, radiusEdge, radiusCurve, edgeCandOff: edgeCandOff?.kind || null, angleDefault, planeFirst, planeCycle, normalA, pendingCleared, worldOpenBefore, worldB, worldA, cleared, directionStep, directionPreview, directionLabel, directionA, directionFace, directionBRole, directionB, directionCleared, axisEdge, axisFace, directionRefBefore, directionModeClear, directionAfterClear, directionMidSwitch };
});

// Local radius of the cylindrical face #1 (Face 2).
await page.selectOption("#measureMode5", "radius");
await page.waitForTimeout(200);
await page.evaluate(() => {
  const t = window.CADInspectorTest;
  t.measurement6.A = t.measurement6.B = null;
  t.measurement6.token = (t.measurement6.token || 0) + 1;
  t.measurement6.radius({ kind: "face", face: 1, point: [0, 0, 0] }, t.measurement6.token);
});
await page
  .waitForFunction(() => /Local Radius/i.test(document.querySelector("#measureResult5")?.textContent || ""), null, { timeout: 30000 })
  .catch(() => undefined);
out.radius = await page.locator("#measureResult5").textContent();

// STL mesh distance.
await page.setInputFiles("#file", stlPath);
await page.waitForFunction(() => /STL · Mesh/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
await page.waitForTimeout(500);
out.stlStatus = await page.locator("#status").textContent();
out.stl = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const units = document.getElementById("meshUnit037");
  units.value = "mm";
  const count = t.stl037.data.count;
  const centroid = (id) => {
    const tri = t.stl037.triangle(id);
    return [0, 1, 2].map((k) => (tri[0][k] + tri[1][k] + tri[2][k]) / 3);
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let best = null;
  for (let a = 0; a < count; a++) {
    for (let b = a + 1; b < count; b++) {
      const d = dist(centroid(a), centroid(b));
      if (!best || d > best.d) best = { a, b, d };
    }
  }
  const results = [];
  for (const [a, b] of [[best.a, best.b], [0, 6], [0, 8]]) {
    t.stl037.A = { id: a, v: null };
    t.stl037.B = { id: b, v: null };
    t.stl037.result = null;
    t.stl037.measure();
    t.stl037.report();
    results.push({ a, b, text: document.getElementById("meshResult037").textContent });
  }
  return { best, results };
});

// WCS cycle on the loaded STL, with complete cleanup when off.
const wcsState = () => page.evaluate(() => {
  const ids = ["wcs025Origin", "wcs025Label", "wcs025X", "wcs025Y", "wcs025Z"];
  const group = document.querySelector("#wcs025");
  return {
    badge: document.querySelector("#wcs025Badge").textContent,
    aria: document.querySelector("#wcs025Btn").getAttribute("aria-pressed"),
    mode: document.querySelector("#wcs025Btn").dataset.mode,
    group: group.getAttribute("visibility"),
    display: group.getAttribute("display"),
    partsHidden: ids.every((id) => document.getElementById(id).getAttribute("visibility") === "hidden"),
  };
});
out.wcs = { default: await wcsState() };
await page.click("#wcs025Btn");
await page.waitForTimeout(200);
out.wcs.depth = await wcsState();
await page.click("#wcs025Btn");
await page.waitForTimeout(200);
out.wcs.front = await wcsState();
await page.keyboard.down("Shift");
await page.click("#wcs025Btn");
await page.keyboard.up("Shift");
await page.waitForTimeout(200);
out.wcs.off = await wcsState();

// Dynamic sections on the loaded STL.
const sectionsState = () => page.evaluate(() => ({
  badge: document.querySelector("#sections080Badge").textContent,
  aria: document.querySelector("#sections080Btn").getAttribute("aria-pressed"),
  summary: document.querySelector("#sections080Summary").textContent,
  unit: document.querySelector("#sections080Unit").textContent,
  checkedX: document.querySelector("#sections080xOn").checked,
  checkedY: document.querySelector("#sections080yOn").checked,
  cap: document.querySelector("#sections080Cap").checked,
  capDisabled: document.querySelector("#sections080Cap").disabled,
  capHint: document.querySelector("#sections080CapHint").textContent,
  valueX: document.querySelector("#sections080xVal").value,
  flipX: document.querySelector("#sections080xFlip").getAttribute("aria-pressed"),
  rangeMin: Number(document.querySelector("#sections080xRange").min),
  rangeMax: Number(document.querySelector("#sections080xRange").max),
}));
out.sections = { default: await sectionsState() };
await page.click("#sections080Btn");
await page.check("#sections080xOn");
await page.waitForTimeout(200);
out.sections.enabled = await sectionsState();
await page.evaluate(() => {
  const range = document.querySelector("#sections080xRange");
  const lo = Number(range.min), hi = Number(range.max);
  range.value = String(lo + (hi - lo) * 0.25);
  range.dispatchEvent(new Event("input", { bubbles: true }));
  range.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(200);
await page.click("#sections080xFlip");
await page.waitForTimeout(150);
out.sections.slider = await sectionsState();
await page.check("#sections080yOn");
await page.waitForTimeout(200);
out.sections.multi = await sectionsState();
await page.click("#sections080Clear");
await page.waitForTimeout(200);
out.sections.cleared = await sectionsState();
await page.click("#sections080Close");
await page.waitForTimeout(200);

await page.screenshot({ path: path.join(root, "build", "final-ui-regression.png") });
console.log(JSON.stringify(out, null, 2));
await browser.close();
const snap = out.angleSnap;
const snapPanelOk = snap?.panel?.visible === true &&
  snap.panel.title === "⌖ Snap Angle" &&
  snap.panel.filterPresent === false &&
  snap.panel.distHidden === true &&
  snap.panel.angleHidden === false &&
  snap.panel.worldVisible === false &&
  snap.panel.worldToggleVisible === true &&
  snap.panel.directionVisible === true &&
  snap.panel.initialCount === "4/6" &&
  snap.panel.tangentPressed === "false" &&
  snap.panel.toggledOff.count === "3/6" &&
  snap.panel.toggledOff.pressed === "false" &&
  snap.panel.toggledAll.count === "6/6";
const em = out.edgeMapping;
const edgeMappingOk = em?.count > 0 && em.mismatches.length === 0 &&
  em.hover?.id === 15 && em.hover.label === "Straight edge #16" &&
  em.hover.geometryDelta != null && em.hover.geometryDelta < 1e-3;
const de = out.distanceEdge;
const distanceEdgeOk = de?.edge26?.A?.kind === "edge" && de.edge26.A.id === 26 &&
  de?.edge29?.A?.kind === "edge" && de.edge29.A.id === 29 &&
  de?.edge13?.A?.kind === "vertex" && de.edge13.A.id === 13 &&
  de?.edge9Mid?.A?.kind === "edge" && de.edge9Mid.A.id === 9 &&
  /28\.542267 mm/.test(de?.edgeFace?.text || "");
const sp = out.snapProfiles;
const inspectSnapOk = sp?.inspectDefault?.count === "1/8" &&
  sp.inspectDefault.set.length === 1 && sp.inspectDefault.set[0] === "body" &&
  sp.body?.marked === 1 && /^Body/.test(sp.body.props) &&
  /^Face B-Rep/.test(sp.face?.props || "") && sp.face.marked === 0 &&
  sp.edgeSel?.target === "edge" && sp.edgeSel.overlay === "visible" && /Edge B-Rep/.test(sp.edgeSel.props) &&
  sp.vertexSel?.target === "vertex" && /Coordinates/.test(sp.vertexSel.props || "") &&
  sp.axisSel?.target === "axis" && /Geometry axis/.test(sp.axisSel.props || "") &&
  (sp.centerSel?.skipped || sp.centerSel?.target === "center") &&
  sp.priorityEdge?.target === "edge" && sp.priorityBody?.target == null && sp.priorityBody?.marked >= 1;
const radiusSnapOk = sp?.radiusDefault?.count === "3/3" && sp.radiusDefault.title === "⌖ Snap Radius" &&
  sp.radiusFace?.kind === "point-face" && /Local Radius B-Rep/.test(sp.radiusFace.text || "") &&
  sp.radiusEdge?.kind === "point-edge" && /Local Radius/.test(sp.radiusEdge.text || "") &&
  sp.radiusCurve?.kind === "independent-curve" && /STEP Curve/.test(sp.radiusCurve.text || "") &&
  sp.edgeCandOff === "point-face";
const angleNewOk = sp?.angleDefault?.count === "5/6" && sp.angleDefault.normal === "true" &&
  sp.angleDefault.worldClosed === true && sp.angleDefault.worldToggle === true &&
  sp.angleDefault.direction === true &&
  /^Planar face #/.test(sp.planeFirst?.A || "") &&
  /^Planar face normal #/.test(sp.planeCycle?.B || "") && /90\.0000°/.test(sp.planeCycle?.text || "") &&
  /^Surface normal #/.test(sp.normalA?.A || "") &&
  sp.pendingCleared?.A == null && sp.pendingCleared?.B == null && /^Select two/.test(sp.pendingCleared?.text || "") &&
  sp.worldOpenBefore?.row === true && sp.worldOpenBefore?.graphic === "hidden" &&
  sp.worldB?.B === "World X axis" && sp.worldB?.line === "visible" && sp.worldB?.triad === true &&
  sp.worldA?.A === "World Y axis" &&
  sp.cleared?.A == null && sp.cleared?.B == null && sp.cleared?.worldRow === true &&
  sp.cleared?.expanded === "false" && sp.cleared?.worldGraphic === "hidden" &&
  sp.cleared?.angleGraphic === "hidden" && /^Select two/.test(sp.cleared?.text || "") && sp.cleared?.triad === false &&
  /for A/.test(sp.directionStep || "") && /second point/.test(sp.directionStep || "") &&
  sp.directionPreview === "visible" && sp.directionLabel?.visible === "hidden" && !/mm/.test(sp.directionLabel?.text || "") &&
  sp.directionA?.A === "Two-point direction" && sp.directionA?.line === "visible" &&
  /^Planar face/.test(sp.directionFace?.B || "") && /Two-point direction/.test(sp.directionFace?.text || "") &&
  /for B/.test(sp.directionBRole || "") && /first point/.test(sp.directionBRole || "") &&
  sp.directionB?.A === "Two-point direction" && sp.directionB?.B === "Two-point direction" &&
  sp.directionB?.lineA === "visible" && sp.directionB?.lineB === "visible" && /°/.test(sp.directionB?.text || "") &&
  sp.directionCleared?.active === false && sp.directionCleared?.guide === true &&
  sp.directionCleared?.A == null && sp.directionCleared?.B == null && sp.directionCleared?.worldRow === true;
const collapseOk = sp?.collapseOpen?.bodyHidden === false && sp.collapseOpen.panel === false &&
  sp.collapseOpen.arrow === "▴" && sp.collapseOpen.expanded === "true" &&
  sp?.collapseClosed?.bodyHidden === true && sp.collapseClosed.panel === true &&
  sp.collapseClosed.arrow === "▾" && sp.collapseClosed.expanded === "false" &&
  sp.collapseClosed.set.length === 1 && sp.collapseClosed.set[0] === "body" &&
  sp?.collapseMode?.title === "⌖ Snap B-Rep" && sp.collapseMode.count === "3/9" &&
  sp.collapseMode.bodyHidden === true &&
  sp?.collapseReopen?.bodyHidden === false && sp.collapseReopen.arrow === "▴";
const axisDistanceOk = /mm/.test(sp?.axisEdge?.text || "") && !/Unable/.test(sp.axisEdge.text || "") &&
  sp.axisEdge?.result?.method === "B-Rep infinite axis" && sp.axisEdge.result.value > 0 &&
  Array.isArray(sp.axisEdge.result.points) && sp.axisEdge.result.points.length === 2 &&
  /mm/.test(sp?.axisFace?.text || "") && !/Unable/.test(sp.axisFace.text || "") &&
  sp.axisFace?.result?.method === "B-Rep infinite axis" && sp.axisFace.result.value > 0;
const directionLifecycleOk = sp?.directionRefBefore?.refLine === "visible" &&
  sp.directionRefBefore.path > 0 &&
  sp?.directionModeClear?.preview === "hidden" &&
  sp.directionModeClear.refs === "hidden" && sp.directionModeClear.lineA === "hidden" &&
  sp.directionModeClear.refLine === "hidden" && sp.directionModeClear.path === 0 &&
  sp?.directionAfterClear?.preview === "hidden" && sp.directionAfterClear.refs === "hidden" &&
  sp.directionAfterClear.lineA === "hidden" && sp.directionAfterClear.refLine === "hidden" &&
  sp.directionAfterClear.path === 0 && sp.directionAfterClear.guide === true &&
  sp?.directionMidSwitch?.active === false && sp.directionMidSwitch.preview === "hidden" &&
  sp.directionMidSwitch.guide === true;
const wcsOk = out.wcs?.default?.badge === "" && out.wcs.default.aria === "false" &&
  out.wcs.default.mode === "off" && out.wcs.default.group === "hidden" &&
  out.wcs.depth?.badge === "3D" && out.wcs.depth.aria === "true" &&
  out.wcs.depth.mode === "depth" && out.wcs.depth.group === "visible" &&
  out.wcs.front?.badge === "TOP" && out.wcs.front.mode === "front" &&
  out.wcs.front.group === "visible" &&
  out.wcs.off?.badge === "" && out.wcs.off.group === "hidden" &&
  out.wcs.off.display === "none" && out.wcs.off.partsHidden === true;
const sectionsOk = out.sections?.default?.badge === "" && out.sections.default.aria === "false" &&
  out.sections.default.checkedX === false && /Unit:/.test(out.sections.default.unit || "") &&
  out.sections.default.rangeMax > out.sections.default.rangeMin &&
  out.sections.default.cap === true && out.sections.default.capDisabled === false &&
  /Filled|Cap/.test(out.sections.default.capHint || "") &&
  out.sections.enabled?.badge === "1" && out.sections.enabled.aria === "true" &&
  out.sections.enabled.summary === "1 active" && out.sections.enabled.checkedX === true &&
  out.sections.enabled.cap === true &&
  out.sections.slider?.valueX !== out.sections.enabled.valueX &&
  out.sections.slider?.flipX === "true" &&
  out.sections.multi?.badge === "2" && out.sections.multi.summary === "2 active" &&
  out.sections.multi.checkedY === true &&
  out.sections.cleared?.badge === "" && out.sections.cleared.aria === "false" &&
  out.sections.cleared.checkedX === false && out.sections.cleared.checkedY === false &&
  out.sections.cleared.cap === true;
if (errors.length || consoleErrors.length || snap?.results.some((r) => !r.ok) || !snapPanelOk || !distanceEdgeOk || !edgeMappingOk || !inspectSnapOk || !radiusSnapOk || !angleNewOk || !collapseOk || !axisDistanceOk || !directionLifecycleOk || !wcsOk || !sectionsOk) process.exitCode = 1;
