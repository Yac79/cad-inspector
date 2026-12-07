#!/usr/bin/env node
/**
 * Kernel-level benchmark: same STEP through occt-wasm 5.17.2 and 5.24.1.
 * Usage:
 *   node tools/bench-kernel.mjs <package-dir-name>
 * Example:
 *   node tools/bench-kernel.mjs occt-wasm
 *   node tools/bench-kernel.mjs occt-wasm-517
 */
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

const root = path.resolve(import.meta.dirname, "..");
const packageName = process.argv[2] || "occt-wasm";
const packageDir = path.join(root, "node_modules", packageName);
const entry = path.join(packageDir, "dist", "index.js");
const stepPath = path.resolve(root, process.env.CAD_TEST_MODEL || "test-data/large-test-model.stp");

if (!fs.existsSync(entry)) throw new Error(`Entry not found: ${entry}`);
const pkg = JSON.parse(fs.readFileSync(path.join(packageDir, "package.json"), "utf8"));
const mod = await import(new URL(`file:///${entry.replaceAll("\\", "/")}`).href);
const OcctKernel = mod.OcctKernel;
if (!OcctKernel) throw new Error("OcctKernel export not found");

const stepText = fs.readFileSync(stepPath, "utf8");
const timings = {};
const mark = async (name, fn) => {
  const t0 = performance.now();
  const result = await fn();
  const dt = performance.now() - t0;
  timings[name] = Math.round(dt * 100) / 100;
  console.log(`${name}: ${timings[name]} ms`);
  return result;
};

console.log(`Package: ${pkg.name}@${pkg.version}`);
const kernel = await mark("init", () => OcctKernel.init());

const doc = await mark("importXCAFFromSTEP", () => kernel.importXCAFFromSTEP(stepText));
const roots = doc.getRoots();
const shapes = roots.map((r) => doc.getLabelInfo(r).shapeHandle).filter(Boolean);
const shape = shapes.length === 1 ? shapes[0] : kernel.makeCompound(shapes);
const faces = await mark("getSubShapes(face)", () => kernel.getSubShapes(shape, "face"));
console.log(`roots=${roots.length} faces=${faces.length}`);

const mesh = await mark("meshBatch", () =>
  kernel.meshBatch(faces, { linearDeflection: 0.05, angularDeflection: (5 * Math.PI) / 180 }),
);
console.log(`vertices=${mesh.vertexCount} triangles=${mesh.triangleCount}`);

const bbox = await mark("getBoundingBox", () => kernel.getBoundingBox(shape));
console.log("bbox", JSON.stringify(bbox));

const wire = await mark("wireframe", () =>
  kernel.wireframe(shape, { deflection: 0.05, source: "curve" }),
);
console.log(`wire edges=${wire.edgeCount} groups=${wire.edgeGroups.length} points=${wire.points.length}`);

const solids = await mark("getSubShapes(solid)", () => kernel.getSubShapes(shape, "solid"));
console.log(`solids=${solids.length}`);

const facesForMeasure = faces.slice(0, Math.min(8, faces.length));
const area = await mark("getSurfaceArea(sample faces)", () =>
  facesForMeasure.reduce((sum, f) => sum + kernel.getSurfaceArea(f), 0),
);
console.log(`sampleArea=${area}`);

doc.close();
kernel[Symbol.dispose]?.();
console.log("TIMINGS " + JSON.stringify({ package: packageName, version: pkg.version, ...timings, bbox, roots: roots.length, faces: faces.length, solids: solids.length, triangles: mesh.triangleCount, wireEdges: wire.edgeCount, wirePoints: wire.points.length, sampleArea: area }, null, 2));
