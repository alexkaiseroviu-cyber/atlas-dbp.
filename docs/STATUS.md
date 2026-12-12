# ATLAS Studio — implementation status

Updated with the Phase 6 library / packaging milestone (0.4.0).

## Verified (automated)

- Mesh create / validate / normals / flip / center / scale / decimate
- Capture quality assessment helpers + coverage guidance
- Pixel metrics (RGBA + JPEG decode) for blur / exposure; histogram similarity is advisory only
- Reconstruction job state machine + local preview pipeline completion/failure paths
- GLB / OBJ / STL / PLY / USDA / USDZ exporters + destination preset packaging
- Export package manifests (`atlas-manifest.json` + `README.txt`)
- Library collections / tags / version snapshots + serialization round-trip
- TypeScript compile + Expo config + web/android/ios JS export (CI)

## Implemented (UI + logic)

- Library / Scan / Editor / Export / Settings navigation
- Camera capture via `expo-camera` with base64 pixel analysis when available
- Fixture frame pathway for browser/dev without camera
- Interactive editor tools (all wired to real mesh mutations)
- Web Three.js viewport with orbit
- On-device library persistence (`atlas.studio.library.v1`)
- Collections, tags, sort/filter, and version snapshot/restore in Library
- Browser download + native `expo-sharing` / `expo-file-system` transfer path

## Development fixtures (labeled in-product)

- Local preview reconstruction mesh (procedural icosphere derived from session seed)
- Sample library assets
- Optional fixture capture frames

## Planned (not advertised as working)

- Licensed cloud photogrammetry
- ARKit / LiDAR and ARCore Depth modules
- FBX via licensed toolchain
- Blender add-on / Unreal plugin
- Accounts, IAP subscriptions, cloud storage
- Native expo-gl viewport parity
- Embedded texture maps inside USDZ (current USDZ carries USDA display color only)

## Blockers

1. Commercial reconstruction engine license selection + owner approval before paid infra
2. Physical-device verification requires EAS builds installed on phones (see `docs/DEVICE.md`)
3. Apple team / Play Console credentials for store builds (owner-provided when ready)
