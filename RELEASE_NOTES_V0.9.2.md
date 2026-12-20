# CAD Inspector V0.9.2

## Platform

- OCCT: **8.0.2**
- `occt-wasm`: **5.24.1**
- Renderer: **WebGL2**
- Distribution: one self-contained offline HTML
- Source repository: https://github.com/Yac79/cad-inspector
- Status: **Stable**

The public artifact name is `CAD_Inspector_V0.9.2.html`.

## Support: BTC and Lightning

The About → Credits panel now lists both support addresses:

- BTC: `bc1qegh76fj6e7jew4vuvt2ga0ugmu3yzqmtxjuxnk`
- Lightning address: `albatross@cake.cash`

Both rows include a copy button with confirmation feedback. The Lightning row
also shows a lightning bolt icon. The copy behavior is shared by both buttons.

Voluntary donations only. Donations do not purchase goods, services, support,
or a license.

## About → Features and Overview

The Features table now includes:

- Dynamic sections (X/Y/Z);
- Cap cut;
- Body translucency (STEP only);
- Viewport background (dark/white);
- PNG export;
- Orbit point;
- World Coordinate System (WCS);
- updated Measure Distance capabilities (including circle centers).

The Overview text now mentions sections, cap cut, translucency, dark/white
viewport, PNG export and Orbit point.

## Viewport controls

The three viewport buttons are now grouped in the top-right corner:

- **Display and export** and **Orbit point** are 38x38 icon-only buttons with
  hover tooltips;
- **Restore view** sits below them, shows the current restore target name
  (`↩ ISO`, `↩ Front`, `↩ Rear`, `↩ Right`, `↩ Left`, `↩ Top`, `↩ Bottom`) and is
  82 px wide, matching the two icon buttons plus the gap;
- “Pivot” is renamed **Orbit point** throughout the UI and documentation;
- popover notes wrap correctly inside their panels (fixed Display note
  overflow);
- Display, Orbit point, Sections and Lighting now open in the right sidebar
  above Geometry Inspector; the canvas and geometry stay fully visible and only
  one panel is open at a time.

## Compact icon toolbar

The top toolbar is now a row of compact 38x38 icon buttons with hover
tooltips:

- **Open File** (folder icon) keeps the selected filename beside it; **Sample
  Model** (cube, sphere and cone), **Fit**, **Clear**, **WCS**, **Sections**,
  **Lighting**, **Tessellation Settings** (gear) and **About** (info) use SVG
  icons.
- **Mode**, **Colors** and **Display mode** keep their native `<select>`
  elements for reliable mouse/keyboard use and option names; an icon and
  chevron are drawn over the select. These menus swap icons and update
  `title`/`aria-label` when the value changes:
  - Mode: Inspect, Measure Distance, Measure Angle, Local Radius;
  - Colors: CAD Colors, Monochrome;
  - Display: Solid + CAD Edges, Shaded Solid, CAD Wireframe.
- **Views** uses a custom accessible dropdown with wireframe cube icons:
  - ISO shows a plain wireframe cube; Front, Rear, Right, Left, Top and
    Bottom highlight the corresponding face in cyan `#42d3ff`, matching the
    toolbar active accent;
  - the toolbar cube icon, `title`/`aria-label` (`Views: ISO`, `Views: Front`,
    etc.) and Restore view stay synchronized when the view changes from the
    menu, Restore view or `CADInspector022.setView`;
  - the current view row is highlighted; arrow keys, Home/End, Enter/Space,
    Escape, Tab and outside clicks follow the standard menu-button behavior
    with focus returning to the trigger;
  - the original `<select id="views022">` stays hidden in the DOM for
    compatibility with existing handlers, scripts and tests.
- WCS and Sections keep their existing badges (`3D`/`TOP`, active section
  count) overlaid on the icon; Lighting exposes its open state through
  `aria-expanded`.
- STL mode keeps its native text mesh controls; B-Rep-only icon controls hide
  cleanly.
- All existing control IDs and event behavior are preserved.

## Lighting panel

Lighting is now docked in `#viewerPanels` in the right sidebar above Geometry
Inspector, matching Display, Orbit point and Sections:

- compact header with title and close button; the old fixed 310 px popover was
  removed, so the canvas and right-column content are never covered;
- Geometry Inspector is pushed below the panel and the right sidebar scrolls
  when the window is short; the canvas width never changes;
- only one panel is open at a time across Display, Orbit point, Sections and
  Lighting; opening Views also closes Lighting;
- the panel stays open while rotating or zooming the canvas and closes via the
  close button, the Lighting toggle or Esc, returning focus to the toolbar
  button;
- Key/Fill/Accent lights, Adaptive and Exposure keep their existing IDs and
  behavior, with the exposure slider using the full sidebar width;
- STL mode hides and closes Lighting, so returning to a STEP model does not
  reopen it.

## UI polish

- **Tessellation Settings** uses a complete, symmetric 8-tooth SVG gear in both
  the toolbar and the Settings dialog title; the previous malformed path was
  clipped outside its viewBox.
- **Views** cube icons are centered in their viewBox for the trigger and all
  seven menu entries.
- **Close buttons** use one shared inline SVG X with flex centering in Display,
  Orbit point, Lighting, Settings and About, removing font-dependent `×`
  glyphs and off-center text.
- Legacy `.side button` alignment and margins no longer leak into viewer
  panels: Display background/action/export buttons, Orbit point actions and
  Sections step/footer buttons are centered, with zero inherited margins,
  equal widths and consistent gaps.

## Validation

Automated production tests:

- `test-licenses.mjs` (including BTC and Lightning presence, copy buttons and
  updated Features table);
- `test-display090.mjs` (including copy feedback for both addresses);
- `test-cap-final.mjs`;
- `test-sections-final.mjs`;
- `test-wcs-final.mjs`;
- `test-ui-final.mjs`;
- `test-distance-center.mjs`;
- `test-orbit-pivot.mjs`;
- `test-toolbar092.mjs` (icon toolbar at 1440/1920 px, hover titles, native
  select overlays, keyboard focus, dynamic icons, Views cube menu with cyan
  faces and keyboard/outside-close/native-select/API coverage, badges,
  Lighting state, STL layout);
- `test-lighting092.mjs` (docked Lighting panel layout at 1440/1920/short
  heights, canvas width stability, sidebar scroll, close/toggle/Esc focus,
  mutual exclusion with Display/Orbit point/Sections/Views, light/Adaptive/
  Exposure rendering changes, STL hide/close);
- `test-polish092.mjs` (gear/Views bounding-box centering, shared SVG close
  buttons in panels and modals, centered text/glyphs and zero inherited margins
  for Display, Orbit point and Sections controls, widths/gaps);
- `test-angle-final.mjs`;
- `test-edge-final.mjs`;
- `test-inspect-radius-final.mjs`;
- `test-import-quality.mjs`;
- `test-zoom-final.mjs`;
- Chrome/Edge/Brave headed and headless matrix (Chrome 159.0.8154.108,
  Edge 159.0.4402.72, Brave 159.1.101.67 / Chromium 159.0.8154.113 on
  Windows);
- manual checks on Linux Mint with Firefox 161.0.1, Brave 1.100.62 and
  Brave Origin 1.100.62; all passed;
- reproducible build verified with
  `SOURCE_DATE_EPOCH=2026-12-20T00:00:00Z`.

V0.9.2 was validated by the automated Windows matrix, the local test suite and
manual checks on Linux Mint with Firefox, Brave and Brave Origin. Safari was not
tested; no macOS compatibility claim is made.

## Artifact

| File | Bytes | SHA256 |
|---|---:|---|
| `dist/CAD_Inspector_V0.9.2.html` | 29,276,624 | `6d37de2003abcf3562d261181a6381c7146350826380077353cb650e2553bfd1` |

V0.9.1 remains available as the previous public release.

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
npm run test:toolbar
npm run test:lighting
npm run test:polish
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
