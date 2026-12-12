# ATLAS-D.B.P

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance**

ATLAS-D.B.P is being developed as an offline-first Expo / React Native application for iOS and Android. Supported games: Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023).

## Application

Offline workstation for Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023). Persistent areas: Garage, Tune, Compare, Setups, Lap Analysis, and Settings. Vehicle Build is opened from Garage and Tune. The garage starts empty. Specifications, parts, and tuning numbers are user-entered. There is no bundled vehicle catalog and no official slider-range table.

Physical unit conversion is only in `src/units.ts`. Workspace files use `atlas-dbp.workspace` schema 3 (`docs/WORKSPACE-FORMAT.md`), stored at `atlas.preview.v2`. Legacy `atlas.mockup.v1` is read and left in place. Corrupt data is reported and is not replaced with sample records.

The local Expo module bridges Swift/Objective-C++ and Kotlin/JNI to the C++17 engine C ABI v3. Verified-range composition passes `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` and is refused while ranges remain unconfirmed fixtures. Phase 5 Tuning Intelligence (`atlas_recommend_tune`) is the primary Tune analysis path: physical SI domain analysis with evidence-gated game-slider states; it never invents verified Forza ranges. Provisional fixture calculators and the legacy Grip-Street fixture composer remain available behind an explicit “unconfirmed tools” disclosure and are not written into user-entered fields. Expo Go does not load the module. Live lap telemetry parsing is owned by a separate agent (`docs/LAP-ANALYTICS-BOUNDARY.md`); Lap Analysis does not draw stand-in traces. Legacy gearing/aero calibration constants remain unsupported; extended gearing analysis reports kinematics with that limitation labeled.

## Run locally

`npm ci` then `npx expo start`. On an iPhone, open the project in Expo Go only for the JavaScript interface. The engine module requires a development build (`eas build --profile development --platform ios`), which needs an Apple team this environment cannot provide.

`npm test` runs the unit, domain, persistence, workspace, catalog, intelligence, and interface regression checks. `npm run test:autolinking` checks native module discovery. `npm run test:engine` compiles and runs the C++17 engine and the app C ABI contract when CMake is installed. `npm run export:ios` and `npm run export:android` validate JavaScript bundles; they do not compile or install a native app. See `docs/PHASE-5-TUNING-ENGINE.md` for the Tuning Intelligence contract.

## EAS build profiles

`eas build --profile development --platform android`

`eas build --profile development --platform ios`

## Legal drafts

`docs/legal/` holds the privacy policy, terms of use, trademark notice, third-party notices, and store checklist. Settings shows the same policy text offline. Placeholders marked `[OWNER TO FILL: …]` are unset on purpose. The repository has no root `LICENSE` file.

## Offline architecture

No accounts, networking, telemetry collection, cloud sync, or remote runtime services are configured. Workspace records stay on the device.

## Preserved native foundations

The previous SwiftUI and Jetpack Compose source trees are preserved under `legacy-native/ios/` and `legacy-native/android/`. They are reference implementations and are not Expo build directories.
