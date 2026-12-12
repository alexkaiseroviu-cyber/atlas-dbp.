# Legacy ATLAS-D.B.P workstation

Preserved offline Forza Horizon / Motorsport tuning workstation (Expo + C++ engine).

This tree is **not** the active product. The active product is ATLAS Studio at the repository root.

Includes a provisional / fixture tune calculator (`src/provisionalComposer.ts`) with labeled
`unconfirmed_fixture` output, style/balance controls, Forza-menu copy blocks, and quick vehicle
identity. Verified-range composition remains gated; `RANGE_REGISTRY` stays empty of unverified data.

Chassis telemetry rig (`src/chassisTelemetryRig.ts`) adapts the FORZALAB HTML prototype for ATLAS:
keeps balance visualization and style presets; drops bundled catalogs, lap benchmarks, and any
UDP/WebSocket bridge. Offline Dash (324-byte) hex inspection is in `src/forzaDashPacket.ts`.

To revive historical engine checks:

```bash
bash scripts/test-engine-integration.sh
```

from the repository root (paths point here).

Unit tests (from this directory):

```bash
node --experimental-strip-types --experimental-transform-types src/provisionalComposer.test.ts
node --experimental-strip-types --experimental-transform-types src/chassisTelemetryRig.test.ts
```
