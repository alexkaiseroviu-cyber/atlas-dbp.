# ATLAS-D.B.P Engine Source Manifest

## Import identity

- Package: `ATLAS-D.B.P Engine`
- Engine version: `0.7.0-adapters-abi2`
- Source commit: `4d4aceba98d9cdad525aa187407eda03a3e91472`
- Source Git tree: `79fc3ec984eab9cdbba06edb8a773d3cbbdba35c`
- Public ABI: C ABI v2 (`include/atlas_engine.h`)
- Language: C++17 implementation; C11-compatible public header
- Build product: one static library (`atlas_engine`)
- Import policy: engine source files are copied unchanged; the upstream `.git` directory is intentionally excluded from the application repository.

## Verified import bundle

- Supplied filename: `ATLAS-DBP-engine-provenance-import(1).zip`
- SHA-256: `455de45afcea65cfff19ac561d9fc94f769498a50252b4d07827c73e257a99c5`
- Size: 192648 bytes
- Retained artifact: `docs/engine/source/ATLAS-DBP-engine-provenance-import(1).zip`
- ZIP integrity: verified; all archive entries passed `unzip -t`.
- Upstream source commit/tree: `4d4aceba98d9cdad525aa187407eda03a3e91472` / `79fc3ec984eab9cdbba06edb8a773d3cbbdba35c`

## Upstream package provenance

The fields below describe the engine archive metadata recorded in the supplied provenance bundle; they do not identify the supplied bundle whose SHA-256 is recorded above.

- Original uploaded filename: `ATLAS-DBP-engine-final-1(1).zip`
- Original archive SHA-256: `19f74beb42e76e68924caaa69379e79355d6b1a722b0464ea74ab74a3b0e5221`
- Original archive size: 752166 bytes
- Verified upstream tracked files: 187
- Verified source-file mismatches against the embedded Git commit: 0
- Upstream commit author: `ATLAS engine audit <noreply@invalid>`
- Upstream commit date: `2026-12-09T12:53:06Z`
- Upstream commit subject: `docs: regenerate change summary`

The archive SHA-256 identifies the exact uploaded ZIP. The source commit and tree identify the source snapshot. The source files were compared byte-for-byte against every tracked path in the embedded Git commit before packaging this import bundle.

## Import location

- Engine source: `third_party/atlas-engine/`
- This manifest: `docs/engine/ENGINE-SOURCE-MANIFEST.md`

## Build and verification

- CMake project: `third_party/atlas-engine/CMakeLists.txt`
- C++ standard: C++17
- Deterministic floating-point setting: `-ffp-contract=off` (MSVC uses `/fp:strict`)
- Strict warning mode: `ATLAS_STRICT_WARNINGS=ON`
- Upstream source documentation records host verification with GCC 14.2.0 and CMake (not re-run in this sandbox):
  - Release configure/build: passed
  - Strict warnings-as-errors: passed
  - CTest: 16/16 passed
  - C11 ABI smoke test: passed as part of CTest
- Native iOS/Xcode and Android NDK builds: not performed or claimed.

## Integration boundary and known limitations

The engine is imported as an unchanged third-party source dependency and connected to the app through Expo native module source. This manifest does not certify the iOS or Android native builds; run the dedicated platform CI jobs. Do not modify solver implementation without its maintainer's authorization.

The package reports itself as an engineering foundation, not a shippable product. Its vehicle catalog and game-specific tuning evidence remain incomplete/unverified; supported operations and limitations must be read from the source documentation and public ABI. Lap Analytics is not included in this package.

## Reverification

From the application repository root:

```sh
sha256sum 'docs/engine/source/ATLAS-DBP-engine-provenance-import(1).zip'
unzip -t 'docs/engine/source/ATLAS-DBP-engine-provenance-import(1).zip'
```

The original uploaded ZIP should be retained as the provenance artifact. The upstream `.git` directory is excluded from `third_party/atlas-engine/` to avoid nesting an unrelated Git repository inside the app repository.
