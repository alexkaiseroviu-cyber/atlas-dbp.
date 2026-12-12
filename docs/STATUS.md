# ATLAS-D.B.P status

## Current baseline
- Primary application restored on `main` (Expo ATLAS-D.B.P workstation).
- Phase 4 offline vehicle catalog foundation integrated (empty verified catalogs; import/browse/evidence UI).
- Phase 5 Tuning Intelligence Engine implemented in the C++ library (ABI v3) and wired into the Tune workstation.
- Phase 5 hardening: exhaustive discipline mapping, validated native response contract, versioned intelligence snapshot provenance, no silent fixture→SI unit conversion.

## Engine
| Item | Status |
|---|---|
| C++17 static library | Present |
| ABI | v3 (v1/v2 preserved) |
| Deterministic FP (`-ffp-contract=off`) | Enforced |
| Grip-Street composer | Present; fixture ranges only |
| Gearing / aero solvers | Present; unsupported calibration constants |
| Tuning intelligence domains | Present; physical analysis + evidence gating |
| Verified game ranges | **None** |
| Verified vehicle catalog | **Empty** |
| Lap analytics | **Unsupported** |

## Application surfaces
Garage · Build · Tune (provisional + intelligence + native compose) · Compare · Setups · Laps · Settings

## Offline
No network, accounts, telemetry, or remote calculation services.
