# Engine C ABI Integration Contract

The app integrates with the independently developed C++17 engine only through the actual, reviewed C ABI.

Before integration, obtain the exact header and ABI version, exported symbols, calling conventions, struct layouts/alignment, ownership and lifetime rules, status codes, string encoding/buffer rules, supported platforms, numeric conventions, and catalog/parameter provenance.

## Prohibitions
- Do not invent function names, signatures, structs, ranges, units, validation rules, formulas, or catalog data.
- Do not duplicate or approximate engine calculations in Swift or Kotlin.
- Do not treat a UI draft as an engine-validated tune.
- Do not claim engine functionality until a real library call has been exercised and tested.

## Current implementation state (source, not yet runtime-certified)

- The app has a local Expo module with Swift/Objective-C++ and Kotlin/JNI adapters calling only documented ABI v2 symbols. Adapter structs set their required `struct_size`; bridge-owned output/error buffers remain on the native stack for the duration of each call; no engine-owned pointer is retained. Android static JNI methods are registered explicitly and their JNI entry points include `JNIEnv*` and `jclass` parameters. Expo asynchronous functions keep calls off the main JavaScript/UI path. The engine documents its ABI as thread-safe/reentrant and as containing its own exception barrier; bridge code also converts host parsing/loading errors into structured results.
- Physical unit conversions occur in `src/units.ts`; the bridge receives SI fields and does not convert Forza tuning sliders. Each saved user-entered vehicle remembers its input unit system. The illustrative sample and legacy/imported records are not eligible for solver calls.
- A host CTest integration executable exercises the linked C ABI, adapter capabilities, fixture evidence, error handling, and the `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` refusal path. Android AAR and iOS XCFramework/app build CI jobs compile native bridges with their real toolchains. A successful compile does not constitute on-device runtime certification.
- Tune exposes two explicit native calls for a user-entered profile with complete physical inputs and an explicit adjustable-aero choice. Verified-range composition passes `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` and today is refused because every range is an unconfirmed fixture. The fixture composer passes flags `0`, shows the engine's evidence string, and does not write those numbers into user-entered fields. The iOS and Android bridges both forward that flag; they do not invent a result when the library refuses. Expo Go does not contain the module.

## Known engine limits and production gate

All three game's eleven tuning ranges are `unconfirmed_fixture`; the engine's strict verified-range flag therefore refuses every game. The fixture-only composer can still be explicitly exercised for integration testing, but it must not be described as a validated tune or production recommendation. The FH5 production catalog has zero records; FH6 and FM2023 catalogs are absent; catalog lookup and Lap Analytics are not exposed in the ABI. The engine audit further flags solver output saturation and unresolved spring/damper scale assumptions, alongside brake-balance and other unsupported calibration assumptions. The UI shows these facts and keeps raw output separate from slider inputs.

Until platform CI passes, source wiring is **not proof of an iOS/Android build**. Until a native development build is run and an end-to-end call is observed, native runtime integration remains unverified. Do not claim Expo Go support, device builds, app-store readiness, verified solver recommendations, or production vehicle coverage.
