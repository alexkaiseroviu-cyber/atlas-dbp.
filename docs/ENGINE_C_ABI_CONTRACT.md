# Engine C ABI Integration Contract

The app integrates with the independently developed C++17 engine only through the actual, reviewed C ABI.

Before integration, obtain the exact header and ABI version, exported symbols, calling conventions, struct layouts/alignment, ownership and lifetime rules, status codes, string encoding/buffer rules, supported platforms, numeric conventions, and catalog/parameter provenance.

## Prohibitions
- Do not invent function names, signatures, structs, ranges, units, validation rules, formulas, or catalog data.
- Do not duplicate or approximate engine calculations in Swift or Kotlin.
- Do not treat a UI draft as an engine-validated tune.
- Do not claim engine functionality until a real library call has been exercised and tested.

## Current state
No engine ABI is integrated. Engine-backed operations must report **Unavailable — engine integration pending**. Non-engine local workflows may still be developed.
