# ATLAS Studio

> **Repository split:** ATLAS Studio is moving to a dedicated repository (`alexkaiseroviu-cyber/atlas-studio`). This `atlas-dbp.` repo remains the home for the prior Forza tuning workstation / legacy trees. Prefer the Studio repo for product development.

Professional mobile **3D scanning & asset production** platform.

Capture real-world objects, reconstruct preview meshes, inspect and edit geometry, and export packages for Blender, Unreal Engine 5, Unity, Godot, and other DCC tools.

> **Honesty first:** Browser preview is not native LiDAR/ARKit/ARCore. The current reconstruction path is a **local preview pipeline** that produces real, exportable meshes and is explicitly labeled as a development fixture — not licensed photogrammetry. Cloud SfM/MVS will not be activated without your approval.

## Owner workflow (smartphone-only)

1. Development happens in GitHub + Cursor Cloud Agents (this repository).
2. Browser UI preview: `npm run web` (Expo web).
3. Native device testing: EAS cloud builds (`eas build --profile development`), then install on phone — no local Xcode/Android Studio required.
4. CI validates TypeScript, domain tests, and JS bundles on every PR.

## Run

```bash
npm install
npm test
npm run web
```

Expo Go can load the JS UI. Camera works where the browser/device grants permission. Depth/LiDAR modules are not linked yet.

## What works now

| Area | State |
|------|--------|
| Design system + navigation | Implemented |
| Guided capture + quality gates | Implemented |
| Device capability detection | Implemented (honest) |
| Local preview reconstruction jobs | Fixture geometry, real job UX |
| Mesh edit (normals, decimate, pivot, scale, materials) | Implemented |
| WebGL 3D viewport (web) | Implemented |
| Asset library (on-device) | Implemented |
| Collections / tags / version snapshots | Implemented |
| Export GLB / OBJ / STL / PLY / USDA / USDZ | Implemented |
| Package manifests (`atlas-manifest.json`) | Implemented |
| Destination presets (Blender/UE/Unity/Godot) | Implemented (share / download) |
| Native share sheet (`expo-sharing`) | Implemented |
| Pixel capture quality metrics | Implemented (JPEG sample analysis) |
| Auth / IAP / paid cloud | Planned — not activated |
| ARKit / ARCore / LiDAR | Planned |
| FBX | Planned (licensed tooling only) |

## Architecture

See `docs/ARCHITECTURE.md`, `docs/STATUS.md`, and `docs/adr/`.

## Legacy

The previous offline Forza tuning workstation (ATLAS-D.B.P) is preserved under:

- `legacy/workstation/` — Expo app + C++ engine bridge sources
- `legacy-native/` — SwiftUI / Jetpack Compose reference trees

## EAS (physical phones)

See `docs/DEVICE.md`.

```bash
npx eas-cli build --profile development --platform android
npx eas-cli build --profile development --platform ios
```
