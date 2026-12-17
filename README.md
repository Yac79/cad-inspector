# CAD Inspector

**CAD Inspector V0.9.1** — portable, offline STEP/STL inspection and
measurement in a single HTML file.

![CAD Inspector V0.9.1 with dynamic sections, cap cut and Display/Pivot controls](docs/cad-inspector-v0.9.1.png)

CAD Inspector is a local-first engineering viewer for STEP B-Rep models and STL
meshes. It runs entirely in a WebGL2-capable browser and does not require an
account, an installer, a server, or an external CAD processing service.

## Download

The latest release is available from the GitHub Releases page:

**https://github.com/Yac79/cad-inspector/releases/latest**

Download `CAD_Inspector_V0.9.1.html` and open it directly in Chrome, Edge,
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
- **Orbit pivot**: choose a notable point (vertex, circle center, midpoint or
  point on geometry) as the temporary center of view rotation. The picker
  works from Inspect, Measure Distance, Measure Angle and Local Radius and
  shows a highlighted preview of the candidate point; Reset returns to the
  default orbit center.
- Circle centers of B-Rep edges are selectable in **Measure Distance**.
- Session-only World Coordinate System (WCS) with depth-tested and always-on-top
  modes.
- Part Navigator, independent STEP curves, Fit, pan, rotate and zoom.
- Clip-aware picking: geometry removed by a section cannot be selected by
  clicking the viewport.
- Single-file offline distribution; no external runtime dependencies.

## Browser support

Verified on V0.9.1:

- Chrome 158 (Windows, automated matrix)
- Edge 158 (Windows, automated matrix)
- Brave 1.100.62 / Chromium 158.0.8127.108 (Windows automated matrix;
  Linux Mint manual check)
- Brave Origin 1.100.62 / Chromium 158.0.8127.108 (Linux Mint, manual check)
- Firefox 161.0.1 (Linux Mint, manual check; no console errors)

Safari was not tested; no macOS compatibility claim is made.

## Build

Requirements: Node.js 22+ and npm.

```powershell
npm ci
npm run build:final
```

The final artifact is written to:

```text
dist/CAD_Inspector_V0.9.1.html
```

To build the test-hooks variant:

```powershell
npm run build:test
```

## Tests

The project includes production UI and rendering tests for WCS, sections, cap
cut, Inspect, radius, angles, edges, STL, zoom, import quality and licenses,
plus a Chrome/Edge/Brave browser matrix and a manual Firefox check.

Standard sample/STL validation:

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
- Orbit pivot changes only the center of view rotation; geometry and WCS do not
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

Voluntary donations only. Donations do not purchase goods, services, support,
or a license. In the application, About → Credits includes a copy button for
the address.

## Repository

Source code and release notes:
**https://github.com/Yac79/cad-inspector**
