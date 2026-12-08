# CAD Inspector V0.8.1

## Platform

- OCCT: **8.0.2**
- `occt-wasm`: **5.24.1**
- Renderer: **WebGL2**
- Distribution: one self-contained offline HTML
- Source repository: https://github.com/Yac79/cad-inspector
- Status: **Stable**

The public artifact name from this version onward is
`CAD_Inspector_V0.8.1.html` (the historical `BRep` prefix is no longer used).

## Cap cut

New global `Cap cut` checkbox in the `Sections` popover:

- default **ON**;
- applies to all active X/Y/Z section planes;
- session-only, not written to storage;
- kept when loading another model in the same session;
- disabled with an explanatory hint if WebGL2 stencil is unavailable.

When ON, each active section shows a filled neutral-gray cut face. When OFF,
the rendering is identical to V0.8.0 clipping.

### Rendering

- WebGL2 context now requests `stencil: true`; `STENCIL_BITS` is validated.
- For each active plane:
  1. clear stencil;
  2. draw the kept solid, clipped by all active planes, with front
     `INCR_WRAP` / back `DECR_WRAP`, color and depth writes disabled;
  3. draw a quad at the section plane with stencil `NOTEQUAL 0`, depth test
     enabled, clipping by the other active planes.
- The stencil parity method handles non-convex cross-sections and multiple
  bodies better than a simple silhouette fill.
- Order: solid → caps → CAD edges → WCS.
- Caps are display-only: not selectable, not measurable, and excluded from
  Fit.
- Independent STEP curves and measurement overlays remain visible.
- Cap color is flat neutral gray, without hatching.

### Limitations

- Stencil capping assumes closed, consistently wound surfaces.
- Open or non-manifold STL meshes can produce incomplete caps; the UI says
  “works best on closed solids”.
- Caps are intended for the normal closed-solid workflow; `Cap cut` OFF
  remains the safe fallback.

## Validation

- `test-cap-final.mjs`:
  - `STENCIL_BITS > 0`;
  - default ON, ON/OFF screenshots differ (`6.7%` changed pixels on sample);
  - toggling back ON is pixel-identical;
  - slider and flip update the cap;
  - three-plane combination;
  - section OFF restores the exact baseline;
  - rotation with cap active and cleanup;
  - closed STL cube cap;
  - `gl.getError() == 0`.
- `test-sections-final.mjs`, `test-sections-hooks.mjs`, `test-ui-final.mjs`:
  pass with the cap UI and stencil context.
- Headed Chrome/Edge/Brave matrix:
  - cap ON/OFF on the built-in sample passes;
  - all clipping, WCS, picking and existing checks pass;
  - no page or console errors.
- Optional large external STEP model: the section/cap workflow was exercised
  locally on a non-distributed model. No model-specific geometry, counts,
  screenshots or timings are published.
- Reproducible build verified with
  `SOURCE_DATE_EPOCH=2026-12-07T00:00:00Z`.
- Manual validation on Linux Mint with the Release artifact: Brave 1.100.62
  (Chromium 158.0.8127.108), Brave Origin 1.100.62 and Firefox 161.0.1;
  the main workflows were exercised successfully.
- Safari was not tested; no macOS compatibility claim is made.

## Artifact

| File | Bytes | SHA256 |
|---|---:|---|
| `dist/CAD_Inspector_V0.8.1.html` | 29,212,098 | `faeb01d2720cdba3f88ba934accf5e7e7bd5fc8ec625698d886a13cbe0fe8339` |

Only V0.8.1 is published on GitHub. Earlier local build artifacts are
kept in a private archive.

## Support

Optional BTC support:
`bc1qpzcl5hgvzmetvhm63ztmdhrc2z840qcwj08q5p`

Voluntary donations only. Donations do not purchase goods, services, support,
or a license.

## Known open points

- Safari was not tested; no macOS compatibility claim is made.
- Source code: https://github.com/Yac79/cad-inspector
- Open/non-manifold meshes may need a future cap fallback or automatic
  detection.

## Rebuild

See `BUILD.md`.

```powershell
cd C:\path\to\cad-inspector
npm ci
npm run build:final
npm run build:test
npm run test:ui:final
npm run test:angle:final
npm run test:edge:final
npm run test:inspect:final
npm run test:wcs:final
npm run test:sections:final
npm run test:sections:hooks
npm run test:cap:final
npm run test:browser:matrix
npm run test:browser:matrix:step
npm run test:quality:final
npm run test:licenses
npm run smoke:final
```
