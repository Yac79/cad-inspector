# Changelog

Feature-level history. Detailed internal test reports and model-specific
benchmarks are kept private and are not part of the public repository.

## V0.8.1 Beta

- Added global `Cap cut` with filled neutral-gray section faces.
- Added stencil-buffer validation and graceful fallback when unavailable.
- Cap uses stencil parity for non-convex cross-sections and multiple bodies.
- Cap is display-only: not selectable, measurable, or included in Fit.
- Added cap performance and regression coverage for STEP, STL and browser
  matrix runs.
- Renamed the public artifact to `CAD_Inspector_V0.8.1.html`.
- Public source repository and README added.
- About panel now links to the public source repository.
- Optional BTC support note added to README and About.

## V0.8.0

- Added dynamic X/Y/Z section planes with sliders, numeric input, step buttons
  and side flipping.
- Added three simultaneous planes and clip-aware picking.
- Added section cleanup, session state and STL support.
- Added optional large-model stress testing without distributing fixtures.

## V0.7.6

- Fixed WCS shading loss after rotation by isolating the WCS in a dedicated
  VAO.
- Fixed stale WCS labels, marker and WebGL axes after switching WCS off.

## V0.7.5

- Added session-only World Coordinate System at `0,0,0`.
- Added depth-tested and always-on-top WCS modes.
- Added adaptive world-axis length and SVG X/Y/Z labels.

## V0.7.4

- Added collapsible snap palette with preserved snap state.
- Added ARIA state and mode-change behavior.

## V0.7.3

- Fixed stale angle reference overlay after mode changes, rotation and Clear.

## V0.7.2

- Added axis-to-trimmed-edge/face minimum distance.
- Added direction overlay lifecycle and cleanup.

## V0.7.1

- Improved Clear behavior for angle and direction tools.
- Added closed-by-default World axes group and dual plane/axis readout.
- Added two-point direction vectors and A/B direction references.

## V0.7.0

- Unified Inspect Body/Element selection.
- Added context-aware snap palettes.
- Added Surface normal, World axes and two-point direction references.
- Added Inspect, Measure Distance, Measure Angle and Local Radius workflows.

## V0.6.3

- Added Performance tessellation preset for large STEP models.
- Added large-model import prompt and cancellation.
- Improved picking, edge candidate and radius performance.

## V0.6.0 – V0.6.2

- Added independent STEP curve listing and selection.
- Added per-body visibility, tinting and masks.
- Improved large-model color and navigator handling.

## V0.5.0

- Added per-body color and navigator improvements.
- Added offline license panel and third-party notices.

## V0.4.0 – V0.4.1

- Added STEP/STL support, geometry inspector, measurements and view controls.
- Added in-application About and Licenses panels.
- Added single-file offline distribution.
