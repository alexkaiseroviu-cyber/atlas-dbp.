# Audit report — Phase 5 portability handoff (`ATLAS-DBP-engine-phase5-portability.zip`)

Scope: the actual source, not the documentation. Baseline = the unmodified archive (git commit `7b028c5`); every finding
below was reproduced against it before being fixed, and every fix has a regression test written first (commit `4a0a397`
holds the failing tests). Severity: **P0** critical correctness/memory-safety, **P1** functional/architecture,
**P2** portability/reliability, **P3** performance/maintainability/docs.

Baseline state: builds and passes its 3 CTest tests in GCC Debug/Release/ASan+UBSan and Clang Debug/Release (reproduced).
The baseline tests did not exercise any of the defects below.

## Fixed findings

### P0
| ID | Where | Root cause and impact | Fix / regression test |
|---|---|---|---|
| P0-1 | `src/abi.cpp` `atlas_phase2_compose_grip_street` | `strncpy(error, msg, error_size-1)` never writes the terminator when the message is longer than the buffer, so callers read past `error` (observed: an 8-byte buffer held `invalidX…` with no NUL). Out-of-bounds read in every host (Swift/JNI). | bounded `copy_error` always terminates. `abi_tests::error_buffer_is_always_terminated` (heap buffers of exact size). |
| P0-2 | `src/m3_catalog_store/catalog.cpp` `Parser::value_span` | unbounded recursion: a 200,000-deep `[[[…` in `fields` crashed with SIGSEGV (exit 139). | nesting limit 64 → error. CTest `atlas_catalog_deep_nesting` (also depth 65/66/1000/200000, arrays and objects). |
| P0-3 | `phase2.cpp` `compose_grip_street`; ABI | validation used `x <= 0`, false for NaN; `std::max/std::min` turned NaN/±inf into a range limit, so NaN mass returned **success** with `spring_front = 1000`; `power_kw`/`torque_nm` unchecked; huge or subnormal values overflowed silently. Silent wrong results. | finite + range checks (`validate_vehicle`), NaN-preserving clamp, non-finite pre-clamp value is an error. 43,825 checks in `compose_validation_tests`, `abi_tests`. |

### P1
| ID | Where | Root cause and impact | Fix / test |
|---|---|---|---|
| P1-1 | `phase2.cpp` `fh5_grip_street_ranges`, `adapter.cpp` (all 3 games) | positional initialiser drifted from the JSON manifests: code had camber [0,65], toe [-5,5], caster [-2,2] vs manifest camber [-5,5], toe [-2,2], caster [1,10]. Typical car got camber **0.0** and caster **2.0** (both clamped, 9 adjustments). | fields assigned by name; `adapter_ranges_match_manifests` compares code to the JSON for all three games. Typical car now camber -1.6/-1.1, caster 6.5, 6 adjustments. |
| P1-2 | `catalog.cpp` `load_binary` | skipped the two-source evidence gate (a vehicle with 0 sources was accepted), raw fields and UTF-8 unchecked. | one `validate_vehicle_record` for JSON, binary load and write. `binary_loader_enforces_the_evidence_gate` (independent ATC2 writer doubles as a format spec test). |
| P1-3 | `catalog.cpp` JSON parser | described as strict but accepted `abc def`, `tru`, `01`, `[1 2]`, non-object `fields`, duplicate keys and trailing commas; rejected valid `\uXXXX` escapes. | RFC 8259 parser, UTF-8 validation, duplicate-key rejection. `json_scalars_and_structure_are_strict`, `unicode_handling`, `duplicate_keys_are_rejected`. |
| P1-4 | `abi.cpp` | allocation failure threw `std::bad_alloc` through `extern "C"` (undefined behaviour for C/Swift/JNI callers); same for `atlas_engine_catalog_count`. | exception barrier. `alloc_failure_abi_test` fails every allocation in turn (34 checks). |
| P1-5 | `abi.cpp` | any `drivetrain` other than 0/2 silently meant RWD. | values outside {0,1,2} rejected. |
| P1-6 | `catalog.cpp` | **found by libFuzzer:** `load_json` accepted an empty `catalog_version` that `write_binary` refused; `load_binary` checked neither. | shared `validate_header`. `loader_and_writer_agree_on_catalog_header`, corpus replay with the crashing input. |

| P1-8 | `phase2.cpp` brake balance | the front share was `(W_f + ΔW/2)/(m g)` with per-wheel `W_f` and an axle-level transfer `ΔW`: **half** the true front-axle share. | corrected to `(2 W_f + ΔW)/(m g)` = `ff + (a/g)(h/L)`; independent 60-digit reference regenerated and matched on 400/400 rows. The 0.9 g and 1.1 m CG height stay unverified assumptions, so every plausible vehicle now sits on the existing 65 clamp (was 45): the value is arithmetically right but uninformative (see open P1-9). |
| P1-10 | `include/atlas_engine.h`, `abi.cpp` | the C ABI exposed only tune composition: serializer, gearing, aero, adapters and evidence were unreachable from iOS/Android hosts; no game parameter; no struct versioning. | **ABI v2, additive** (v1 untouched): game selection, `atlas_adapter_get_info`, per-game compose with refuse-unverified flag, gearing, aero, share encode/decode with an opaque note handle; `struct_size` in every new struct, layouts independent of pointer size. `abi_v2_tests` 10,029 checks (mutation-checked: 3 injected bugs all caught), allocation-failure injection on every function, pure-C smoke test, 15.8 M-execution ABI fuzz campaign. |
| P1-11 | `adapter.hpp/.cpp` | adapters were three fixture functions: no factory, capability declarations, unsupported-feature handling or per-field evidence; production code could not tell fixtures from data. | `make_adapter` (case-sensitive canonical names, errors list supported games), `Feature` mask with explanatory refusals (`catalog_lookup`, `lap_analytics` unsupported), `RangeEvidence` per tuning field + catalog evidence, `ComposeOptions::require_verified_ranges`, `capabilities.json` and `field_evidence` manifests compared with code. `adapter_tests` 260 checks. Verified *data* is still absent (see Open). |

### P2
| ID | Where | Root cause and impact | Fix / evidence |
|---|---|---|---|
| P2-1 | `catalog.cpp` | duplicate-id detection was O(n²) (20,000 vehicles 0.30 s; ~7 s at the 100,000 limit). | sort-based; 100,000 vehicles load in ~0.06-0.08 s. CPU-time scaling-ratio test. |
| P2-2 | `CMakeLists.txt` | the catalog compiler was built for the *target* and run during the build, so any iOS/Android cross build fails at catalog generation. | host-tool sub-build (or `ATLAS_CATALOG_COMPILER`). Verified by the aarch64, armhf and s390x cross builds. |
| P2-3 | `CMakeLists.txt` | static library not position-independent; Android links it into a JNI `.so`. | `POSITION_INDEPENDENT_CODE ON`. (Not exercised on Android.) |
| P2-4 | `phase3.cpp` | `std::pow` makes gear ratios depend on the platform libm. | libm-free spacing; identical to the old results on 200,000 cases; CTest forbids libm transcendentals. |
| P2-5 | build | no protection against x87 evaluation, `-ffast-math` or FMA contraction (GCC aarch64 contracts by default). | `static_assert(FLT_EVAL_METHOD==0)`, `#error` on fast-math, run-time contraction detector, digest test. |
| P2-6 | `catalog.cpp` `load_json` | on failure the caller's previous error text was left in place. | error always set/cleared. `error_text_is_never_stale`. |
| P2-7 | `phase2.cpp` | notes claimed values were "adjusted to FH5 game limits" although the limits are unverified fixtures. | wording is "adjusted to configured range limit". |
| P2-8 | `CMakeLists.txt` / `embed_binary.cmake` | tests built for cross targets by default; byte-per-`file(APPEND)` embedding, single huge line. | tests default OFF when cross-compiling; linear-time wrapped embedding. |

### P3
Stale version string (`0.3.0-phase2` → `0.6.0-phase5-audit`); docs claiming a "strict JSON parser" and "byte-identical
decode→encode" (only true for canonical input; now documented); contradictory `FINAL-REPORT.md` (moved to
`docs/HISTORY-phase1-5.md` with a banner); `tests/fuzz` corpus now complemented by a catalog corpus and dictionaries;
serializer fuzz target now also checks canonical round-trip.

## Investigated and not reproduced
* **Locale-dependent hex output** (`ostringstream` + global locale grouping): tested with a custom grouping facet under
  libstdc++ and libc++; output unaffected. No change made.
* **Serializer defects:** none found. 47,425 checks (independent reference vector, exact limits, version handling,
  non-finite classes, transactional decode, round-trip and mutation properties) pass; the serializer is unchanged.
* Endianness: the AT1/ATC2 formats pass on big-endian s390x. 32-bit integer widths: pass on armhf.

## Open findings (not fixed — each needs evidence or an owner decision)
| ID | Severity | Finding |
|---|---|---|
| P1-7 | P1 | **Solver output saturates.** The composer computes in SI-derived units (springs kN/m, dampers N·s/m) but compares against fixture scales with no unit layer. For a 1500 kg car: springs 100/100 (range floor), bump and rebound 20/20 (ceiling), brake balance on its 65 heuristic clamp. `adjusted_count` and notes report this, but the tune carries little solver information until verified game scales and units exist. |
| P1-9 | P1 | dozens of unsupported calibration constants (inventory in `docs/DERIVATIONS.md`), including the brake-balance assumptions (0.9 g, 1.1 m CG height, 45-65 clamp) that now make brake balance constant. Not removed: that would remove functionality, and replacing them needs evidence (and a CG-height input). |
| P1-12 | P1 | No lap-time/lap-analytics code exists (the product name promises it); `src/m2_vehicle_model` is empty. Nothing to audit or test. |
| P1-13 | P1 | **No verified data for any game** (adapter evidence is `unconfirmed_fixture` for all 11 ranges of all 3 games; catalog evidence `missing`). The API now refuses fixtures on request, but nothing can pass that gate until ranges are captured from the games. `Fh5Ranges` keeps its historical name for all games (P3). |
| P1-14 | P1 | ABI access to catalog vehicle records is not provided: the embedded catalog is empty, and an access design should follow real data. |
| P3 | P3 | Decoder accepts uppercase hex (documented, pinned by test); no catalog id-lookup API; `PUBLIC` include dirs expose internal headers; `GearingInput::drivetrain` and `power_kw/torque_nm` (composer) are unused; encode costs ~3 µs (not worth optimising). |

## Process note
My own verification caught mistakes of mine during the work: a 32-bit `size_t` always-true comparison (found by the armhf build),
timing assertions that failed under emulation and contention (replaced by a CPU-time scaling ratio), test-expectation errors in
the allocation-injection and adapter tests, and a malformed fuzz dictionary. All are fixed and none was in the baseline.
The ABI v2 tests were additionally mutation-checked (three deliberately injected bugs, all detected).
