# Phase 5 — Tuning Intelligence Engine

## Status

Implemented in the existing ATLAS-D.B.P C++17 static library (`third_party/atlas-engine`) and consumed through the Expo native module (`modules/atlas-engine`). ABI version is **3** (additive over v1/v2).

## What was built

### Shared vehicle dynamics (`src/m2_vehicle_model`)
- Corner / axle weights from mass and front weight fraction (SI)
- Exact ride frequency `f = (1/(2π))√(k/m)`
- Critical damping `c = 2√(km)`
- Brake front-axle share `ff + (a/g)(h/L)` **only when CG height is provided** (no silent assumed CG)
- Spring contribution to roll stiffness

### Discipline profiles (`m15_tuning_intelligence/disciplines`)
Nine objective profiles: road, circuit, street, drag, drift, off_road, cross_country, rally, speed. Profiles change relative weighting; they do not invent game modes or slider values.

### Domain analyzers
| Domain | Physical analysis | Game-slider recommendation |
|---|---|---|
| Tire pressure | Load indices, F/R balance, optional tire temps | Evidence-gated (no verified ranges) |
| Gearing | Extended kinematics: overall ratios, speed/gear, RPM windows, spacing, traction/power-band flags | Legacy ratio solver constants remain **unsupported** |
| Alignment | Handling interpretation by discipline | Evidence-gated |
| Anti-roll bars | Relative roll-stiffness balance | Evidence-gated |
| Springs / ride height | SI spring rates from target ride frequency; ride height **insufficient** without verified ranges | Springs physical-only; ride height gated |
| Damping | Bump/rebound from critical damping × ζ | Physical-only |
| Aero | Dynamic pressure `½ρv²` only; no fabricated Cl/A | Force predictions gated |
| Braking | Physical balance when CG present; pressure gated | Evidence-gated |
| Differential | Drivetrain-aware; center diff AWD-only | Evidence-gated |

### Recommendation pipeline (`atlas_recommend_tune`)
Validates game → vehicle → upgrades → discipline → evidence → physical domains → warnings → confidence/provenance → typed result (`success` / `partial` / `unavailable` / `error`).

Never silently clamps invalid input. Never substitutes fixture values for missing production data.

## C ABI additions (v3)

- `atlas_recommend_tune`
- `atlas_gearing_analyze`
- Discipline / confidence / availability / parameter name helpers
- Feature flag `ATLAS_FEATURE_TUNING_INTELLIGENCE`
- Extended evidence names: `user_entered`, `unverified`, `unsupported`

## Application integration

Tune screen adds:
- Engine discipline selector (mapped from organization labels)
- Optional CG height, target speed, redline
- Request recommendations → parameter cards with current/proposed/unit/evidence/confidence/availability/explanation/effect/warning
- Save intelligence snapshot into existing Setups persistence (`engineValues`) without overwriting typed fields

## Evidence limitations (honest)

- Production vehicle catalogs remain empty
- All game tuning ranges remain `unconfirmed_fixture`
- Legacy Grip-Street composer, gearing, and aero calibration constants remain unsupported heuristics
- Lap analytics is still out of scope

## Build and test

```bash
# C++ engine
cmake -S third_party/atlas-engine -B third_party/atlas-engine/build -DATLAS_BUILD_TESTS=ON
cmake --build third_party/atlas-engine/build
ctest --test-dir third_party/atlas-engine/build --output-on-failure

# Application TypeScript
npm test
npm run typecheck
```
