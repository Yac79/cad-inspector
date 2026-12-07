#!/usr/bin/env node
/**
 * Interaction benchmark on the real STEP file using the TEST build.
 * Reports import time/triangles, new pick/edge/candidate latency and the
 * legacy full-scan equivalents for comparison.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(
  root,
  process.argv[2] || "build/archive/CAD_Inspector_V0.8.1_BUILD1_TEST.html",
);
const stepPath = path.resolve(
  root,
  process.argv[3] || process.env.CAD_TEST_MODEL || "test-data/large-test-model.stp",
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
page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
const started = Date.now();
await page.setInputFiles("#file", stepPath);
await page.locator("#importQualityStart033").waitFor({ state: "visible", timeout: 5000 }).then(() => page.click("#importQualityStart033")).catch(() => undefined);
await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 300000 });
await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
const importMs = Date.now() - started;
const out = await page.evaluate(() => {
  const t = window.CADInspectorTest;
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const px = rect.width / 2, py = rect.height / 2;
  const time = (n, fn) => {
    const s = performance.now();
    for (let i = 0; i < n; i++) fn();
    return (performance.now() - s) / n;
  };

  // V0.6.2 behaviour: every triangle is tested and allocates vectors.
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const add = (a, b, s = 1) => a.map((v, i) => v + s * b[i]);
  const mul = (a, s) => a.map((v) => v * s);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const legacyPick = () => {
    const nx = (cx - rect.left) / rect.width * 2 - 1;
    const ny = 1 - (cy - rect.top) / rect.height * 2;
    const aspect = rect.width / rect.height;
    const [r, u, b] = t.basis2();
    const origin = add(t.state.target, add(mul(r, (nx - t.state.pan[0]) * aspect / t.state.scale), mul(u, (ny - t.state.pan[1]) / t.state.scale)));
    const dir = mul(b, -1), p = t.mesh.positions, idx = t.mesh.indices, triFace = t.triFace;
    let best = Infinity;
    for (let i = 0; i < idx.length; i += 3) {
      if (!t.nav14.face(triFace[i / 3])) continue;
      const a = idx[i] * 3, c = idx[i + 1] * 3, d = idx[i + 2] * 3;
      const A = [p[a], p[a + 1], p[a + 2]], B = [p[c], p[c + 1], p[c + 2]], C = [p[d], p[d + 1], p[d + 2]];
      const e1 = sub(B, A), e2 = sub(C, A), h = cross(dir, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-10) continue;
      const inv = 1 / det, s = sub(origin, A), uu = inv * dot(s, h);
      if (uu < 0 || uu > 1) continue;
      const q = cross(s, e1), vv = inv * dot(dir, q);
      if (vv < 0 || uu + vv > 1) continue;
      const dist = inv * dot(e2, q);
      if (dist < best) best = dist;
    }
  };
  // V0.6.2 behaviour: every edge group scanned, each point re-projected.
  const legacyEdge = () => {
    const m = t.measurement6;
    for (const g of m.edgeGroups) {
      if (!t.nav14.idsVisible(t.nav14.data?.gOwners[g.id])) continue;
      const p = g.points;
      let prev = null;
      for (let i = 0; i < p.length; i += 3) {
        const q = m.project([p[i], p[i + 1], p[i + 2]]);
        if (q && prev) {
          const dx = q.x - prev.x, dy = q.y - prev.y, den = dx * dx + dy * dy;
          const tt = den ? Math.max(0, Math.min(1, ((px - prev.x) * dx + (py - prev.y) * dy) / den)) : 0;
          const x = prev.x + tt * dx, y = prev.y + tt * dy;
          if ((x - px) ** 2 + (y - py) ** 2 < 64) return true;
        }
        prev = q;
      }
    }
    return false;
  };

  t.measurement6.reset();
  t.measure5.mode = "measure";
  const pickFirst = (() => { const s = performance.now(); t.pick(cx, cy, true); return performance.now() - s; })();
  const pickAvg = time(30, () => t.pick(cx, cy, true));
  const edgeBuildFirst = (() => { const s = performance.now(); t.measurement6.edgeScreenCandidates(px, py); return performance.now() - s; })();
  const edgeAvg = time(30, () => t.measurement6.edgeScreenCandidates(px, py));
  const measureCandidateAvg = time(30, () => t.measurement6.screenCandidate(cx, cy));
  t.measure5.mode = "radius";
  const radiusCandidateAvg = time(30, () => t.measurement6.screenCandidate(cx, cy));
  const legacyPickAvg = time(2, legacyPick);
  const legacyEdgeAvg = time(2, legacyEdge);
  return {
    status: document.querySelector("#status").textContent,
    pickFirst, pickAvg, edgeBuildFirst, edgeAvg,
    measureCandidateAvg, radiusCandidateAvg,
    legacyPickAvg, legacyEdgeAvg,
  };
});
console.log(JSON.stringify({ html: path.basename(htmlPath), step: path.basename(stepPath), importMs, ...out, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
