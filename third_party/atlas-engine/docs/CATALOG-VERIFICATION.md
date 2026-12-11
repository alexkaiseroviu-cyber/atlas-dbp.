# Catalog verification

## Current state

The production FH5 source remains an explicit evidence gate with **0 production vehicle records**. The parser now accepts vehicle records and source references, but the repository fixture is test-only and is not counted as production data.

The official FH5 list reports 902 cars and supplies row-level IDs and categories. GamesRadar independently reports the same 902 total and manufacturer/model identities. KudosPrime reports 903 database models and explains that it counts unique models differently. This discrepancy is recorded in `data/catalog-src/fh5/evidence-sources.json`; production ingestion is blocked until a row-level crosswalk reconciles the counts.

The reproducible audit in `data/catalog-src/fh5/crosswalk-audit.json` parsed 902 official rows with 902 unique IDs. The captured GamesRadar section contains 958 bullets but only 901 unique normalized names because 57 entries are duplicated. After simple lexical normalization, 22 official names and 21 independent names remain unmatched. These are variant mappings, not permission to merge records automatically.

A production record must have a stable ID, make, model, and category plus at least two independent source references. The parser rejects missing sources, fewer than two sources, and repeated source names or URLs. Engineering fields are preserved as raw values and may explicitly contain `UNKNOWN`; no solver is allowed to treat an unknown field as a numeric estimate.

FH6 and FM 2023 remain unpopulated. Their snapshot dates and patch levels are `UNKNOWN` until the applicable roster and field-level evidence are recorded.

## Remaining blockers

Remove the duplicated independent-source block, reconcile the 902-versus-903 counting difference, manually map legitimate naming variants, normalize the verified FH5 roster, attach two independent sources per identity, and record field-level provenance. Phase 2 remains gated until this is complete.

---
**Audit note (0.6.0-phase5-audit).** The numbers in this document were taken as reported and were *not* re-verified
against the live official sources in the audit. What changed in the code: the two-independent-source evidence gate is now
enforced on **every** load path (`load_json`, `load_binary`, `write_binary`); previously `load_binary` skipped it. The
JSON parser is now genuinely strict (it previously accepted malformed values despite being described as strict).
