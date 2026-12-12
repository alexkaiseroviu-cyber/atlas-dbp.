# Changelog

## 0.9.0-engineering-abi4

Additive ABI v4 engineering evaluation: dynamic pressure, coefficient-gated aerodynamic force, piecewise tire forces, suspension rates, load transfer, supplied-ratio gearing, explicit-Euler longitudinal, bicycle, and double-track steps, Pareto comparison, and observation residuals. Legacy v1–v3 numeric results are unchanged. Missing coefficients are not invented.

## 0.8.0-tuning-intelligence-abi3

### Added (additive; nothing removed)
* **C ABI version 3**: `atlas_recommend_tune`, `atlas_gearing_analyze`, discipline/confidence/availability/parameter helpers,
  feature `tuning_intelligence`, extended evidence names (`user_entered`, `unverified`, `unsupported`).
* **Vehicle dynamics** (`m2_vehicle_model`): corner weights, ride frequency, critical damping, brake share (CG required), roll stiffness.
* **Tuning intelligence** (`m15_tuning_intelligence`): nine discipline profiles; tire/gearing/alignment/ARB/springs/damping/aero/brake/diff domain analyzers; recommendation pipeline with evidence gating.
* Tests: `tuning_intelligence_tests`, `abi_v3_tests`.

### Hardening
* Invalid discipline / confidence / availability / parameter ids rejected (`nullptr` / ABI error); recommend failures zero outputs.
* Tire load analysis remains an N/m index (not a pressure slider). ARB/damping no longer silently invent kN→N conversions from fixture scales.
* Additional reference tests for ride-frequency invertibility, brake-share equation, fixture-scale damping refusal, and load-index labeling.

### Policy
* Game-slider recommendations remain refused without verified ranges. Physical SI analysis is returned as `physical_only`.
* Brake load-transfer no longer silently assumes CG height in the intelligence pipeline.

## 0.7.0-adapters-abi2

### Added (additive; nothing removed)
* **C ABI version 2** (`ATLAS_ENGINE_ABI_VERSION 2`, `atlas_engine_abi_version()`): `atlas_game_*`, `atlas_feature_name`,
  `atlas_evidence_name`, `atlas_range_field_name`, `atlas_adapter_get_info`, `atlas_compose_grip_street` (per game, notes,
  refuse-unverified flag), `atlas_gearing_solve`, `atlas_aero_solve`, `atlas_share_encode`, `atlas_share_decode`,
  `atlas_share_decoded_note`, `atlas_share_decoded_free`. Version-1 functions and layouts are unchanged.
* **Adapter architecture** (`adapter.hpp`): `make_adapter`, `Feature` capabilities with explanatory refusals, per-field
  `RangeEvidence`, catalog evidence, `compose(adapter, vehicle, ComposeOptions, tune)` with `require_verified_ranges`.
  New manifests `data/adapters/<game>/capabilities.json` and `field_evidence` blocks, compared with code by tests.
* Tests: `adapter_tests` (260), `abi_v2_tests` (10,029), allocation-failure injection for every ABI function, pure-C layout and
  usage tests, ABI libFuzzer target.

### Behavioural change
* **Brake balance:** the Phase 5 formula returned half the front-axle share (per-wheel weight + half the axle load
  transfer). Corrected to `ff + (a/g)(h/L)`. With the unverified 0.9 g / 1.1 m assumptions every plausible vehicle now lands on
  the existing 65 clamp (previously 45 for typical cars). Stored share strings are unaffected (they carry values, not formulas).
  The determinism digest changed accordingly (`2dc607d235f412d8` → `6b7f7b7cb83f85ff`) and is identical on all 12 build
  configurations.
* Version string `0.6.0-phase5-audit` → `0.7.0-adapters-abi2`.
* `GameAdapter` gained `id`, `range_evidence`, `catalog_evidence`, `feature_mask` (existing members kept).

## 0.6.0-phase5-audit (audit and hardening of the Phase 5 handoff)

### Unchanged (compatibility guaranteed and tested)
* AT1 share-string format: every Phase 5 string still decodes; encoder output is byte-identical
  (`tests/golden/at1-zero-tune.txt`, independent reference vector `at1-reference-tune.txt`).
* ATC2 binary layout and catalog JSON schema (validation is stricter, see below).
* C ABI struct layouts and existing function signatures; one function added (`atlas_phase2_range_evidence_status`).
* Solver formulas and constants. Gear-ratio spacing no longer uses `std::pow` but reproduces the previous results exactly
  on 200,000 random cases.

### Breaking / behavioural changes (document these in any host app)
1. **Stricter input validation** in `atlas_phase2_compose_grip_street` and the C++ `compose_grip_street`/`solve_aero`:
   NaN, infinities and out-of-limit values (`docs/API.md`) are now rejected; `drivetrain` outside {0,1,2} is rejected
   (previously any other value meant RWD); negative `power_kw`/`torque_nm` are rejected. Previously these produced a
   "successful" but meaningless tune. `solve_gearing` likewise rejects non-finite values and a target speed outside
   [1, 2000] kph, redline outside [100, 100000] rpm.
2. **Failure output:** on failure the ABI zeroes `*out` (was untouched) and always NUL-terminates `error`.
3. **Corrected range tables:** the compiled camber/toe/caster/pressure ranges now equal the JSON manifests. For the
   reference 1500 kg RWD car: camber `0.0/0.0 → -1.6/-1.1`, caster `2.0 → 6.5`, `adjusted_count 9 → 6`. Tunes already
   stored in share strings are unaffected (the format does not embed ranges).
4. **Note text:** `"<field> adjusted to FH5 game limits"` is now `"<field> adjusted to configured range limit"` (the limits
   are unverified fixtures).
5. **Catalog loading:** `load_json` is now strict RFC 8259 (malformed scalars, duplicate keys, trailing commas,
   non-object `fields`, nesting deeper than 64, invalid UTF-8 are rejected; `\uXXXX` escapes are accepted).
   `load_binary` and `write_binary` apply the same record and header rules (≥2 independent sources, non-empty game and
   catalog_version, valid UTF-8, unique ids, object-valued `fields`). ATC2 files that depended on the missing checks must
   be regenerated from JSON.
6. **C++ API:** `compose_grip_street`, `solve_gearing`, `solve_aero` are transactional; new `validate_vehicle`,
   `validate_ranges`, `kRangeEvidenceStatus`; `GameAdapter` gained an `evidence_status` member.
7. **Version string** `0.3.0-phase2 → 0.6.0-phase5-audit`.
8. **Build:** project languages are now `C CXX`; tests default to OFF when cross-compiling; the static library is
   position-independent; `atlas_catalog_compiler` is built with the host compiler in cross builds; new options
   `ATLAS_BUILD_TESTS`, `ATLAS_BUILD_BENCHMARKS`, `ATLAS_BUILD_LIBFUZZER`, `ATLAS_CATALOG_COMPILER`.
9. `FINAL-REPORT.md` was moved to `docs/HISTORY-phase1-5.md` (history preserved, annotated).

### Fixed (details in `docs/AUDIT-REPORT.md`)
P0: unterminated ABI error buffer (over-read); stack overflow on deeply nested catalog JSON; NaN/inf accepted and clamped
into a "valid" tune. P1: range tables misaligned with manifests; evidence gate bypass in `load_binary`; non-strict JSON
parser; C++ exceptions crossing the C ABI; unvalidated drivetrain enum; inconsistent catalog header validation (found by
libFuzzer). P2: quadratic duplicate detection; cross-build host-tool problem; non-PIC static library; libm `std::pow`;
missing FP-environment guards; stale error text; misleading note wording; build-script inefficiencies.

### Added
Tests (`tests/unit`, 9 suites, ~520,000 checks), independent reference data and generators (`tools/gen_*.py`), corpus replay
harness, libFuzzer catalog target and dictionaries, `atlas_bench`, `scripts/validate.sh`, validation toolchain files,
documentation set.

### Open
See "Open findings" in `docs/AUDIT-REPORT.md` (solver saturation/unit layer, unsupported constants, verified data, lap
analytics, empty catalogs, native iOS/Android validation).
