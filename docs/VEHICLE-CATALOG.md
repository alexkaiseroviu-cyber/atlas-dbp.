# ATLAS-D.B.P Vehicle Catalog

## Status

The schema, field-evidence model, deterministic IDs, offline search/filter API, garage-reference boundary, and atomic import validation are implemented. Embedded production catalogs are intentionally empty until game-specific records are supported by admissible sources and redistribution rights.

| Game | Embedded production records | Status |
|---|---:|---|
| Forza Horizon 5 | 0 | Missing; no verified production records embedded |
| Forza Horizon 6 | 0 | Missing; no verified production records embedded |
| Forza Motorsport (2023) | 0 | Missing; no verified production records embedded |

An empty catalog is intentional and must not be presented as complete coverage.

## Schema and evidence

Each game has independent records. Every field uses a typed value, explicit status, source IDs, confidence, and optional limitation. Missing values are null, never zero. Stable IDs include game, normalized manufacturer, model, and model year.

Supported statuses: VERIFIED, PARTIALLY_VERIFIED, UNVERIFIED, CONFLICTED, MISSING. A verified field must reference a known source. Source records include publisher, source type, license statement, retrieval date, and optional attribution/URI.

## Import

The importer validates a batch before committing. Invalid records, source-ID conflicts, duplicate identity candidates, or conflicted records prevent mutation. Duplicate candidates are reported for manual resolution and are never automatically merged.

The report includes accepted/rejected counts, duplicate candidates, conflicts, missing fields, review-required indices, and validation issues.

## Offline and garage boundary

Catalog records are source data. Garage references are separate user-owned records with their own IDs, custom names, build/tune associations, and notes. Garage edits must not mutate catalog records. No remote API, database, runtime network access, telemetry, or cloud sync is required.

## Licensing

Public availability does not imply redistribution rights. Record the actual license/permission and attribution requirements. If terms prohibit embedding, do not copy protected data; document the limitation and allow user-supplied data where appropriate.

## Remaining Phase 4 work

- Populate each game only with independently verified and legally redistributable records.
- Add conflict-resolution workflow and catalog browsing UI integration.
- Integrate catalog-backed selection with Garage without changing user-owned vehicle persistence.
- Add realistic large-catalog performance tests and physical iOS/Android validation.
