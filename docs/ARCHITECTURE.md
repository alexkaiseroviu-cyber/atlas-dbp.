# Application Architecture

## Platform strategy
- iOS: SwiftUI with native navigation, accessibility, and system appearance.
- Android: Kotlin and Jetpack Compose.
- Engine: independently developed C++17 static library exposed through its documented C ABI.

The platform projects share product behavior and design decisions, not a cross-platform UI runtime.

## Feature boundaries
1. **Garage** — local vehicle and profile organization. Vehicle facts must come from verified bundled catalog data; do not fabricate entries.
2. **Tune** — setup editing and presentation. Parameter definitions, ranges, validation, and calculations must come from the real engine contract.
3. **Compare** — side-by-side stored setup comparison. A changed value is not inherently an improvement.
4. **Setups** — local lifecycle, revisions, notes, tags, duplicate, rename, restore, and export.
5. **Lap Analysis** — local session and lap records. Conclusions require valid measured lap data; lower lap time is an improvement.
6. **Settings** — appearance, units, precision, accessibility, and local backup/restore.

## Data and persistence
All user-owned data is local. Persistence must be versioned and tested across process restarts. Imports must be validated before mutation. Restore must not partially overwrite valid data after failed validation.

## Engine integration
The adapter is a narrow boundary and must not reimplement engine logic. Calculation authority is the C++17 static library exposed through the documented C ABI (currently v3). Hosts check `atlas_engine_abi_version()` before calling versioned entry points. When the native module is unavailable (for example Expo Go), the UI returns a typed unavailable state instead of inventing results.

Phase 5 adds `atlas_recommend_tune` and `atlas_gearing_analyze`. Domain analyzers produce physical SI findings and evidence-gated game-slider states. Verified Forza ranges remain absent; the pipeline reports `physical_only` / `evidence_insufficient` rather than fabricating slider values. The TypeScript host validates native responses exhaustively (status/success agreement, enum codes, finite numbers, duplicate parameter ids, proposed-vs-availability consistency), maps organization labels through an explicit discipline table (never silent circuit fallback), classifies results (`physical_analysis_only` vs verified game recommendations; partial status alone is insufficient), and persists versioned `intelligenceSnapshot` provenance without overwriting typed setup fields.

Vehicle catalog persistence uses an explicit restore lifecycle (`loading` → `ready`/`empty`, or `invalid`/`unsupported`/`failed` with preserved raw payload). Persistence is enabled only after a successful restore resolution so a failed parse cannot overwrite the original stored catalog with an empty document.

Tune prioritizes Phase 5 physical intelligence and manual entry. Provisional fixture calculators, chassis-balance rig visuals, and native fixture composition remain available but are demoted behind an explicit “unconfirmed tools” disclosure while verified Forza ranges are absent.

Lap Analysis is an integration seam only: measured telemetry belongs to a separate parser agent (`docs/LAP-ANALYTICS-BOUNDARY.md`). ATLAS keeps empty channel surfaces, user-entered lap notes, and offline Dash inspect without inventing live telemetry.

## Visual system
- Base surfaces: obsidian black and graphite.
- Text/instrumentation: white and titanium/silver.
- Semantic statuses: red negative, green positive, orange warning, neutral gray.
- Pair status colors with text, shape, or iconography.
- Dense technical data uses high-legibility solid surfaces; translucency is reserved for navigation and transient controls.
- SF system typography on iOS; Roboto on Android; monospaced engineering values.
- Dark, light, and system appearance.

## Current scope
The shipping client is the Expo application: six persistent destinations, a vehicle-build workspace, local versioned storage, Phase 4 catalog import/browse, and the C ABI v3 native module with the Tuning Intelligence pipeline on the Tune screen. Catalog records and verified game ranges are still empty/missing. Lap-telemetry parsing remains a separate effort.
