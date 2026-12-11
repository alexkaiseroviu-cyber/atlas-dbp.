# ATLAS-D.B.P Engine

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance.**
Target games: Forza Horizon 5, Forza Horizon 6, Forza Motorsport (2023). Target platforms: iOS and Android.

A dependency-free **C++17 static library** with a **C ABI** (`include/atlas_engine.h`, version 2, additive over version 1). Runtime code uses only the
C++ standard library: no networking, accounts, telemetry, cloud or database services. Results are deterministic
(IEEE-754 binary64, no fused multiply-add, no libm transcendentals) and fully offline.

> **Status: engineering foundation, not a shippable product.** The FH5 production catalog is empty, all three games' tuning
> ranges are unconfirmed fixtures (the API refuses to treat them as verified), no lap-analytics code exists, and native
> iOS/Android builds have not been run.
> See [`docs/VEHICLE-DATA-STATUS.md`](docs/VEHICLE-DATA-STATUS.md), [`docs/AUDIT-REPORT.md`](docs/AUDIT-REPORT.md) and
> [`docs/PORTABILITY-VALIDATION.md`](docs/PORTABILITY-VALIDATION.md).

## Build and test

```sh
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release     # strict warnings (-Werror) are on by default at top level
cmake --build build
ctest --test-dir build --output-on-failure                   # 16 tests, ~531,000 checks
```

| Option | Default | Meaning |
|---|---|---|
| `ATLAS_BUILD_TESTS` | ON (top level, native builds) | build and register the test suite; OFF for cross builds |
| `ATLAS_STRICT_WARNINGS` | ON at top level | `-Wall -Wextra -Werror` / `/W4 /WX` |
| `ATLAS_BUILD_BENCHMARKS` | OFF | build `atlas_bench` |
| `ATLAS_BUILD_LIBFUZZER` | OFF | Clang libFuzzer targets (serializer, catalog) |
| `ATLAS_CATALOG_COMPILER` | empty | prebuilt **host** `atlas_catalog_compiler` for cross builds (otherwise built automatically) |

The full reproducible matrix (GCC/Clang, Debug/Release, ASan+UBSan, libc++, aarch64/armhf/s390x under qemu) is
`scripts/validate.sh all`; see [`docs/BUILD-VALIDATION-REPORT.md`](docs/BUILD-VALIDATION-REPORT.md) for the recorded results.

## Using the library

Link `libatlas_engine.a` and include `atlas_engine.h` (or `cmake --install`). The ABI contract (thread safety, error
handling, input limits, struct layout) is in [`docs/API.md`](docs/API.md). Cross-compiling: [`docs/PORTABILITY-VALIDATION.md`](docs/PORTABILITY-VALIDATION.md).

## Documentation

| Document | Contents |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | module map, data flow, invariants, what exists and what does not |
| [`docs/API.md`](docs/API.md) | C ABI reference and C++ module interfaces |
| [`docs/SERIALIZATION.md`](docs/SERIALIZATION.md) | AT1 share-string, ATC2 binary catalog and catalog JSON specifications |
| [`docs/DERIVATIONS.md`](docs/DERIVATIONS.md) | solver formulas, units, and the inventory of unsupported constants |
| [`docs/AUDIT-REPORT.md`](docs/AUDIT-REPORT.md) | prioritized P0-P3 findings, fixes, and open decisions |
| [`docs/BUILD-VALIDATION-REPORT.md`](docs/BUILD-VALIDATION-REPORT.md) | toolchains, commands, test counts, sanitizer, fuzzing and benchmark results |
| [`docs/PORTABILITY-VALIDATION.md`](docs/PORTABILITY-VALIDATION.md) | verified versus blocked platforms; iOS/Android build instructions |
| [`docs/VEHICLE-DATA-STATUS.md`](docs/VEHICLE-DATA-STATUS.md) | verified / unverified / fixture / missing data |
| [`docs/CATALOG-VERIFICATION.md`](docs/CATALOG-VERIFICATION.md) | FH5 roster evidence gate |
| [`CHANGELOG.md`](CHANGELOG.md) | every behavioural change, breaking changes and migration notes |
| [`docs/HISTORY-phase1-5.md`](docs/HISTORY-phase1-5.md) | historical Phase 1-5 log (superseded where it conflicts with the audit) |
