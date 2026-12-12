# ATLAS-D.B.P workspace file

Format id: `atlas-dbp.workspace`  
Schema version: `3`  
On-device key: `atlas.preview.v2`  
Legacy key, read and left in place: `atlas.mockup.v1`

The file is JSON. Import rejects the file before any on-device record changes when the root is not an object, `version` is not `3`, `format` is present but not `atlas-dbp.workspace`, vehicles or tunes are not arrays, an id is blank, setup `values` are not maps of finite numbers or null, preferences are not an object, or a session is not `user_entered`. The error text names the failed check. A valid file still asks before replacing the workspace. There is no network transfer.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `format` | on export | `atlas-dbp.workspace` |
| `version` | yes | `3` |
| `vehicles` | yes | array of vehicle profiles |
| `tunes` | yes | array of setup records |
| `sessions` | no | array of user-entered lap notes; absent means none |
| `preferences` | no | units, precision, default game, motion |
| `selectedVehicleId` | no | active vehicle id, or null |
| `recovery` | no | export writes `[]` |

## Vehicle

Identity (`make`, `model`) is required by the editor. Other specifications may be blank. `physicalInputSource` is `user-entered` when the profile was typed in ATLAS. `physicalInputUnits` is `Metric` or `Imperial` and is the unit system of the stored physical numbers. `game` is one of Forza Horizon 5, Forza Horizon 6, or Forza Motorsport (2023). `builds` is an array of `{ id, name, upgrades, updatedAt }`. `upgrades` maps a category name to a list of part notes. Categories are a local checklist, not an official catalog. Older exports used `ENGINE & POWER`, `PLATFORM & HANDLING`, `DRIVETRAIN`, `TIRES & RIMS`, and `AERO & APPEARANCE`; import maps those into Engine, Drivetrain, Tires, Platform and handling, Suspension, Brakes, and Aero and appearance without dropping custom notes.

## Setup (`tunes[]`)

`id`, `vehicleId`, and `values` are required and ids must be non-blank. `values` maps a tuning category to an array of finite numbers or null. Any other value shape is rejected.

`evidence` is one of:
- `user_entered` — typed setup fields
- `engine_verified` — verified native compose / verified game recommendation
- `physical_analysis` — Phase 5 intelligence snapshot that is physical SI analysis, not a verified Forza recommendation

### Intelligence snapshot schema (v1)

`intelligenceSnapshot` (optional on setups) stores engine provenance: vehicle/build/game ids, discipline label + engine id, engine/ABI versions, calculation timestamp, status, classification (+ optional `classificationReason`), rangesVerified, physicalAnalysisComplete, summary, warnings, assumptions (including optional-input provenance), and per-parameter current/proposed/evidence/confidence/availability fields. Unknown or malformed snapshots are rejected by `normalizeIntelligenceSnapshot` without discarding the rest of a valid setup during migration.

`engineValues`, when present, is a separate numeric map from the native engine and is not mixed into `values`.

`intelligenceSnapshot`, when present, is a versioned Phase 5 provenance object (`schemaVersion: 1`) carrying game, vehicle/build ids, discipline label + engine discipline id, engine/ABI versions, calculation timestamp, classification/status, assumptions, warnings, and per-parameter evidence/confidence/availability/units. Legacy setups without this field remain valid.

`revisions` is an array of `{ id, savedAt, name, notes, values, reason }` with `reason` of `created`, `edited`, or `restored`. Restoring a revision appends the current typed-values snapshot and does not delete history. Revision history tracks typed `values` only; engine provenance lives on the setup record.

## Session (`sessions[]`)

Every session has `source: "user_entered"`. `laps` are `{ id, timeText }`. These are notes the user typed. They are not telemetry and they are not parser output. A session with any other `source` is rejected on import.

## What this file is not

It does not contain a vehicle catalog, official slider ranges, simulated telemetry, or a claim that a part was installed in a game.
