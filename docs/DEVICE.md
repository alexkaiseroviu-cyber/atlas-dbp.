# Physical device installs (smartphone-only owner)

No local Xcode or Android Studio is required. Builds run in Expo Application Services (EAS) cloud.

## Prerequisites (owner)

1. Expo account linked to this project (`owner`: `alexkaiserdvplr`, EAS `projectId` in `app.json`).
2. For iOS: Apple Developer membership + device UDID registered for internal distribution.
3. For Android: any modern Android phone; install via download link from EAS.

## Profiles (`eas.json`)

| Profile | Purpose |
|---------|---------|
| `development` | Dev client with native modules (camera, sharing, filesystem) |
| `preview` | Internal distribution APK/IPA closer to production |
| `production` | Store-bound builds (do not submit until Phase 10 checks pass) |

## Trigger a cloud build

From any machine with Node (including Cursor Cloud Agents), after `npm install`:

```bash
npx eas-cli login
npx eas-cli build --profile development --platform android
npx eas-cli build --profile development --platform ios
```

EAS emails/QR-codes an install link. Open it on the phone to install.

## What each build verifies

| Lane | Verified by |
|------|-------------|
| Browser UI | Expo web preview / published web app |
| Native Android | EAS development/preview build on device |
| Native iOS | EAS development/preview build on device |
| Backend reconstruction | Not activated (no paid cloud) |
| Production store | Not claimed until store policy checklist completes |

## Cost note

Stay on Expo free-tier quotas during development. Do not enable paid EAS plans or paid reconstruction without explicit owner approval.
