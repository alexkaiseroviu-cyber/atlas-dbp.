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

## Preview limitations

This is an interactive UI prototype, not a working tuning calculator. Vehicle catalog entries and upgrade options are illustrative. Tune values are editable placeholders, not validated Forza slider ranges or solver recommendations. Performance comparison, telemetry import, session recording, and engineering calculations are not connected. The C++17 engine remains the authoritative calculation layer and must be integrated through its documented native C ABI. Do not recreate engine calculations in JavaScript.

## Run locally

`npm install` then `npx expo start`.

Expo Go can preview the JavaScript-only interface with a compatible Expo Go SDK. A development build will be required for future custom native modules, including the C++ engine bridge.

## EAS build profiles

`eas build --profile development --platform android`

`eas build --profile development --platform ios`

## Offline architecture

No accounts, networking, telemetry, cloud sync, or remote runtime services are configured. Preview records are stored on-device.

## Preserved native foundations

The previous SwiftUI and Jetpack Compose source trees are preserved under `legacy-native/ios/` and `legacy-native/android/`. They are reference implementations and are not Expo build directories.
