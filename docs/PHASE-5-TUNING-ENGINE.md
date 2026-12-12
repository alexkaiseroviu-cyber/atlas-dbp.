# Phase 5 — Tuning Intelligence Engine

## Status

Implemented in the existing ATLAS-D.B.P C++17 static library (`third_party/atlas-engine`) and consumed through the Expo native module (`modules/atlas-engine`). ABI version is **3** (additive over v1/v2).

Hardening pass corrects discipline mapping, native response validation, snapshot provenance, and removes silent unit conversions that could misrepresent fixture scales as SI.

## What was built

### Shared vehicle dynamics (`src/m2_vehicle_model`)
- Corner / axle weights from mass and front weight fraction (SI)
- Exact ride frequency `f = (1/(2π))√(k/m)`
- Critical damping `c = 2√(km)`
- Brake front-axle share `ff + (a/g)(h/L)` **only when CG height is provided** (no silent assumed CG)
- Spring contribution to roll stiffness `½ k t²`

### Discipline profiles (`m15_tuning_intelligence/disciplines`)
Nine objective profiles: road, circuit, street, drag, drift, off_road, cross_country, rally, speed. Profiles change relative weighting; they do not invent game modes or slider values.

### Domain analyzers
| Domain | Physical analysis | Game-slider recommendation |
|---|---|---|
| Tire pressure | Load indices (N/m), F/R balance, optional tire temps (observation only) | Evidence-gated (no verified ranges); **not** a pressure diagnosis |
| Gearing | Extended kinematics: overall ratios, speed/gear, RPM windows, spacing, traction/power-band flags | Legacy ratio solver constants remain **unsupported** |
| Alignment | Handling interpretation by discipline | Evidence-gated; no “optimal” camber/toe claims |
| Anti-roll bars | Relative roll-stiffness share from entered spring magnitudes | Evidence-gated; no silent kN→N inventing of game ARB values |
| Springs / ride height | SI spring rates from target ride frequency heuristics; ride height **insufficient** without verified ranges | Springs physical-only; ride height gated |
| Damping | Bump/rebound from critical damping × ζ heuristics; baseline fixture scales are **not** silently converted | Physical-only SI coefficients |
| Aero | Dynamic pressure `½ρv²` only; no fabricated Cl/A | Force predictions gated |
| Braking | Physical balance when CG present; pressure gated | Evidence-gated |
| Differential | Drivetrain-aware tendencies; center diff AWD-only | Evidence-gated; no invented lock percentages |

### Recommendation pipeline (`atlas_recommend_tune`)
Validates game → vehicle → upgrades → discipline → evidence → physical domains → warnings → confidence/provenance → typed result (`success` / `partial` / `unavailable` / `error`).

Host classification (TypeScript) further distinguishes:
- `verified_game_recommendation`
- `physical_analysis_only`
- `evidence_insufficient`
- `unsupported`
- `fixture_only`
- `invalid_request`
- `native_error`

Never silently clamps invalid input. Never substitutes fixture values for missing production data. Invalid discipline IDs are rejected at the C ABI boundary.

## Discipline mapping (application)

Every Tune organization label maps through an **exhaustive** table (`UI_DISCIPLINE_TO_ENGINE`). Unknown, empty, or null labels return an explicit unsupported/validation result and **never** default to circuit. The original UI label is preserved separately from the engine discipline id.

## Snapshot provenance

Intelligence snapshots use a versioned `intelligenceSnapshot` (schemaVersion 1) carrying game, vehicle/build ids, discipline label + engine id, engine/ABI versions, timestamp, assumptions (including input provenance), classification reason, and per-parameter evidence/confidence/availability. Top-level setup evidence is `physical_analysis` (or `engine_verified` only when classification is a verified game recommendation). Typed `values` are never overwritten.

Optional Tune workstation fields (CG height, target speed, redline, gear count) default to blank. Blank is not treated as a verified vehicle specification. Gear count `0` (or blank in the UI) means “use the engine’s documented default of 6”; values outside `{0} ∪ [2,8]` are rejected.

Recommendation classification requires actual findings: a `partial` native status alone never establishes useful physical analysis. `ok` is true only for `verified_game_recommendation` or `physical_analysis_only` with numeric physical findings.

### Validation honesty
C++ unit vectors and math-reference digests prove deterministic implementation of the documented formulas. They do **not** prove real-world vehicle correctness or verified Forza-game calibration. Unsupported heuristics remain labeled unsupported; missing CG height is never silently assumed for brake share.

Legacy setups without snapshots continue to load as `user_entered`.

## C ABI additions (v3)

- `atlas_recommend_tune`
- `atlas_gearing_analyze`
- Discipline / confidence / availability / parameter name helpers (invalid ids return `nullptr`)
- Feature flag `ATLAS_FEATURE_TUNING_INTELLIGENCE`
- Extended evidence names: `user_entered`, `unverified`, `unsupported`
- Failure paths zero output structures before returning

## Application integration

Tune screen adds:
- Exhaustive organization → engine discipline mapping with rejection UX
- Engine discipline selector
- Optional CG height, target speed, redline
- Request recommendations → parameter cards with evidence/confidence/availability/explanation/effect/trade-offs/warnings/missing evidence
- Classification banner distinguishing physical analysis from verified game recommendations
- Duplicate-request guard while analyzing
- Save intelligence snapshot with versioned provenance (`engineValues` + `intelligenceSnapshot`)

## Evidence limitations (honest)

- Production vehicle catalogs remain empty
- All game tuning ranges remain `unconfirmed_fixture`
- Legacy Grip-Street composer, gearing, and aero calibration constants remain unsupported heuristics
- Target ride frequencies and damping ζ / bump-rebound splits are engineering heuristics
- Standard air density (1.225 kg/m³) used only for dynamic pressure reference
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
