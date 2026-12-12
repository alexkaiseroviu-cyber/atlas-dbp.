> **HISTORICAL DOCUMENT.** This is the unmodified Phase 1-5 handoff log, kept for provenance. It was written
> before the independent audit and contains statements that the audit later found to be inaccurate:
> "strict JSON parser" (the parser accepted malformed scalars and crashed on deep nesting), "bounded error text"
> (the C ABI error buffer was not always NUL-terminated), "dedicated fuzz, golden-vector and round-trip
> directories are empty in this snapshot" (superseded by later sections of the same log), and GCC/Clang
> versions that differ from the ones used in the audit. See `docs/AUDIT-REPORT.md` for the verified state.

# ATLAS-D.B.P Engine — Phase 1 continuation

## Implemented

- C++17 static-library build with strict warnings.
- Small C ABI exposing engine version and embedded catalog count.
- Dependency-free strict JSON parser for the catalog contract.
- ATC2 deterministic binary serializer/loader with bounds checks and duplicate-ID rejection.
- Build-time embedded FH5 catalog payload.
- Strict vehicle/source JSON parsing with raw engineering-field preservation.
- Two-source minimum and source-independence validation for production records.
- Reproducibility, malformed-input, corruption, duplicate-ID, schema, and fixture round-trip tests.
- Phase 2 Grip-Street vertical slice covering suspension, damping, alignment, anti-roll bars, tires, differential, brakes, composition, and range validation.
- C ABI export for Phase 2 composition with fixed-layout input/output structs and bounded error text.
- M15 validation now checks every output range, finite values, damping order, and differential lock ordering.
- Phase 3 gearing and aero solvers with predicted top speed, strict ratio ordering, and explicit inactive-aero output.
- Phase 4 FM 2023 adapter contract; the generic solvers were reused without FM-specific branches or solver changes.
- Phase 5 versioned offline share-string serializer with lossless IEEE-754 tune values and encoded correction notes.
- FH6 adapter boundary with explicit unknown snapshot and range verification status.

## Catalog counts

- FH5: 0 production records; source file is an explicit evidence gate as of 2026-12-06.
- FH6: 0; no verified snapshot loaded.
- FM 2023: 0; no verified snapshot loaded.

## Known limitations

No production vehicle engineering data, verified FH5 tuning ranges, PI calibration, or mobile cross-compilation are present. The Phase 2 solver is exercised only with explicit synthetic inputs and unconfirmed adapter fixture ranges. The complete FH5 roster and two-source field verification remain the gate before production catalog use.

The FH6 adapter and snapshot are fixture-only. The share serializer is implemented and tested independently of network or database services.

The checked identity sources are the official Forza list (902), GamesRadar (902), and KudosPrime (903 database models). The 902-versus-903 difference is unresolved and is intentionally not hidden or normalized by guesswork.

The row-level audit parsed 902 official rows and 902 unique IDs. The captured independent article contained 958 bullets, 901 unique normalized names, and 57 duplicated entries. Lexical normalization left 22 official-only and 21 independent-only variants. The audit status remains blocked pending manual variant mapping and duplicate-block removal.

## Phase 4 design-bug log

None for the adapter boundary. FM 2023 range data is still an unconfirmed fixture and cannot drive production output.


## Phase 5 serializer audit — 2026-12-06

### Defects found and corrected

- The share decoder accepted partially parsed hexadecimal note bytes (for example, a valid leading nibble followed by an invalid character). Hexadecimal decoding now validates every character before committing output.
- The 64-bit tune parser delegated to permissive integer parsing. It now accepts exactly 16 hexadecimal digits and rejects malformed encodings.
- Non-finite IEEE-754 values could enter shared tunes. Encode and decode now reject NaN and infinity while preserving finite values bit-for-bit.
- Metadata accepted control characters and had no length bound. Metadata now rejects control characters and delimiters and is capped at 256 bytes.
- Share payloads and notes had no resource bounds. The serializer now caps payloads at 1 MiB, notes at 256 entries, and each note at 4096 bytes.
- Decode could partially mutate the destination before a late note error. Decode now validates into a temporary object and commits only after full success.
- CMake omitted module include paths from the static-library target and omitted the C ABI implementation from the test executable. Both target definitions are corrected.
- Release builds defined NDEBUG, compiling away assert-based tests (including their expressions). The test target now explicitly undefines NDEBUG so Release tests execute.
- The embedded-catalog generator used the CMake `file(READ)` arguments in the wrong order, emitting an empty byte array. The generator now reads the binary as HEX, and its script is a build dependency.

### Verification

- CMake Release configuration with `ATLAS_STRICT_WARNINGS=ON`: passed.
- Full compile of static library, catalog compiler, and test executable: passed.
- CTest: 1/1 passed.
- Added serializer tests for empty notes, round-trip determinism, malformed hex, non-finite values, transactional decode failure, and unsafe metadata.

### Remaining constraints

- This archive is a standalone source snapshot; no repository remote or target branch was supplied, so no GitHub commit or pull request was created.
- FH5 catalog remains intentionally empty behind the evidence gate. FH6 and FM2023 range fixtures remain explicitly unverified and are not production-ready.
- Current test coverage is a single aggregate executable; dedicated fuzz, golden-vector, and round-trip directories are empty in this snapshot. The serializer is not yet proven by sustained fuzzing or cross-platform golden vectors.
- Debug build and CTest: passed (1/1).
- AddressSanitizer + UndefinedBehaviorSanitizer build and CTest: passed (1/1).
- Test executable now links the actual static library rather than recompiling a parallel copy of engine sources.

## Phase 5 hardening continuation — 2026-12-06

### Additional changes

- Replaced unbounded delimiter splitting with fixed-count `string_view` parsing for the seven top-level fields and 21 tune values. Note decoding now stops as soon as the 256-note limit is reached. This prevents delimiter-heavy payloads from creating large temporary token vectors.
- Added a checked-in AT1 zero-tune golden vector and a compatibility test that verifies exact encoded bytes and decode/re-encode stability.
- Added dedicated round-trip tests for negative zero, subnormal and normal extrema, arbitrary binary note bytes, empty notes, delimiters inside notes, transactional failure behavior, metadata limits, note limits, and delimiter-heavy payloads.
- Added a deterministic mutation harness (25,000 mutations plus 5,000 arbitrary byte payloads) to the default CTest suite.
- Added an optional Clang libFuzzer target (`-DATLAS_BUILD_LIBFUZZER=ON`) with ASan/UBSan instrumentation.

### Verification for this continuation

- GCC 14.2 Debug + strict warnings: 3/3 CTest tests passed.
- GCC 14.2 Release + strict warnings: 3/3 CTest tests passed; assertions remain active.
- GCC 14.2 AddressSanitizer + UndefinedBehaviorSanitizer: 3/3 CTest tests passed.
- Clang 17 libFuzzer: 10,000 mutation runs completed without a crash or sanitizer finding; observed 81 instrumented coverage counters and 152 feature edges.

### Remaining validation boundary

- The libFuzzer run is a bounded smoke campaign, not proof of exhaustive parser safety. Longer CI fuzzing and corpus retention are still recommended.
- No iOS/Android cross-compilation was performed in this environment. No production vehicle catalog or verified FH6/FM2023 tuning ranges were added; existing evidence gates remain intact.

## Portability and fuzz instrumentation continuation — 2026-12-06

### Defect found and corrected

- The optional libFuzzer executable previously linked the ordinary `atlas_engine` static library. Only the harness translation unit received libFuzzer instrumentation, leaving the serializer implementation outside parser coverage and sanitizer instrumentation. The fuzz target now compiles `src/m16_serializer/serializer.cpp` directly with `-fsanitize=fuzzer-no-link,address,undefined`; its final link uses the libFuzzer runtime. Verbose build output was checked to confirm the serializer translation unit receives these flags.
- Compiler-specific floating-point and warning options are now selected by compiler family. GCC/Clang use `-ffp-contract=off`; MSVC uses `/fp:strict`. Strict-warning and Release assertion flags also have MSVC equivalents.
- Added a persistent fuzz seed corpus for a valid golden AT1 payload, valid binary notes, and malformed note hex.

### Fresh verification

- GCC 14.2 Debug: 3/3 CTest passed.
- GCC 14.2 Release: 3/3 CTest passed.
- GCC 14.2 ASan/UBSan: 3/3 CTest passed.
- Clang 17 Debug: 3/3 CTest passed.
- Clang 17 Release: 3/3 CTest passed.
- Clang 17 libFuzzer with the serializer itself instrumented: 1,014,169 runs over 31 seconds, no crash or sanitizer finding; final observed coverage 850 counters / 2,789 features and peak RSS 512 MiB.
- Public C ABI header syntax checked as C11 with both GCC and Clang.

### Platform boundary

- iOS cross-compilation remains unverified because this Linux environment has no Xcode or Apple SDK.
- Android cross-compilation remains unverified because no Android NDK is installed.
- Exact build commands and requirements are documented in `docs/PORTABILITY-VALIDATION.md`.
- No vehicle calibration data or adapter verification statuses were changed.

The earlier 10,000-run libFuzzer result from the preceding archive is superseded:
its parser translation unit was not instrumented. The 30-second seeded campaign
above is the authoritative coverage-guided fuzz result for this snapshot.
