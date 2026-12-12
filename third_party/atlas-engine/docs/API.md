# API reference

## C ABI (`include/atlas_engine.h`, ABI version 3)

Contract: thread-safe and reentrant (no mutable global state); no exception crosses the boundary; structs contain only
IEEE-754 `double`, 32-bit `int` and `char`; every function returns `1` on success and `0` on failure (except the version
and name getters). **ABI versions 2 and 3 are purely additive**: every earlier function and struct is unchanged. Check
`atlas_engine_abi_version() >= N` before calling a version-N function from a host that may link an older library.

Error handling (all functions that take `error, error_size`): `error` may be `NULL`; otherwise it always receives a
NUL-terminated message, truncated to `error_size - 1` bytes. Output structs are zeroed on failure.

### Version 1 (unchanged signatures and layouts)
| Function | Notes |
|---|---|
| `const char* atlas_engine_version(void)` | `0.8.0-tuning-intelligence-abi3` |
| `int atlas_engine_catalog_count(void)` | vehicles in the embedded catalog, `-1` if it cannot be loaded; currently `0` |
| `int atlas_phase2_compose_grip_street(in, out, error, error_size)` | FH5 fixture ranges only; limits below |
| `const char* atlas_phase2_range_evidence_status(void)` | `"unconfirmed_fixture_only"` |

Input limits (not physical claims; they keep every intermediate finite): `mass_kg` [1, 100000], `front_weight_fraction`
[0.05, 0.95], `wheelbase_m` [0.1, 20], `track_m` [0.1, 10], `tire_diameter_m` [0.05, 5], `power_kw` and `torque_nm`
[0, 100000]; `drivetrain` 0 = FWD, 1 = RWD, 2 = AWD (anything else is rejected); `adjustable_aero` non-zero = true.
NaN, infinity and out-of-limit values are rejected with a message naming the field; nothing is clamped silently.
On success `adjusted_count` is the number of values moved onto a range limit.

### Version 2
Struct conventions: every version-2 struct starts with `int struct_size`. **Input** structs: the caller sets
`struct_size = sizeof(its struct)`, which must be at least the size in the header it was built against. **Output**
structs: the caller sets `struct_size = sizeof(its struct)` (at least 8); the library writes at most that many bytes, so a
host built against an older, smaller struct keeps working when fields are appended later. Layouts do not depend on
pointer size and are pinned by `tests/unit/c_abi_smoke.c` (also checked on 32-bit ARM).

| Function | Purpose |
|---|---|
| `int atlas_engine_abi_version(void)` | `3` |
| `int atlas_game_count(void)`, `const char* atlas_game_name(int)` | games `ATLAS_GAME_FH5/FH6/FM2023` (0/1/2); `NULL` for an invalid id |
| `const char* atlas_feature_name(int)`, `atlas_evidence_name(int)`, `atlas_range_field_name(int)` | stable snake_case names; `NULL` if invalid |
| `int atlas_adapter_get_info(game, atlas_adapter_info*, error, size)` | supported features (`feature_mask`), per-range evidence (`ATLAS_EVIDENCE_*`), range limits, `ranges_verified`, `catalog_evidence` |
| `int atlas_compose_grip_street(game, flags, in, out, notes, notes_size, error, size)` | per-game tune; `notes` receives adjustment notes joined by `\n`; `flags = ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` refuses unless **every** range of the game is verified (today all are fixtures, so it always refuses); unknown flag bits are rejected |
| `int atlas_gearing_solve(game, atlas_gearing_input*, atlas_gearing_output*, error, size)` | gear ratios (2-8 gears), final drive, predicted top speed |
| `int atlas_aero_solve(game, vehicle_input*, speed_kph, atlas_aero_output*, error, size)` | front/rear downforce (zeros when the vehicle has no adjustable aero) |
| `int atlas_share_encode(header, notes, note_lens, out, out_size, needed, error, size)` | AT1 text; `*needed` always reports the length without the NUL; if `out_size <= needed` it fails with "output buffer too small" and writes nothing (size, then call again) |
| `int atlas_share_decode(text, length, &handle, header, error, size)` | length-delimited input; `header` optional; on success release the handle with `atlas_share_decoded_free` |
| `int atlas_share_decoded_note(handle, index, buf, buf_size, &length)` | raw note bytes (may contain NUL), truncated copy, full length reported |
| `void atlas_share_decoded_free(handle)` | NULL-safe |

Share header: `game`, `car_id`, `engine_version`, `catalog_version` are NUL-terminated within 257-byte arrays (1-256 bytes, no
`|`, `,` or control characters); `values[21]` are the tune values in `atlas_phase2_tune` order; `note_count` 0-256; each
note up to 4096 bytes; `reserved` must be zero.

Unsupported-feature handling: `atlas_adapter_get_info(...).feature_mask` declares what is supported. Today
`lap_analytics` and `catalog_lookup` are unsupported for every game and have no ABI functions; gearing, aero, tune
composition, share strings, and `tuning_intelligence` are supported. The catalog's vehicle records are not exposed through the ABI because the
embedded catalog is empty (the access design should follow real data).

### Version 3 — Tuning Intelligence
| Function | Purpose |
|---|---|
| `int atlas_discipline_count(void)`, `atlas_discipline_name(int)` | nine discipline objectives (`road`…`speed`) |
| `atlas_confidence_name`, `atlas_availability_name`, `atlas_parameter_name` | stable names for result fields |
| `int atlas_recommend_tune(atlas_recommend_input*, atlas_recommend_result*, error, size)` | full recommendation pipeline; returns Partial when only physical analysis is possible |
| `int atlas_gearing_analyze(game, atlas_gearing_input*, atlas_gearing_analysis*, error, size)` | kinematic gearing analysis (overall ratios, speed/gear, RPM windows, spacing) |

Extended evidence names (additive): `user_entered` (3), `unverified` (4), `unsupported` (5). Availability values distinguish `available`, `physical_only`, `evidence_insufficient`, `unsupported`, `invalid_input`, and `not_applicable`. Game-slider recommendations remain refused until ranges are verified.

## C++ module interfaces (static library, namespaces `atlas::*`)

| Header | Interface |
|---|---|
| `phase2.hpp` | `compose_grip_street`, `validate_vehicle`, `validate_ranges`, `validate`, `fh5_grip_street_ranges()`, `kRangeEvidenceStatus` |
| `phase3.hpp` | `solve_gearing` (2-8 gears), `solve_aero`; limits in the header |
| `dynamics.hpp` | chassis weights, ride frequency, critical damping, brake share, roll stiffness |
| `disciplines.hpp` / `domains.hpp` / `recommend.hpp` | Phase 5 domain analyzers and recommendation pipeline |
| `adapter.hpp` | `GameAdapter`, `make_adapter(name | GameId)`, `require_feature`, `compose(adapter, vehicle, ComposeOptions, tune)`, `Evidence`, `Feature`, `RangeField`, `RangeEvidence`, `range_limits`, `fh5_fixture()` etc. |
| `serializer.hpp` | `encode`, `decode` (transactional) |
| `catalog.hpp` | `load_json`, `write_binary`, `load_binary`, `load_embedded` |
| `fp_env.hpp` | compile-time FP guards; `m1::fp_contraction_disabled()` |

All fallible functions return `bool` and set `error`; on success `error` is cleared and the destination is replaced as a whole.

## Limits summary
Share string 1 MiB, 256 notes, 4096 bytes per note, 256 bytes per metadata field; catalog 100,000 vehicles, 100 sources per
vehicle, JSON nesting depth 64 inside `fields`.
