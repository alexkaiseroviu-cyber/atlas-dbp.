# ADR-002: USDA/USDZ export and native transfer

## Status

Accepted

## Context

Phase 5 requires professional interchange formats and practical phone-to-desktop transfer without claiming false DCC injection. FBX remains blocked on licensed tooling. The owner has no desktop IDE, so native share + EAS installs are the primary device paths.

## Decision

1. Ship ASCII **USDA** and store-compressed **USDZ** writers in-app (no paid USD libraries).
2. USDZ contains geometry + display color factors only for now; embedded texture maps are planned.
3. Wire **expo-file-system** + **expo-sharing** for native share sheets; keep browser blob download on web.
4. Document EAS `development` / `preview` profiles in `docs/DEVICE.md` without activating paid EAS resource classes.
5. Add on-device JPEG pixel analysis (`jpeg-js`) for capture quality gates.

## Consequences

- Blender/UE/iOS Quick Look can receive USDA/USDZ packages via share/download.
- Native transfer works only in EAS/dev-client builds that include the new native modules — Expo Go may lack parity depending on SDK bundling.
- Texture-bearing USDZ and FBX remain explicitly planned.
