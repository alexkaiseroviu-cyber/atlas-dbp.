# ATLAS Studio Architecture

**Product:** Professional mobile 3D scanning & asset production platform  
**Client:** Expo / React Native (iOS, Android, Web preview)  
**Repository note:** The previous Forza tuning workstation is preserved under `legacy/workstation/` and `legacy-native/`.

## Layer boundaries

1. **Mobile application** — `App.tsx`, `src/screens/*`, `src/components/*`
2. **Capture engine** — `src/capture/*` (quality gates, guidance, pixel metrics). Native camera via `expo-camera` with JPEG base64 analysis (`jpeg-js`) for blur/exposure/overlap when pixels are available; falls back to a resolution-only provisional gate if decode fails.
3. **Device capabilities** — `src/domain/capabilities.ts` (honest detection; depth modules not linked yet)
4. **Reconstruction** — `src/reconstruction/*` (job queue + local preview pipeline)
5. **Geometry** — `src/geometry/*` (mesh model, normals, decimation, validation, primitives)
6. **Materials** — embedded in `MeshData.material` (PBR factors)
7. **Viewport** — `src/components/MeshViewport.tsx` (Three.js on web; native fallback projection)
8. **Export** — `src/export/*` (GLB, glTF JSON, OBJ/MTL, STL, PLY, USDA, USDZ + destination presets + package manifests + `transfer.ts` share/download)
9. **Asset library** — `src/library/*` (AsyncStorage document `atlas-studio.library` v1; collections, tags, version snapshots)
10. **Cloud processing** — planned; not activated (no paid infra without approval)
11. **Auth / subscriptions** — planned tiers documented in `src/domain/status.ts`
12. **Admin / monitoring** — planned

## Hybrid reconstruction strategy

- **On-device:** capture, quality assessment, preprocessing metadata, light mesh edits
- **Local preview reconstructor (current):** produces real exportable meshes so editor/export pathways work end-to-end. Explicitly labeled `development_fixture` — not SfM/MVS photogrammetry
- **Cloud photogrammetry (planned):** requires commercial license evaluation and owner approval before any paid processing

## Verification lanes (do not conflate)

1. Browser UI preview
2. Native iOS (EAS development build + device)
3. Native Android (EAS development build + device)
4. Backend reconstruction services
5. Production store builds

## Free-tier constraints

- No paid cloud reconstruction, storage, or SaaS activation without explicit owner approval
- Prefer Expo + GitHub Actions + EAS free tiers
- Camera-only scanning remains supported; LiDAR is optional enhancement

## Transfer honesty

Exports produce downloadable/shareable packages. The app does **not** claim direct injection into Blender, Unreal, Unity, or Godot until dedicated plugins are implemented and verified.
