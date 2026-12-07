#!/usr/bin/env node
/**
 * Build a single-file CAD Inspector HTML.
 *
 * Inputs:
 *   src/template.html          application markup + main script with tokens
 *   src/app/worker.js          application worker code (imports occt-wasm)
 *   node_modules/<package>/    occt-wasm package selected by --package
 *
 * Output:
 *   a single HTML with CSS/markup, main script, worker bundle and WASM base64.
 *
 * Usage:
 *   node tools/build.mjs --package occt-wasm --out dist/CAD_Inspector...html \
 *     --version 0.8.1 --build BUILD1 --stage FINAL --occt 8.0.2 --pkg-version 5.24.1
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";
import esbuild from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const { values } = parseArgs({
  options: {
    package: { type: "string", default: "occt-wasm" },
    out: { type: "string", default: "dist/CAD_Inspector_V0.8.1.html" },
    version: { type: "string", default: "0.8.1" },
    build: { type: "string", default: "BUILD1" },
    stage: { type: "string", default: "FINAL" },
    occt: { type: "string", default: "8.0.2" },
    "pkg-version": { type: "string", default: "" },
    "skip-minify": { type: "boolean", default: false },
    "test-hooks": { type: "boolean", default: false },
  },
});

const packageName = values.package;
const packageDir = path.join(root, "node_modules", packageName);
if (!fs.existsSync(packageDir)) {
  throw new Error(`Package directory not found: ${packageDir}`);
}
const packageJson = JSON.parse(fs.readFileSync(path.join(packageDir, "package.json"), "utf8"));
const pkgVersion = values["pkg-version"] || packageJson.version;
const wasmPath = path.join(packageDir, "dist", "occt-wasm.wasm");
if (!fs.existsSync(wasmPath)) throw new Error(`WASM not found: ${wasmPath}`);

const templatePath = path.join(root, "src", "template.html");
const workerPath = path.join(root, "src", "app", "worker.js");
const licensesPath = path.join(root, "src", "licenses.html");
const testHooksPath = path.join(root, "src", "app", "test-hooks.js");
const template = fs.readFileSync(templatePath, "utf8");
const sourceWorker = fs.readFileSync(workerPath, "utf8");

if (!template.includes("__WORKER_JS__")) throw new Error("Template is missing __WORKER_JS__");
if (!template.includes("__WASM_BASE64__")) throw new Error("Template is missing __WASM_BASE64__");
if (!template.includes("__LICENSES_HTML__")) throw new Error("Template is missing __LICENSES_HTML__");
if (!template.includes("/*__TEST_HOOKS__*/")) throw new Error("Template is missing test hooks token");
if (!fs.existsSync(licensesPath)) throw new Error("Run tools/generate-licenses.mjs first");

console.log(`Building with ${packageJson.name}@${pkgVersion} (OCCT ${values.occt})`);
console.log(`Worker source: ${path.relative(root, workerPath)}`);
console.log(`WASM: ${path.relative(root, wasmPath)} (${fs.statSync(wasmPath).size} bytes)`);

const buildResult = await esbuild.build({
  entryPoints: [workerPath],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: !values["skip-minify"],
  legalComments: "none",
  plugins: [
    {
      name: "resolve-occt-wasm-package",
      setup(build) {
        build.onResolve({ filter: /^occt-wasm$/ }, () => ({
          path: path.join(packageDir, "dist", "index.js"),
        }));
      },
    },
  ],
  define: {
    "process.env.NODE_ENV": '"production"',
    // The worker is a blob: URL, which is not a valid base for `new URL()`.
    // The app supplies the WASM bytes explicitly, so this URL is never fetched.
    "import.meta.url": '"https://cad-inspector.invalid/occt-wasm.js"',
  },
  external: [
    "node:module",
    "node:fs",
    "node:path",
    "node:url",
    "node:crypto",
  ],
  logLevel: "info",
});

const workerJsRaw = buildResult.outputFiles[0].text;
if (!workerJsRaw || workerJsRaw.length < 1000) {
  throw new Error("Worker bundle is unexpectedly small");
}
// A classic <script type="text/plain"> element cannot contain a literal closing tag.
const workerJs = workerJsRaw.replace(/<\/script/gi, "<\\/script");
if (workerJs.length !== workerJsRaw.length) {
  console.warn("Escaped a literal </script in the worker bundle");
}

const wasmBase64 = fs.readFileSync(wasmPath).toString("base64");

const licensesHtml = fs.readFileSync(licensesPath, "utf8");
const testHooks = values["test-hooks"] ? fs.readFileSync(testHooksPath, "utf8") : "";

let html = template;
html = html.replace("__WORKER_JS__", () => workerJs);
html = html.replace("__WASM_BASE64__", () => wasmBase64);
html = html.replace("__LICENSES_HTML__", () => licensesHtml);
html = html.replace("/*__TEST_HOOKS__*/", () => testHooks);

if (
  html.includes("__WORKER_JS__") ||
  html.includes("__WASM_BASE64__") ||
  html.includes("__LICENSES_HTML__") ||
  html.includes("/*__TEST_HOOKS__*/")
) {
  throw new Error("Unreplaced build token remains");
}

const version = values.version;
const build = values.build;
const stage = values.stage;
// SOURCE_DATE_EPOCH makes the output reproducible; otherwise stamp build time.
const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH;
const buildDate =
  sourceDateEpoch && /^\d+$/.test(sourceDateEpoch)
    ? new Date(Number(sourceDateEpoch) * 1000).toISOString()
    : new Date().toISOString();
const buildLabel = `${version} ${build} ${stage}`;
const metaContent = [
  `CAD Inspector ${buildLabel}`,
  `OCCT ${values.occt}`,
  `occt-wasm ${pkgVersion}`,
  `built ${buildDate}`,
].join("; ");

// Keep the user-visible version in sync for the new baseline.
if (version !== "0.3.8") {
  const replacements = [
    [
      "<title>CAD Inspector B-Rep 0.3.8 BUILD1 RC1</title>",
      `<title>CAD Inspector B-Rep ${buildLabel}</title>`,
    ],
    ["<small>B-Rep 0.3.8</small>", `<small>B-Rep ${version}</small>`],
    [
      '<h2 id="about030Title">CAD Inspector <span style="color:#72d9ff">0.3.8</span></h2>',
      `<h2 id="about030Title">CAD Inspector <span style="color:#72d9ff">${version}</span></h2>`,
    ],
    ["<h3>CAD Inspector 0.3.8</h3>", `<h3>CAD Inspector ${version}</h3>`],
    [
      "CAD Inspector · B-Rep 0.3.8 · Local-first engineering inspection",
      `CAD Inspector · B-Rep ${version} · Local-first engineering inspection`,
    ],
  ];
  for (const [from, to] of replacements) {
    if (!html.includes(from)) {
      console.warn(`Version replacement target not found: ${from.slice(0, 80)}`);
    }
    html = html.replace(from, to);
  }
}

// Add machine-readable build metadata.
if (!html.includes('name="cad-inspector-build"')) {
  const meta = `  <meta name="cad-inspector-build" content="${metaContent.replaceAll('"', "&quot;")}">\n`;
  const headEnd = html.indexOf("</head>");
  if (headEnd >= 0) html = html.slice(0, headEnd) + meta + html.slice(headEnd);
}

// Add the kernel versions in the About credits.
if (!html.includes("occt-wasm</strong>")) {
  const marker = "<h4>Geometry Processing</h4>";
  if (html.includes(marker)) {
    const kernelLine =
      `${marker}<p><strong>Kernel:</strong> OpenCASCADE Technology ${values.occt}; ` +
      `occt-wasm ${pkgVersion}.</p>`;
    html = html.replace(marker, kernelLine);
  }
}

// Basic single-file/offline guard: no external stylesheet or script dependency.
if (/<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["']https?:/i.test(html)) {
  throw new Error("External script/stylesheet dependency detected");
}

const outPath = path.resolve(root, values.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, "utf8");

const bytes = fs.statSync(outPath).size;
const sha256 = crypto.createHash("sha256").update(fs.readFileSync(outPath)).digest("hex");
const shaPath = `${outPath}.sha256`;
fs.writeFileSync(shaPath, `${sha256}  ${path.basename(outPath)}\n`, "utf8");

const report = {
  out: path.relative(root, outPath),
  bytes,
  sha256,
  sha256File: path.relative(root, shaPath),
  appVersion: version,
  build,
  stage,
  occt: values.occt,
  occtWasm: pkgVersion,
  package: packageJson.name,
  workerBytes: Buffer.byteLength(workerJs, "utf8"),
  wasmBytes: fs.statSync(wasmPath).size,
  wasmBase64Chars: wasmBase64.length,
  testHooks: !!values["test-hooks"],
  builtAt: buildDate,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(root, "build", "last-build.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
