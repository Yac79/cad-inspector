#!/usr/bin/env node
/**
 * Generate the inline Licenses panel fragment from src/licenses/*.txt.
 * The output is HTML-escaped and contains no external resources.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const licenseDir = path.join(root, "src", "licenses");
const outPath = path.join(root, "src", "licenses.html");

const entries = [
  ["CAD Inspector Community License 1.0", "CAD_INSPECTOR_LICENSE.txt"],
  ["OpenCASCADE Technology 8.0.2 — LGPL-2.1", "OCCT_LGPL_21.txt"],
  ["OpenCASCADE Technology — OCCT Exception", "OCCT_LGPL_EXCEPTION.txt"],
  ["OpenCASCADE Technology — Source Information", "OCCT_SOURCE.txt"],
  ["occt-wasm 5.24.1 — MIT", "OCCT_WASM_MIT.txt"],
  ["occt-wasm 5.24.1 — Apache-2.0", "OCCT_WASM_APACHE.txt"],
  ["RapidJSON — MIT", "RAPIDJSON_MIT.txt"],
];

const escapeHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const parts = [];
for (const [title, file] of entries) {
  const fullPath = path.join(licenseDir, file);
  if (!fs.existsSync(fullPath)) throw new Error(`Missing license file: ${fullPath}`);
  const text = fs.readFileSync(fullPath, "utf8").replace(/\r\n/g, "\n");
  parts.push(
    `<details><summary>${escapeHtml(title)}</summary><pre>${escapeHtml(text)}</pre></details>`,
  );
}

fs.writeFileSync(outPath, parts.join("\n"), "utf8");
console.log(`Wrote ${path.relative(root, outPath)} (${fs.statSync(outPath).size} bytes, ${entries.length} sections)`);
