# Third-party notices — CAD Inspector V0.4.0 BUILD2

The single-file build embeds a WebAssembly kernel built from:

- Open CASCADE Technology (OCCT) 8.0.2
  - License: LGPL-2.1-only WITH OCCT-exception-1.0
  - Source: https://github.com/Open-Cascade-SAS/OCCT
- `occt-wasm` 5.24.1
  - Tooling: MIT OR Apache-2.0
  - Compiled WASM output: LGPL-2.1-only WITH OCCT-exception-1.0
  - Source: https://github.com/andymai/occt-wasm
  - See `SOURCE.txt` for the exact OCCT commit.
- RapidJSON
  - License: MIT (see `LICENSE_RAPIDJSON.txt`)

The package files `LICENSE-MIT`, `LICENSE-APACHE`, `LICENSE_LGPL_21.txt`,
`OCCT_LGPL_EXCEPTION.txt`, `LICENSE_RAPIDJSON.txt` and `SOURCE.txt` are retained
in this directory.

If the HTML is distributed to third parties, keep these notices with it and
provide the source/relinking information required by the LGPL. The final
distribution form (single HTML with embedded WASM) should be reviewed against
the LGPL relinking requirement before public release.
