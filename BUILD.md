# CAD Inspector - Build V0.9.1

Single-file, offline HTML build of CAD Inspector, with the OCCT kernel supplied
by `occt-wasm`.

Repository: **https://github.com/Yac79/cad-inspector**

Starting with V0.8.1 the public artifact name is
`CAD_Inspector_V0.8.1.html`; historical `CAD_Inspector_BRep_*` names are not
used for the current release.

## Target

- App version: `0.9.1 BUILD1 FINAL`
- Kernel: OCCT `8.0.2`
- Wrapper: `occt-wasm` `5.24.1`
- Renderer: WebGL2
- Output: one self-contained offline HTML, no external runtime dependencies
- License: CAD Inspector Community License 1.0
  (No-Sale + Fork Attribution + Branding)

## Layout

```text
src/
  template.html        application markup + main script with tokens
  app/worker.js        CAD Inspector worker code (imports occt-wasm)
  app/test-hooks.js    TEST-build-only hooks
  licenses/            full license texts embedded in the build
tools/                 build, test, benchmark and license scripts
docs/                  README screenshot
test-data/             optional local large-model fixtures (models ignored)
dist/                  generated final HTML + SHA256 (not committed)
build/                 generated test builds and reports (not committed)
LICENSE                CAD Inspector Community License 1.0
NOTICE                 attribution and third-party summary
README.md              project overview, download, build, support
BUILD.md               this document
CHANGELOG.md           feature history
RELEASE_NOTES_V0.9.1.md
```

Generated artifacts, dependencies and local model fixtures are intentionally
excluded from the repository via `.gitignore`.

## Prerequisites

- Node.js 22+
- npm
- For the local browser matrix: Chrome, Edge and Brave installed
- For the manual browser check: Firefox (tested with 161.0.1)
- For optional large-model tests: a local STEP model, not distributed

## Build

```powershell
npm ci
npm run build:final
```

Output:

```text
dist/CAD_Inspector_V0.9.1.html
```

The test-hooks build is produced with:

```powershell
npm run build:test
```

Output:

```text
build/archive/CAD_Inspector_V0.9.1_BUILD1_TEST.html
```

Each generated HTML has a `.sha256` sidecar. Use a fixed build timestamp for
reproducibility:

```powershell
$env:SOURCE_DATE_EPOCH = [DateTimeOffset]::Parse('2026-12-17T00:00:00Z').ToUnixTimeSeconds().ToString()
npm run build:final
```

Two builds with the same `SOURCE_DATE_EPOCH` are byte-identical.

## Tests

```powershell
npm run test:ui:final
npm run test:cap:final
npm run test:distance:center
npm run test:display
npm run test:orbit:pivot
npm run test:sections:final
npm run test:sections:hooks
npm run test:wcs:final
npm run test:inspect:final
npm run test:angle:final
npm run test:edge:final
npm run test:quality:final
npm run test:licenses
npm run test:zoom
npm run test:zoom:hooks
```

Extended browser-matrix and smoke tests can use a large external STEP model.
The model is not distributed. Put it in `test-data/large-test-model.stp` for
the npm scripts below. The tool scripts also accept `CAD_TEST_MODEL` when
invoked directly.

```powershell
npm run test:browser:matrix
npm run test:browser:matrix:step
npm run smoke:final
npm run bench:interaction
```

Without a local model, use the sample/STL-based tests and the headed/headless
browser matrix without the optional STEP pass.

## Browser matrix

`tools/test-browser-matrix.mjs` runs the production HTML on the locally
installed Chromium-based browsers. Default is headed with hardware rendering;
`HEADLESS=1` switches to headless.

Verified locally:

- automated headed/headless matrix on Windows with Chrome 158, Edge 158 and
  Brave 1.100.62 (Chromium 158.0.8127.108);
- manual check on Linux Mint with the V0.9.1 artifact using Brave 1.100.62,
  Brave Origin 1.100.62 and Firefox 161.0.1; Orbit pivot pick/preview/reset,
  Display, PNG export, sections and the BTC copy button passed with no console
  errors.

Safari was not tested; no macOS compatibility claim is made.

## Artifact

| File | Bytes | SHA256 |
|---|---:|---|
| `dist/CAD_Inspector_V0.9.1.html` | 29,244,403 | `f35e9da1762b7b385407285f449cbb7dd6753725242e2b6d4f3916aafc198427` |

The final artifact is distributed as a GitHub Release asset, not committed to
the repository.

## License and notices

- Application: CAD Inspector Community License 1.0
  (No-Sale + Fork Attribution + Branding). See `LICENSE`.
- Third-party components and source information: see `NOTICE`, `licenses/` and
  the in-application Licenses panel.

Forks must use a different name and logo and include the required attribution.
The license is source-available, not OSI-approved open source.

## Known limitations

- Safari was not tested; no macOS compatibility claim is made.
- Body translucency is not physically sorted; overlapping translucent faces can
  show order-dependent artifacts.
- The PNG export contains the 3D viewport and its annotations, not the UI
  panels.
- Orbit pivot changes only the center of view rotation; geometry and WCS do not
  move. It is temporary and is cleared by Fit or by importing a new model.
- The section cap assumes closed, consistently wound surfaces; open or
  non-manifold STL meshes can produce incomplete caps.
- Independent STEP curves and measurement overlays are not clipped by section
  planes.
- CAD Inspector is an inspection viewer, not a CAD authoring system. Verify
  safety-critical or tolerance-sensitive dimensions in the original CAD system.

## Repository privacy

Do not commit local STEP/STL fixtures, screenshots or test reports derived from
private models. `test-data/`, `build/` and `dist/` are excluded from Git.
