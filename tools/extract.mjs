#!/usr/bin/env node
/**
 * One-time extraction of the CAD Inspector V0.3.8 monolithic HTML.
 *
 * The distributed file contains:
 *   - the application HTML/CSS/main script
 *   - a worker script containing the bundled occt-wasm library + app worker code
 *   - the OCCT WebAssembly binary as base64
 *
 * We keep:
 *   - src/template.html: application markup + main script, with tokens for
 *     the worker and the WASM base64
 *   - src/app/worker.js: only the CAD Inspector worker code, with an ESM
 *     import of OcctKernel from the npm package
 *
 * The old occt-wasm library bundle is deliberately discarded: future builds
 * receive it from node_modules via esbuild.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const inputPath = path.join(root, "CAD_Inspector_BRep_V0.3.8.html");
const templatePath = path.join(root, "src", "template.html");
const workerPath = path.join(root, "src", "app", "worker.js");
const metaPath = path.join(root, "src", "meta.json");

const html = fs.readFileSync(inputPath, "utf8");

function extractScriptContent(source, marker, label) {
  const open = source.indexOf(marker);
  if (open < 0) throw new Error(`${label}: opening marker not found`);
  const contentStart = source.indexOf(">", open) + 1;
  if (contentStart <= 0) throw new Error(`${label}: malformed opening tag`);
  const close = source.indexOf("</script>", contentStart);
  if (close < 0) throw new Error(`${label}: closing tag not found`);
  return {
    content: source.slice(contentStart, close),
    contentStart,
    contentEnd: close,
  };
}

const wasm = extractScriptContent(html, '<script id="wasm-data"', "wasm-data");
const worker = extractScriptContent(html, '<script id="cad-worker6"', "cad-worker6");

const libraryMarker = "// package/dist/occt-wasm.js";
const appMarker = "// CAD Inspector FIX6 - geometry worker.";
const libraryIndex = worker.content.indexOf(libraryMarker);
const appIndex = worker.content.indexOf(appMarker);

if (libraryIndex < 0) throw new Error("occt-wasm library marker not found in worker");
if (appIndex < 0) throw new Error("CAD Inspector worker marker not found in worker");
if (appIndex <= libraryIndex) throw new Error("Unexpected worker marker order");

const workerPrefix = worker.content.slice(0, libraryIndex);
const workerApp = worker.content.slice(appIndex);
const oldLibrary = worker.content.slice(libraryIndex, appIndex);

if (workerApp.includes("</script")) {
  throw new Error("App worker code contains a literal </script; needs escaping before inlining");
}

const workerSource = [
  "import { OcctKernel } from \"occt-wasm\";",
  "",
  workerPrefix.trimEnd(),
  "",
  workerApp,
  "",
].join("\n");

let template = html;
template = template.replace(wasm.content, () => "__WASM_BASE64__");
template = template.replace(worker.content, () => "__WORKER_JS__");

if (template === html) throw new Error("Template replacement failed");
if (!template.includes("__WASM_BASE64__")) throw new Error("WASM token missing");
if (!template.includes("__WORKER_JS__")) throw new Error("Worker token missing");

fs.writeFileSync(templatePath, template, "utf8");
fs.writeFileSync(workerPath, workerSource, "utf8");

const meta = {
  extractedAt: new Date().toISOString(),
  sourceFile: path.basename(inputPath),
  sourceBytes: Buffer.byteLength(html, "utf8"),
  sourceSha256: crypto.createHash("sha256").update(html, "utf8").digest("hex"),
  wasmBase64Chars: wasm.content.length,
  workerChars: worker.content.length,
  discardedLibraryChars: oldLibrary.length,
  workerAppChars: workerApp.length,
  workerSourceChars: workerSource.length,
  markers: { libraryMarker, appMarker },
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");

console.log(JSON.stringify(meta, null, 2));
console.log(`template: ${path.relative(root, templatePath)} (${fs.statSync(templatePath).size} bytes)`);
console.log(`worker:   ${path.relative(root, workerPath)} (${fs.statSync(workerPath).size} bytes)`);
