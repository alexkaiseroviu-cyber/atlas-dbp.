# ATLAS-D.B.P

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance**

ATLAS-D.B.P is being developed as an offline-first Expo / React Native application for iOS and Android. Supported games: Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023).

## Interactive Expo application

The app provides local vehicle profiles, build organization, tune-profile storage, comparisons, settings, and reserved lap-analysis navigation. It starts with an empty garage: no sample vehicle, specifications, PI, build, or tuning values are inserted. Vehicle physical inputs are explicitly user-entered. Upgrade compatibility, discipline applicability, and Forza slider ranges remain unverified; prototype selectors are not treated as evidence and cannot authorize tuning requests. Physical unit conversion uses the single `src/units.ts` boundary; game slider units are not converted.

Application records use versioned AsyncStorage (`version: 3`). Restore reads the existing `atlas.preview.v2` and `atlas.mockup.v1` keys; migration leaves the source key intact. Corrupt or structurally partial data is reported, not silently replaced, and automatic writes are held back to preserve the source until the user explicitly clears local data. There is no networking, account, telemetry, or remote service.

## Prototype label and engine integration status

This remains the existing interactive Expo application. A local Expo module contains iOS Swift/Objective-C++ and Android Kotlin/JNI bridges to the imported C++17 engine's C ABI v2, plus a TypeScript API. The module is not available in Expo Go; a custom development build is required. Source integration is not proof of a successful native build or runtime call: check the dedicated CI jobs before relying on those platforms.

User-entered physical profiles are not sufficient by themselves to authorize solver use. Central validation requires complete compatible data, and production requests are blocked unless engine catalog evidence and tuning ranges are verified and the selected discipline is evidence-backed. The current game-specific disciplines and upgrade controls are unverified prototype labels, so requests remain blocked. The native wrapper retains its existing interface and error semantics. No engine output is presented as a production solution while fixture status is reported. The C ABI does not expose Lap Analytics. Engine audit notes identify unresolved spring/damper units, solver saturation, and brake assumptions. These are engineering limitations, not solved by the bridge.

The nine tuning categories are display-only pending verified slider units and ranges. Compare remains descriptive only; telemetry import, session recording, and lap analytics are not implemented. Do not recreate engine calculations in JavaScript.

## Run locally

`npm ci` then `npx expo start`. Run `npm run typecheck`, `npm run test:units`, `node --experimental-strip-types --experimental-transform-types src/domain.test.ts`, `npm run test:autolinking`, and `bash scripts/test-engine-integration.sh` on a host with CMake/C++ tooling for the engine and app C ABI contract tests.

Expo Go can preview JavaScript-only prototype screens with a compatible Expo Go SDK, but cannot load this custom engine module. An ATLAS development build with the native module is required for solver interaction.

## EAS build profiles

`eas build --profile development --platform android`

`eas build --profile development --platform ios`

## Offline architecture

No accounts, networking, telemetry, cloud sync, or remote runtime services are configured. Preview records are stored on-device.

## Preserved native foundations

The previous SwiftUI and Jetpack Compose source trees are preserved under `legacy-native/ios/` and `legacy-native/android/`. They are reference implementations and are not Expo build directories.
