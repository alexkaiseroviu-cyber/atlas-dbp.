# ATLAS-D.B.P

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance**

Native mobile application for Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023), targeting iOS and Android.

## Status
This clean foundation adds native platform entry points, six navigation destinations, and initial visual tokens. It does not yet include a production tuning engine, verified vehicle catalog, lap-data ingestion, or engine-backed calculations.

## Platforms
- `ios/`: SwiftUI application.
- `android/`: Kotlin and Jetpack Compose application.
- `docs/`: architecture, engine boundary, and quality gates.

## Product constraints
- Fully offline: no accounts, network dependency, telemetry, cloud sync, or remote services.
- Native iOS and Android interfaces.
- Separate C++17 static library with a small C ABI.
- Integrate only against the actual documented engine ABI. Never invent calculations, catalog facts, ranges, units, or validation.
- Local user data must persist across process restarts.
- Preserve numeric precision internally.
- Obsidian, graphite, white, and titanium visual language. No gold-family colors.

Engine-dependent features must remain explicitly unavailable until the real engine is integrated. A visible screen is not proof that its feature is implemented.

See [Architecture](docs/ARCHITECTURE.md), [Engine C ABI contract](docs/ENGINE_C_ABI_CONTRACT.md), and [Quality gates](docs/QUALITY_GATES.md).
