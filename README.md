# ATLAS-D.B.P

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance**

ATLAS-D.B.P is being developed as an offline-first Expo / React Native application for iOS and Android. Supported games: Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023).

## Interactive Expo preview

The preview is a phone-oriented, locally interactive product prototype with:

- Garage: vehicle profiles and active vehicle overview.
- Vehicle Build: multiple build configurations per vehicle and selectable installed-upgrade controls.
- Tune: game-specific discipline selection and all nine Forza tuning categories with editable demo values.
- Compare: side-by-side vehicle and build specification review.
- Saved Setups: local tune profiles linked to their originating vehicle and build.
- Lap Analysis: session-type navigation and reserved telemetry/analysis controls.
- Settings: units preference, numerical precision, haptics preference, and local preview reset.
- More: access to supporting workspaces.

The preview persists its demo records locally using AsyncStorage and migrates the previous prototype's vehicle records when possible.

## Prototype label and engine integration status

This remains the original interactive UI prototype. A local Expo module now contains iOS Swift/Objective-C++ and Android Kotlin/JNI bridges to the imported C++17 engine's actual C ABI v2, plus a TypeScript API and a separate fixture-only calculation action in Tune. The module is not available in Expo Go; a custom development build is required. Source integration is not proof of a successful native build or runtime call: check the dedicated CI jobs before relying on those platforms.

The illustrative sample vehicle and migrated profiles are blocked from engine calls. A calculation requires a new profile with explicitly entered physical inputs and explicitly selected adjustable-aero status. The UI displays raw native output separately and does not copy it into game sliders or call it a recommendation. All three games currently report unconfirmed tuning fixtures; FH5's production catalog is empty, FH6/FM2023 catalogs are absent, and the C ABI exposes neither catalog lookup nor Lap Analytics. Engine audit notes identify unresolved spring/damper units, solver saturation, and brake assumptions. These are engineering limitations, not solved by the bridge.

The manual nine-category controls and their values remain the previous demo placeholders; they are not verified slider ranges or a replacement implementation. Compare, telemetry import, and session recording remain prototype-only. Do not recreate engine calculations in JavaScript.

## Run locally

`npm install` then `npx expo start`. Run `npm run test:units` for the SI boundary tests, `npm run typecheck` for TypeScript, and `bash scripts/test-engine-integration.sh` on a host with CMake/C++ tooling for the engine and app C ABI contract tests.

Expo Go can preview JavaScript-only prototype screens with a compatible Expo Go SDK, but cannot load this custom engine module. An ATLAS development build with the native module is required for solver interaction.

## EAS build profiles

`eas build --profile development --platform android`

`eas build --profile development --platform ios`

## Offline architecture

No accounts, networking, telemetry, cloud sync, or remote runtime services are configured. Preview records are stored on-device.

## Preserved native foundations

The previous SwiftUI and Jetpack Compose source trees are preserved under `legacy-native/ios/` and `legacy-native/android/`. They are reference implementations and are not Expo build directories.
