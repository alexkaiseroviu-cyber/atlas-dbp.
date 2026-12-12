# ATLAS-D.B.P engine — audit and hardening, final report (index)

Version `0.8.0-tuning-intelligence-abi3`. Read in this order:

1. `docs/AUDIT-REPORT.md` — A. findings (P0-P3), root causes, fixes, open decisions
2. `CHANGELOG.md` — I. every behavioural change, breaking changes, migration
3. `docs/BUILD-VALIDATION-REPORT.md` — D. toolchains, commands, test counts, sanitizers, fuzzing, benchmarks
4. `docs/PORTABILITY-VALIDATION.md` — E. verified vs blocked platforms
5. `docs/VEHICLE-DATA-STATUS.md` — F. verified / unverified / fixture / missing data
6. `README.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/SERIALIZATION.md`, `docs/DERIVATIONS.md` — G. documentation
7. `docs/CHANGE-SUMMARY.md` — changed/added/removed files relative to the handoff archive

Headline: 12 build configurations pass 16/16 CTest tests (~531,000 checks, 0 failures) including ASan/UBSan, libc++,
aarch64, 32-bit ARM and big-endian s390x; the solver determinism digest is bit-identical across all of them. ABI v2 (adapters,
evidence, gearing, aero, share strings) is implemented, tested and fuzzed. Native iOS and
Android builds are blocked (no Apple SDK / NDK reachable) and were **not** run. Production vehicle data does not exist yet,
and the tuning solver's outputs are not yet meaningful for real cars (see open findings P1-7, P1-9, P1-12 to P1-14).
