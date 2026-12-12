# ATLAS-D.B.P status

## Current baseline
- Primary application restored on `main` (Expo ATLAS-D.B.P workstation).
- Phase 4 offline vehicle catalog foundation integrated (empty verified catalogs; import/browse/evidence UI).
- Phase 5 Tuning Intelligence Engine implemented in the C++ library (ABI v3) and wired into the Tune workstation.
- Phase 5 hardening: exhaustive discipline mapping, validated native response contract, versioned intelligence snapshot provenance, no silent fixture→SI unit conversion.
- Application audit corrections: catalog restore/persist state machine (failed restore never overwrites storage), stricter native response validation and recommendation classification, synchronous request-busy guards, transparent optional engineering assumptions.

## Verification legend
| Label | Meaning |
|---|---|
| Implemented | Code present in repository |
| Automated-test verified | Covered by executed unit/integration tests |
| Native-build verified | iOS and/or Android native build executed successfully in this environment |
| Physical-device verified | Exercised on a real device |
| Production-data verified | Backed by owner-supplied verified production data |
| Outstanding | Not complete |

## Engine
| Item | Status |
|---|---|
| C++17 static library | Implemented · Automated-test verified |
| ABI | v3 (v1/v2 preserved) · Implemented |
| Deterministic FP (`-ffp-contract=off`) | Implemented · Automated-test verified |
| Grip-Street composer | Implemented; fixture ranges only |
| Gearing / aero solvers | Implemented; unsupported calibration constants |
| Tuning intelligence domains | Implemented · Automated-test verified (unit vectors) |
| Catalog restore/persist safety | Implemented · Automated-test verified |
| Native response validation | Implemented · Automated-test verified |
| Recommendation classification | Implemented · Automated-test verified |
| Verified game ranges | Outstanding · **None** |
| Verified vehicle catalog | Outstanding · **Empty** |
| Lap analytics | Outstanding · **Unsupported** (owned by other agent; see `docs/LAP-ANALYTICS-BOUNDARY.md`) |
| iOS native build | CI on merge commit `44b8523` — check latest Engine integration run on `main` |
| Android native build | CI on merge commit `44b8523`: Android NDK AAR packaging (arm64-v8a) **SUCCESS** on Engine integration run `48988413684` |
| Physical-device verification | Outstanding |
| Production-data verification | Outstanding |
| Formula / math-reference fidelity | Automated-test verified (does **not** equal real-world or Forza calibration proof) |

## Application surfaces
Garage · Build · Tune (intelligence primary; provisional/fixture tools secondary and collapsed) · Compare · Setups · Laps · Settings

## Product gaps intentionally not fabricated
- No invented verified Forza slider ranges
- No invented production vehicle catalog rows
- No duplicated live lap telemetry parser

## Offline
No network, accounts, telemetry, or remote calculation services.
