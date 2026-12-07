#!/usr/bin/env node
/**
 * Known-value kernel checks for the exact API surface CAD Inspector uses.
 * Usage: node tools/test-kernel-measurements.mjs <package-dir-name>
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const packageName = process.argv[2] || "occt-wasm";
const entry = path.join(root, "node_modules", packageName, "dist", "index.js");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "node_modules", packageName, "package.json"), "utf8"));
const mod = await import(new URL(`file:///${entry.replaceAll("\\", "/")}`).href);
const OcctKernel = mod.OcctKernel;
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

const kernel = await OcctKernel.init();
const out = { package: packageName, version: pkg.version, checks: [] };
const check = (name, ok, actual, expected) => {
  out.checks.push({ name, ok, actual, expected });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: actual=${actual} expected=${expected}`);
};

{
  const box = kernel.makeBox(100, 100, 100);
  const vol = kernel.getVolume(box);
  const area = kernel.getSurfaceArea(box);
  const bbox = kernel.getBoundingBox(box);
  check("box volume", close(vol, 1_000_000), vol, 1_000_000);
  check("box area", close(area, 60_000), area, 60_000);
  check("box bbox X", close(bbox.xmax - bbox.xmin, 100), bbox.xmax - bbox.xmin, 100);
  check("box bbox Y", close(bbox.ymax - bbox.ymin, 100), bbox.ymax - bbox.ymin, 100);
  check("box bbox Z", close(bbox.zmax - bbox.zmin, 100), bbox.zmax - bbox.zmin, 100);
  kernel.release(box);
}

{
  const cyl = kernel.makeCylinder(25, 100);
  const vol = kernel.getVolume(cyl);
  const area = kernel.getSurfaceArea(cyl);
  const expectedVol = Math.PI * 25 * 25 * 100;
  const expectedArea = 2 * Math.PI * 25 * 100 + 2 * Math.PI * 25 * 25;
  check("cylinder volume", close(vol, expectedVol, 1e-5), vol, expectedVol);
  check("cylinder area", close(area, expectedArea, 1e-5), area, expectedArea);

  const faces = kernel.getSubShapes(cyl, "face");
  const surface = faces.map((f) => kernel.surfaceData(f)).find((d) => d.kind === "cylinder");
  check("cylinder surface radius", !!surface && close(surface.radius, 25), surface?.radius, 25);
  const faceCylinder = faces.map((f) => kernel.getFaceCylinderData(f)).find(Boolean);
  check("getFaceCylinderData radius", !!faceCylinder && close(faceCylinder.radius, 25), faceCylinder?.radius, 25);

  const edges = kernel.getSubShapes(cyl, "edge");
  const curves = edges.map((e) => kernel.curveData(e));
  const circle = curves.find((d) => d.kind === "circle" && close(d.radius, 25));
  check("circular edge radius", !!circle, circle?.radius, 25);

  edges.forEach((e) => kernel.release(e));
  faces.forEach((f) => kernel.release(f));
  kernel.release(cyl);
}

{
  const sphere = kernel.makeSphere(50);
  const vol = kernel.getVolume(sphere);
  const area = kernel.getSurfaceArea(sphere);
  const expectedVol = (4 / 3) * Math.PI * 50 ** 3;
  const expectedArea = 4 * Math.PI * 50 ** 2;
  check("sphere volume", close(vol, expectedVol, 1e-5), vol, expectedVol);
  check("sphere area", close(area, expectedArea, 1e-5), area, expectedArea);
  kernel.release(sphere);
}

{
  const a = kernel.makeBox(10, 10, 10);
  const b = kernel.makeBox(10, 10, 10);
  const moved = kernel.translate(b, 20, 0, 0);
  const dist = kernel.distanceBetween(a, moved);
  check("box min distance", close(dist, 10), dist, 10);
  const bbox = kernel.getBoundingBox(kernel.makeCompound([a, moved]));
  check("compound bbox X", close(bbox.xmax - bbox.xmin, 30), bbox.xmax - bbox.xmin, 30);
  kernel.release(a);
  kernel.release(b);
  kernel.release(moved);
}

const failed = out.checks.filter((c) => !c.ok);
out.failed = failed.length;
console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(root, "build", `kernel-measurements-${packageName}.json`), JSON.stringify(out, null, 2) + "\n", "utf8");
kernel[Symbol.dispose]?.();
if (failed.length) process.exitCode = 1;
