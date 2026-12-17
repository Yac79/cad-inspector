# CAD Inspector V0.9.1

## Platform

- OCCT: **8.0.2**
- `occt-wasm`: **5.24.1**
- Renderer: **WebGL2**
- Distribution: one self-contained offline HTML
- Source repository: https://github.com/Yac79/cad-inspector
- Status: **Stable**

The public artifact name is `CAD_Inspector_V0.9.1.html`.

## Orbit pivot

New temporary **Orbit pivot** for view rotation:

- left-drag rotation of the view can be centred on a chosen notable point;
- geometry and WCS do not move; only the center of view rotation changes;
- **Pivot** control in the viewport, below ISO and Display;
- dedicated pick mode for vertices/endpoints, circle centers (including
  B-Rep circular edges), midpoints, points on edges/faces and independent STEP
  points;
- **Pick point in view** works from Inspect, Measure Distance, Measure Angle
  and Local Radius without changing the active mode;
- a cyan preview marker highlights the candidate pivot point before
  confirmation; the confirmed pivot uses an amber marker;
- **Reset pivot** restores the default orbit center without changing view
  orientation, zoom or position;
- Fit and new model imports clear the pivot;
- temporary state only: no persistence;
- STL: pick a mesh vertex of the hit triangle or a point on the mesh.

## Support address

The optional BTC support address has been updated. The previous address must
not be used.

New address:

```text
bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk
```

The About → Credits panel includes a copy button for the address.

Voluntary donations only. Donations do not purchase goods, services, support,
or a license.

## Validation

Automated production tests:

- `test-licenses.mjs`
- `test-cap-final.mjs`
- `test-distance-center.mjs`
- `test-display090.mjs`
- `test-orbit-pivot.mjs` (new)
- `test-sections-final.mjs`
- `test-wcs-final.mjs`
- `test-ui-final.mjs`
- `test-angle-final.mjs`
- `test-edge-final.mjs`
- `test-inspect-radius-final.mjs`
- `test-import-quality.mjs`
- `test-zoom-final.mjs`
- Chrome/Edge/Brave headed matrix passed with no page or console errors;
- reproducible build verified with
  `SOURCE_DATE_EPOCH=2026-12-17T00:00:00Z`.

Manual validation on Linux Mint with the V0.9.1 artifact: Brave 1.100.62,
Brave Origin 1.100.62 and Firefox 161.0.1; Orbit pivot pick/preview/reset,
Display, PNG export, sections and the BTC copy button passed with no console
errors.

Safari was not tested; no macOS compatibility claim is made.

## Artifact

| File | Bytes | SHA256 |
|---|---:|---|
| `dist/CAD_Inspector_V0.9.1.html` | 29,244,403 | `f35e9da1762b7b385407285f449cbb7dd6753725242e2b6d4f3916aafc198427` |

V0.9.0 remains available as the previous release.

## Rebuild

See `BUILD.md`.

```powershell
cd C:\path\to\cad-inspector
npm ci
npm run build:final
npm run build:test
npm run test:ui:final
npm run test:cap:final
npm run test:distance:center
npm run test:display
npm run test:orbit:pivot
npm run test:sections:final
npm run test:sections:hooks
npm run test:wcs:final
npm run test:angle:final
npm run test:edge:final
npm run test:inspect:final
npm run test:quality:final
npm run test:licenses
npm run test:zoom
npm run test:browser:matrix
```
