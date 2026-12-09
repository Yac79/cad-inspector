#!/usr/bin/env node
/**
 * V0.9.0: Measure Distance must accept the circle center of a B-Rep edge.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "build/archive/CAD_Inspector_V0.9.0_BUILD1_TEST.html");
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

const out = await page.evaluate(async () => {
  const t = window.CADInspectorTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mode = document.querySelector("#measureMode5");
  mode.value = "measure";
  mode.dispatchEvent(new Event("change"));
  await wait(250);
  const center = document.querySelector('#snapButtons7 [data-snap="center"]');
  if (!center) return { ok: false, reason: "center snap button missing" };
  if (center.getAttribute("aria-pressed") !== "true") center.click();
  await wait(150);
  const rect = document.querySelector("#viewport").getBoundingClientRect();
  let found = null;
  for (const g of t.measurement6.edgeGroups) {
    const d = await t.worker6.query("EDGE_CURVATURE9", { edge: g.edgeId });
    if (d.kind !== "circle" || !d.center) continue;
    const p = g.points;
    const a = [p[0], p[1], p[2]];
    const b = [p[p.length - 3], p[p.length - 2], p[p.length - 1]];
    const mid = a.map((v, k) => (v + b[k]) / 2);
    const s = t.measurement6.project(mid);
    if (!s) continue;
    const c = await t.measurement6.centerCandidate(rect.left + s.x, rect.top + s.y);
    if (c) {
      found = { g: g.id, edgeId: g.edgeId, s, c };
      break;
    }
  }
  if (!found) return { ok: false, reason: "no circular edge center candidate" };

  t.measurement6.reset();
  await wait(150);
  await t.measurement6.click(rect.left + found.s.x, rect.top + found.s.y);
  await wait(1200);
  const A = t.measurement6.A
    ? { kind: t.measurement6.A.kind, id: t.measurement6.A.id, edgeId: t.measurement6.A.edgeId }
    : null;
  t.select(3);
  await wait(1600);
  const text = document.querySelector("#measureResult5")?.textContent || "";
  return {
    ok: A?.kind === "center" && /mm/.test(text) && /center/i.test(text),
    A,
    text,
    expectedEdgeId: found.edgeId,
    candidate: { kind: found.c.kind, point: found.c.point },
  };
});

const result = {
  html: path.basename(htmlPath),
  ...out,
  errors,
  consoleErrors,
};
console.log(JSON.stringify(result, null, 2));
await browser.close();
if (!result.ok || errors.length) process.exit(1);
