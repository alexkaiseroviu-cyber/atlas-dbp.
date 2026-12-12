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
The adapter is a narrow boundary and must not reimplement engine logic. Until the C ABI is delivered and reviewed, engine-dependent operations return a typed unavailable state and the UI communicates that state honestly.

## Visual system
- Base surfaces: obsidian black and graphite.
- Text/instrumentation: white and titanium/silver.
- Semantic statuses: red negative, green positive, orange warning, neutral gray.
- Pair status colors with text, shape, or iconography.
- Dense technical data uses high-legibility solid surfaces; translucency is reserved for navigation and transient controls.
- SF system typography on iOS; Roboto on Android; monospaced engineering values.
- Dark, light, and system appearance.

## Current scope
The shipping client is the Expo application: six persistent destinations, a vehicle-build workspace, local versioned storage, and the C ABI v2 native module. The SwiftUI and Compose trees under `legacy-native/` remain reference implementations. Catalog lookup and lap-telemetry parsing are not available; the interface says so instead of substituting sample data.
