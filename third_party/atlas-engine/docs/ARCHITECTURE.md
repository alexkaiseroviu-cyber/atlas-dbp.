# Architecture

## Constraints (locked)
C++17; single static library `atlas_engine`; small stable C ABI (`include/atlas_engine.h`); standard library only; no
networking/accounts/telemetry/cloud/database; the catalog is embedded in the binary; deterministic floating point.

## Module map (what actually exists)

| Directory | Contents | State |
|---|---|---|
| `include/atlas_engine.h` | public C ABI v2: adapters and evidence, per-game tune composition, gearing, aero, share-string codec (v1 functions unchanged) | implemented |
| `src/abi.cpp` | C ABI implementation; exception barrier; bounded error copy; `struct_size` handling | implemented |
| `src/m1_core_math/` | `fp_env.hpp/.cpp`: floating-point environment contract (compile-time + run-time guards) | **only** the FP guard; no math library |
| `src/m2_vehicle_model/` | — | **empty directory** (no vehicle model exists) |
| `src/m3_catalog_store/` | catalog records, strict JSON loader, ATC2 binary writer/loader, embedded catalog | implemented |
| `src/m8_gearing/` (`phase3.*`) | gear-ratio and aero solvers | implemented (heuristic constants, see DERIVATIONS) |
| `src/m13_game_adapters/` | `make_adapter` factory, feature (capability) declarations, per-field range evidence, catalog evidence, `compose` with a refuse-unverified option | architecture implemented; **data** is fixtures only |
| `src/m14_tune_composer/` (`phase2.*`) | Grip-Street composer: springs, damping, ARB, alignment, pressures, diff, brakes, validation | implemented (heuristic constants) |
| `src/m16_serializer/` | AT1 share-string codec | implemented |
| `tools/` | `catalog_compiler` (host tool), `embed_binary.cmake`, `bench/atlas_bench`, Python reference generators | implemented |

**Not implemented in this archive:** lap-time analysis / lap analytics, a vehicle dynamics model, a tire grip model, solver
iteration (all solvers are closed-form), verified game data, and C ABI access to the catalog's vehicle records (the embedded
catalog is empty; the access design should follow real data).

## Data flow

```
data/catalog-src/<game>/catalog.json --(atlas_catalog_compiler, HOST tool)--> .atc (ATC2)
    --(tools/embed_binary.cmake)--> embedded_*.cpp --> compiled into libatlas_engine.a
VehicleInput + range table (adapter) --> phase2::compose_grip_street --> Tune (+ notes for every clamp)
Tune --> serializer::encode --> "AT1|..." share string --> serializer::decode --> Tune
```

The generic solvers depend only on `VehicleInput` and a `Fh5Ranges` table (the type keeps its historical name but is
used for every game). Game-specific knowledge lives only in the adapter that supplies the table; a test proves the solver
output does not depend on the game identity. `adapters::compose` adds capability gating and, on request, refuses
unverified ranges (`ComposeOptions::require_verified_ranges`, exposed as `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES`).

## Invariants enforced by tests
- No exception crosses the C ABI; error text is always NUL-terminated and bounded; outputs are zeroed on failure.
- Every solver is transactional (output object modified only on success).
- Non-finite or out-of-limit inputs are rejected, never clamped into a plausible-looking result.
- A reported adjustment (`adjusted_count`, notes) always corresponds to a value sitting on a range limit.
- Code ranges, per-field evidence and capabilities equal the JSON manifests in `data/adapters/*/` (`grip-street-ranges.json`, `capabilities.json`).
- A production catalog record needs a stable id, make/model/category and at least two independent sources; the same
  rule is applied by `load_json`, `load_binary` and `write_binary`.
- Engine sources call no libm transcendental functions, and the build rejects `-ffast-math`, x87 evaluation and
  fused multiply-add contraction.
