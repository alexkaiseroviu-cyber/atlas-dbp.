# Vehicle and tuning-range data status

Nothing in this repository is verified production vehicle data. Statuses are explicit so no fixture can be mistaken for
evidence.

| Item | Status | Detail |
|---|---|---|
| FH5 production vehicle catalog | **Missing** | `data/catalog-src/fh5/catalog.json` has `vehicles: []`; embedded count is 0 (`atlas_engine_catalog_count() == 0`). The evidence gate (two independent sources per vehicle, now enforced on every load path) blocks ingestion. |
| FH5 roster identity audit | **Unverified (not re-checked in this audit)** | `data/catalog-src/fh5/crosswalk-audit.json` reports 902 official rows, 958 independent bullets / 901 unique, 22 vs 21 unmatched variants, and a 902-vs-903 count disagreement. These figures were taken as reported. |
| FH6 vehicle catalog | **Missing** | no snapshot, patch level `UNKNOWN`. |
| FM2023 vehicle catalog | **Missing** | no snapshot, patch level `UNKNOWN`. |
| FH5 Grip-Street tuning ranges | **Test fixture** (`unconfirmed_fixture_only`) | `data/adapters/fh5/grip-street-ranges.json` = `fh5_grip_street_ranges()`; equality enforced by test. Surfaced to hosts via `atlas_phase2_range_evidence_status()`. |
| FH6 tuning ranges | **Test fixture / unverified** | identical numbers to FH5 purely as a fixture; no evidence these match FH6. |
| FM2023 tuning ranges | **Test fixture / unverified** | identical numbers to FH5 purely as a fixture; no evidence these match FM2023. |
| Solver calibration constants | **Unsupported heuristics** | inventoried in `docs/DERIVATIONS.md`. |
| `tests/fixtures/catalog-valid.json`, `tests/fuzz/catalog-corpus/*`, benchmark catalogs | **Test fixtures / synthetic** | never embedded; the benchmark's synthetic catalogs exist only to measure loader scaling. |

Per-field evidence is now explicit in code and in `data/adapters/<game>/grip-street-ranges.json` (`field_evidence`), and is
reported through `atlas_adapter_get_info`: all 11 tuning ranges of FH5, FH6 and FM2023 are `unconfirmed_fixture`; each game's
catalog evidence is `missing`. `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` refuses to compose unless every range of the game is
`verified`, so a production host can enforce the rule mechanically.

Required before any production claim: capture each game's tuning-page ranges with recorded evidence, populate per-game
catalogs from two independent sources per vehicle, and record each field's evidence as `verified` only with captured proof. Note that fixtures for the three games are numerically
identical; no assumption of cross-game equality is made or implied.
