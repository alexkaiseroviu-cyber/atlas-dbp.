# ATLAS Studio — implementation status

Updated with the Phase 1–4 foundation milestone.

## Verified (automated)

- Mesh create / validate / normals / flip / center / scale / decimate
- Capture quality assessment helpers + coverage guidance (live camera photometric scores are provisional / resolution-based until pixel analysis lands)
- Reconstruction job state machine + local preview pipeline completion/failure paths
- GLB / OBJ / STL / PLY exporters + destination preset packaging
- TypeScript compile + Expo config + web/android/ios JS export (CI)

## Implemented (UI + logic)

- Library / Scan / Editor / Export / Settings navigation
- Camera capture via `expo-camera` (permission-gated)
- Fixture frame pathway for browser/dev without camera
- Interactive editor tools (all wired to real mesh mutations)
- Web Three.js viewport with orbit
- On-device library persistence (`atlas.studio.library.v1`)

## Development fixtures (labeled in-product)

- Local preview reconstruction mesh (procedural icosphere derived from session seed)
- Sample library assets
- Optional fixture capture frames

## Planned (not advertised as working)

- Licensed cloud photogrammetry
- ARKit / LiDAR and ARCore Depth modules
- USD / USDZ export; FBX via licensed toolchain
- Blender add-on / Unreal plugin
- Accounts, IAP subscriptions, cloud storage
- Native expo-gl viewport parity

## Blockers

1. Commercial reconstruction engine license selection + owner approval before paid infra
2. Physical-device verification requires EAS builds installed on phones
3. Apple team / Play Console credentials for store builds (owner-provided when ready)
