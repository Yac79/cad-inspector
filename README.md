# CAD Inspector

**CAD Inspector V0.9.2** — portable, offline STEP/STL inspection and
measurement in a single HTML file.

![CAD Inspector V0.9.2 with compact icon toolbar, dynamic sections, right-sidebar panels and Display/Orbit point controls](docs/cad-inspector-v0.9.2.png)

CAD Inspector is a local-first engineering viewer for STEP B-Rep models and STL
meshes. It runs entirely in a WebGL2-capable browser and does not require an
account, an installer, a server, or an external CAD processing service.

## Download

The latest release is available from the GitHub Releases page:

**https://github.com/Yac79/cad-inspector/releases/latest**

Download `CAD_Inspector_V0.9.2.html` and open it directly in Chrome, Edge,
Brave, or Firefox. The HTML is self-contained and offline.

## Features

- STEP/B-Rep import with OpenCascade 8.0.2 via `occt-wasm`, plus STL import.
- Inspect Body, Face, Edge, Vertex, geometry axes, circle centers and points.
- Measure distance, angle, local radius and surface normals.
- Dynamic **Sections** on X/Y/Z with sliders, numeric input, step buttons and
  side flipping.
- **Cap cut** for filled section faces, with a global on/off flag.
- **Body translucency** with a global opacity slider and session-only per-body
  overrides.
- Dark or **white viewport background**; wireframe edges switch to black on
  white.
- **Export the current view as PNG**, including measurements and annotations.
- **Orbit point**: choose a notable point (vertex, circle center, midpoint or
  point on geometry) as the temporary center of view rotation. The picker
  works from Inspect, Measure Distance, Measure Angle and Local Radius and
  shows a highlighted preview of the candidate point; Reset returns to the
  default orbit center.
- Circle centers of B-Rep edges are selectable in **Measure Distance**.
- Session-only World Coordinate System (WCS) with depth-tested and always-on-top
  modes.
- Part Navigator, independent STEP curves, Fit, pan, rotate and zoom.
- Compact icon toolbar with hover tooltips, native dropdowns for measurement
  mode, colors and display mode, a cube-icon Views menu with a trigger synced
  to the active view, and the filename beside Open File.
- Display, Orbit point, Sections and Lighting panels open in the right sidebar
  above Geometry Inspector, without covering the canvas.
- Clip-aware picking: geometry removed by a section cannot be selected by
  clicking the viewport.
- Single-file offline distribution; no external runtime dependencies.

## Browser support

Verified locally:

- Chrome 159.0.8154.108 (Windows, automated headed/headless matrix, V0.9.2)
- Edge 159.0.4402.72 (Windows, automated headed/headless matrix, V0.9.2)
- Brave 159.1.101.67 / Chromium 159.0.8154.113 (Windows, automated
  headed/headless matrix, V0.9.2)
- Brave 1.100.62 / Chromium 158.0.8127.108 (Linux Mint, manual check, V0.9.1)
- Brave Origin 1.100.62 / Chromium 158.0.8127.108 (Linux Mint, manual check,
  V0.9.1)
- Firefox 161.0.1 (Linux Mint, manual check, V0.9.1; no console errors)

V0.9.2 was validated by the automated Windows matrix and the local test suite;
the manual Linux Mint checks above were performed on V0.9.1 and were not
repeated for V0.9.2. Safari was not tested; no macOS compatibility claim is
made.

## Build

Requirements: Node.js 22+ and npm.

```powershell
npm ci
npm run build:final
```

The final artifact is written to:

```text
dist/CAD_Inspector_V0.9.2.html
```

To build the test-hooks variant:

```powershell
npm run build:test
```

## Tests

The project includes production UI and rendering tests for the compact icon
toolbar (layout, tooltips, native select overlays, keyboard focus, dynamic
icons, Views cube menu with cyan faces, badges and STL mode), the docked
Lighting panel (sidebar layout, mutual exclusion, focus and lighting controls),
UI icon/button geometry (symmetric gear, centered close buttons and panel
controls), WCS, sections, cap cut, Inspect, radius, angles, edges, STL, zoom,
import quality and licenses, plus a Chrome/Edge/Brave browser matrix and a
manual Firefox check.

Standard sample/STL validation:

```powershell
npm run test:ui:final
npm run test:cap:final
npm run test:distance:center
npm run test:display
npm run test:orbit:pivot
npm run test:toolbar
npm run test:lighting
npm run test:polish
npm run test:sections:final
npm run test:sections:hooks
npm run test:wcs:final
npm run test:inspect:final
npm run test:angle:final
npm run test:edge:final
npm run test:quality:final
npm run test:licenses
npm run test:zoom
npm run test:browser:matrix
```

Optional large-model tests require a local, non-distributed STEP file. Place it
at `test-data/large-test-model.stp` for the npm scripts below; see `BUILD.md`.
The tool scripts also accept `CAD_TEST_MODEL` when invoked directly. Then run:

```powershell
npm run test:browser:matrix:step
npm run smoke:final
npm run bench:interaction
```

The browser matrix expects locally installed Chrome, Edge and Brave; see
`BUILD.md` for environment details.

## Limitations

- The section cap uses stencil parity and assumes closed, consistently wound
  surfaces. Open or non-manifold STL meshes can produce incomplete caps; the UI
  warns that the feature works best on closed solids.
- Independent STEP curves and measurement overlays are not clipped by sections.
- `Cap cut` is display-only: caps are not selectable or measurable.
- Body translucency is an inspection aid, not physically sorted transparency;
  overlapping translucent faces can show order-dependent artifacts.
- The PNG export contains the 3D viewport and its annotations, not the
  surrounding UI panels.
- On a white background, independent STEP curves keep their CAD colors; some
  light colors may have low contrast.
- Orbit point changes only the center of view rotation; geometry and WCS do not
  move. It is temporary and is cleared by Fit or by importing a new model.
- Safari was not tested; no macOS compatibility claim is made.
- CAD Inspector is an inspection viewer, not a replacement for a complete CAD
  authoring system. Verify safety-critical or tolerance-sensitive dimensions in
  the original CAD system.

## License

CAD Inspector is **source-available**, not OSI-approved open source. The
application code is distributed under the **CAD Inspector Community License 1.0
(No-Sale + Fork Attribution + Branding)**. See [LICENSE](LICENSE) and
[NOTICE](NOTICE).

Forks must use a different name and logo and must include the required
attribution notice. Forks may accept voluntary donations but may not be sold,
resold, hosted as a paid service, bundled with hardware for consideration, or
monetized through paid support or consulting.

Third-party components retain their own licenses; see `licenses/` and the
Licenses section inside the application.

## Support

Optional BTC support:

```text
bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk
```

⚡ Optional Lightning support (Lightning address):

```text
albatross@cake.cash
```

Voluntary donations only. Donations do not purchase goods, services, support,
or a license. In the application, About → Credits includes copy buttons for
both addresses.

## Repository

Source code and release notes:
**https://github.com/Yac79/cad-inspector**
