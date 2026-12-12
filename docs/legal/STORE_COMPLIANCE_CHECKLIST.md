# Store compliance checklist — ATLAS-D.B.P

Draft date 12 December 2026. This is an engineering checklist for the account owner and for qualified counsel. Completing the rows in this file does not submit an app, does not create a privacy-policy URL, and is not legal advice.

The app at this commit is offline-only: no account, no analytics, no cloud sync, and no runtime network call. Local records use AsyncStorage. Backup files are `atlas-dbp.workspace` JSON that the user copies. See `PRIVACY_POLICY.md` and `TERMS_OF_USE.md`.

## Root license

This repository has **no root `LICENSE` file**. Do not treat the app, the Expo module, or the C++17 engine as open source. Direct third-party packages keep their own licenses (`THIRD_PARTY_NOTICES.md`).

Before a commercial store listing, the owner needs to decide and record one of these:

- Proprietary distribution: all rights reserved, with the EULA in `TERMS_OF_USE.md` as the user license once the placeholders are filled and counsel has reviewed it. A root `LICENSE` file is still optional for a proprietary app, but the store listing and the EULA must name the rights holder.
- An open-source license: only if the owner chooses one on purpose and applies it to the code they have the right to license. This draft does not add that file.

[OWNER TO FILL: legal entity name, contact email, support URL, governing jurisdiction]

## Placeholders that block submission

Fill every `[OWNER TO FILL: …]` marker in `docs/legal/` before the policy or terms are shown as final. The in-app reader shows the same draft text, including those markers, so a store build should not ship until the markers are replaced or the listing clearly says the text is a draft. Counsel should review the sim-only safety disclaimer, the warranty disclaimer, the liability limit, and the Apple and Google clauses.

## Privacy policy URL

Apple and Google require a privacy-policy URL on the listing even when the app collects no data. This repository does not host a website. The owner must publish `PRIVACY_POLICY.md` (after the placeholders are filled) at a stable HTTPS URL and enter that URL in App Store Connect and Play Console. The in-app copy does not satisfy the stores’ URL field by itself.

[OWNER TO FILL: support URL]

## Apple App Privacy

Recommended answers for this architecture, to be entered by the owner in App Store Connect:

- Data Not Collected.
- Tracking: no.
- Do not declare contact info, location, identifiers, purchases, or product interaction as collected. The developer never receives garage records.

If a future build adds accounts, analytics, or uploads, stop and redo the label before release.

## Google Play Data Safety

Recommended answers for this architecture:

- Data collection: no.
- Data sharing: no.
- No sale of personal information.
- Security practices: data stays on device until the user copies an export. The app does not encrypt that export itself. Device encryption, if the user enabled it, is the operating system’s.

Complete the form in Play Console. This file does not submit it.

## Export compliance

`app.json` sets `ios.infoPlist.ITSAppUsesNonExemptEncryption` to `false`.

That matches this app: it does not implement its own cryptography, does not call a network API, and stores workspace JSON in the clear through AsyncStorage. It is not a claim that the phone’s disk is unencrypted. Confirm the answer in App Store Connect’s export-compliance questions. If a later version adds non-exempt cryptography, change the flag and the questionnaire.

## iOS privacy manifest

Checked in this repository, not assumed:

- `@react-native-async-storage/async-storage` 2.2.0 ships `ios/PrivacyInfo.xcprivacy` with `NSPrivacyAccessedAPICategoryFileTimestamp` reason `C617.1` (files inside the app container) and an empty collected-data array. It does not declare UserDefaults.
- `react-native` 0.88.0 `React/Resources/PrivacyInfo.xcprivacy` declares `NSPrivacyAccessedAPICategoryFileTimestamp` reason `C617.1` and `NSPrivacyAccessedAPICategoryUserDefaults` reason `CA92.1`, with tracking set to false and collected-data types empty.

`app.json` `ios.privacyManifests` repeats those two required-reason APIs so the app target’s manifest matches the runtimes it links:

- File timestamp `C617.1`: AsyncStorage and React Native, for files inside the app container.
- User defaults `CA92.1`: declared by React Native for the same app’s own preferences, not for tracking. Application JavaScript does not read `NSUserDefaults` itself.

`NSPrivacyTracking` is false. `NSPrivacyCollectedDataTypes` is empty. After prebuild, confirm the merged `PrivacyInfo.xcprivacy` in the iOS project still shows only those reasons and no collected data types. This environment cannot run Xcode prebuild.

## Age rating

Engineering recommendation: Apple 4+ and Google Play Everyone. The UI is a motorsport notebook and calculator for video games. It has no accounts, no public sharing, no unrestricted web view, and no gambling. The owner must still answer each store questionnaire. The sim-only disclaimer does not make the app adult-rated by itself. User-typed notes stay on device.

## Listing copy

Use the trademark notice. Do not imply endorsement by Microsoft, Xbox Game Studios, Turn 10 Studios, Playground Games, or a vehicle manufacturer. Do not describe fixture engine output as an official tune or as guidance for a real car.

## What this checklist does not do

It does not create the Apple Developer or Play Console accounts, sign the app, host the policy, or replace counsel. Native store binaries were not built in the environment that added these drafts.
