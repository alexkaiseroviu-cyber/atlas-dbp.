# Build validation report

All numbers below were produced by actually running the commands in this environment; nothing is carried over from the
historical Phase 1-5 log.

## Environment
Ubuntu 24.04.5 LTS, kernel 6.18.44, x86-64 (Intel Xeon @ 2.30 GHz, 1 vCPU). GCC 13.3.0; Ubuntu Clang 18.1.3; libc++ 18.1.3;
CMake 4.5.1; Ninja 1.13.2; Python 3.12.3. Cross: `aarch64-linux-gnu-g++` / `arm-linux-gnueabihf-g++` /
`s390x-linux-gnu-g++` 13.3.0 with qemu-user 8.2.2. (The handoff documents mention GCC 14.2 / Clang 17; those were not
available and were not assumed.)

## Matrix (`scripts/validate.sh all`, final commit)
Each row: configure + build with strict warnings (`-Wall -Wextra -Werror`) + `ctest -V`; **16/16 CTest tests and 0 failures in
every row** (530,964 assertion checks; the two libc++ rows run 530,796 because libc++'s larger short-string buffer means fewer
heap allocations and therefore fewer injection points in the allocation-failure test; no other suite differs).

| Configuration | CTest | Checks | Failures |
|---|---:|---:|---:|
| GCC 13.3 Debug | 16/16 | 530,964 | 0 |
| GCC 13.3 Release | 16/16 | 530,964 | 0 |
| GCC 13.3 Release `-march=haswell` (FMA instructions available) | 16/16 | 530,964 | 0 |
| GCC 13.3 Debug + ASan + UBSan (`-fno-sanitize-recover=all`) | 16/16 | 530,964 | 0 |
| Clang 18 Debug | 16/16 | 530,964 | 0 |
| Clang 18 Release | 16/16 | 530,964 | 0 |
| Clang 18 Debug + ASan + UBSan | 16/16 | 530,964 | 0 |
| Clang 18 + libc++ Release | 16/16 | 530,796 | 0 |
| Clang 18 + libc++ Debug + ASan + UBSan | 16/16 | 530,796 | 0 |
| aarch64 Linux (cross GCC, qemu-user) Release | 16/16 | 530,964 | 0 |
| armhf 32-bit Linux (cross GCC, VFPv4, qemu-user) Release | 16/16 | 530,964 | 0 |
| s390x big-endian Linux (cross GCC, qemu-user) Release | 16/16 | 530,964 | 0 |

Per-suite checks (GCC Release): `math_reference_tests` 428,779; `serializer_tests` 47,425; `compose_validation_tests` 43,825;
`abi_v2_tests` 10,029; `alloc_failure_abi_test` 293; `adapter_tests` 260; `catalog_robustness_tests` 222; `abi_tests` 102;
`catalog_deep_nesting` 19; `catalog_replay` 6 (+ 10,005 corpus/mutation executions); `determinism_tests` 4 (sum 530,964).
The Phase 5 tests (`atlas_engine_tests`, `atlas_serializer_round_trip`, `atlas_serializer_fuzz`), `atlas_c_abi_smoke` and
`atlas_no_libm_transcendentals` are assert/exit-code based and report pass/fail only. The 16 CTest entries: those 3 +
the 11 suites above (the deep-nesting run is a separate entry of `catalog_robustness_tests`) + `atlas_c_abi_smoke` +
`atlas_no_libm_transcendentals`.

Exact commands: `scripts/validate.sh all` (see the script for each configuration's CMake flags). Example:
```sh
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build build && ctest --test-dir build -V
cmake -S . -B build-a64 -G Ninja -DCMAKE_TOOLCHAIN_FILE=$PWD/cmake/toolchains/aarch64-linux-gnu-qemu.cmake \
      -DATLAS_BUILD_TESTS=ON -DCMAKE_BUILD_TYPE=Release     # runs under qemu-aarch64 via CMAKE_CROSSCOMPILING_EMULATOR
```

## Sanitizers
ASan + UBSan on GCC and Clang (libstdc++ and libc++), abort-on-error: all 14 tests clean. Includes the exact-size heap
buffers used to detect the P0-1 over-read, the allocation-failure injector and the 200,000-deep nesting inputs.
No MSan/TSan run (no threads; MSan needs an instrumented libc++).

## Fuzzing (Clang 18 libFuzzer + ASan + UBSan; the code under test is compiled into the fuzzer)
| Target | Executions | Time | Coverage | Result |
|---|---:|---:|---|---|
| `atlas_serializer_libfuzzer` (decode; transactional + canonical round-trip invariants) | 11,037,879 | 101 s | 321 edges / 1,021 features | no crash |
| `atlas_catalog_libfuzzer` (JSON + ATC2; round-trip invariants), 1st run | ~355,000 | ~2 s | — | **crash: invariant violated → P1-6**, fixed |
| `atlas_catalog_libfuzzer`, after the fix | 14,555,363 | 151 s | 926 edges / 2,665 features | no crash |
| `atlas_abi_libfuzzer` (v2 C ABI with fuzz-chosen args and exact-size heap output buffers; ASan + LeakSanitizer) | 15,778,206 | 101 s | 777 edges / 1,755 features | no crash, no overflow, no leak |

Regression inputs are kept in `tests/fuzz/catalog-corpus/` and replayed (with 2,500 seeded mutations each) by the CTest
`atlas_catalog_corpus_replay`, which aborts on the pre-fix source. The campaigns are bounded; they do not prove absence of bugs.

## Cross-platform determinism
`atlas_determinism_tests` hashes 310,645 solver/serializer output values; `fnv1a64:6b7f7b7cb83f85ff` matched on every row
of the matrix above (all optimisation levels, FMA-capable `-march=haswell`, libstdc++/libc++, aarch64, armhf, big-endian
s390x). Detector results: GCC aarch64 *without* `-ffp-contract=off` contracts (`fp_contraction_disabled() == 0`), with it
`1`; GCC/Clang x86-64 with `-mfma -ffp-contract=fast` contract; `-mfpmath=387` and `-ffast-math` fail to compile.

## Benchmarks (GCC Release, 1 vCPU, best of 7; `atlas_bench`, fixed PRNG inputs)
compose 337 ns (C++) / 359 ns (C ABI); gearing 532 ns; share-string encode 3.1 µs, decode 1.1 µs (466-byte string);
catalog load 0.44 ms / 5.7 ms / 79.8 ms for 1,000 / 10,000 / 100,000 synthetic vehicles (14.96 MB); embedded catalog 0
vehicles. Run-to-run variation on this shared 1-vCPU machine is roughly ±10%. No benchmark justified an optimisation; the one
measured problem (quadratic duplicate detection) was a worst-case-input defect and is fixed.

## Not covered
MSVC, Apple Clang/libc++, Android NDK/bionic, real arm64 hardware (qemu-user emulates the ISA with softfloat-accurate
IEEE semantics, but is not a device), Windows/macOS, and any run of the iOS/Android toolchain. See
`docs/PORTABILITY-VALIDATION.md`.
