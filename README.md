# ATLAS-D.B.P

**Advanced Tuning & Lap Analytics System — Division of Bespoke Performance**

ATLAS is being migrated to an Expo / React Native application targeting iOS and Android. Supported games: Forza Horizon 5, Forza Horizon 6, and Forza Motorsport (2023).

## Expo implementation

- Six destinations: Garage, Tune, Compare, Setups, Lap Analysis, Settings.
- Local vehicle profile and setup-record persistence using AsyncStorage.
- Local appearance, unit, precision, and haptic preference controls.
- Tune and Lap Analysis remain unavailable until the real C++17 engine is integrated.
- Compare displays setup metadata only; it does not compare tuning parameters or performance.
- Offline-first: no accounts, networking, telemetry, cloud sync, or remote services are configured.

## Run

`npm install` then `npx expo start`.

Expo Go can preview the current JavaScript-only interface with a compatible Expo Go SDK. Use an Expo development build for custom native modules, including the future C++ engine bridge.

## EAS build profiles

`eas build --profile development --platform android`

`eas build --profile development --platform ios`

## Native engine boundary

The C++17 engine remains the authoritative calculation layer. Integrate it through its documented native module / C ABI for both platforms. Do not recreate or approximate engine calculations in JavaScript. Until integration is verified, engine-dependent features remain disabled.

## Preserved native foundations

The previous SwiftUI and Jetpack Compose source trees are preserved under `legacy-native/ios/` and `legacy-native/android/`. They are retained as reference implementations and are not Expo build directories. Expo will generate its own native iOS and Android projects during prebuild / EAS Build.
