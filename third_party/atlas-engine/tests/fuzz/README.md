# Fuzzing

Three layers, all deterministic or reproducible:

1. **CTest, always on:** `atlas_serializer_fuzz` (seeded mutation of share strings, Phase 5), `atlas_catalog_corpus_replay`
   (replays every file in `catalog-corpus/` plus 2,500 seeded mutations per file with the invariants of
   `catalog_invariants.hpp`). Fuzzer findings are kept here as regression inputs, e.g.
   `catalog-corpus/regression-empty-catalog-version.json`.
2. **libFuzzer (Clang):**
   ```sh
   cmake -S . -B build-fuzz -G Ninja -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang \
         -DCMAKE_BUILD_TYPE=RelWithDebInfo -DATLAS_BUILD_LIBFUZZER=ON -DATLAS_BUILD_TESTS=OFF
   cmake --build build-fuzz
   mkdir -p work/ser work/cat && cp corpus/* work/ser/ && cp catalog-corpus/* work/cat/
   build-fuzz/atlas_serializer_libfuzzer work/ser -dict=serializer.dict -max_total_time=300 -rss_limit_mb=2048
   build-fuzz/atlas_catalog_libfuzzer    work/cat -dict=catalog.dict    -max_total_time=300 -max_len=65536
   mkdir -p work/abi && build-fuzz/atlas_abi_libfuzzer work/abi -max_total_time=300 -max_len=4096
   ```
   The targets compile the code under test with ASan+UBSan and check the invariants (serializer: transactional decode and
   canonical round-trip; catalog: JSON⇄ATC2 round-trip, canonical binary, error messages present; ABI: honest exact-size heap
   output buffers for every version-2 struct, so any write beyond the declared `struct_size`, handle leak or crash is caught).
3. Recorded campaigns: `docs/BUILD-VALIDATION-REPORT.md`.
