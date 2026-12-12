# FORZALAB → ATLAS workstation adaptation

Source: uploaded FORZALAB FM23/FH6 “Zero-Scroll Upgrades & Tuning Telemetry Suite” HTML prototype.

## Kept (evidence-safe)

| Prototype idea | ATLAS placement |
| --- | --- |
| Chassis / balance visualization | `src/chassisTelemetryRig.ts` + Tune screen card |
| Style / balance chips | `STYLE_PRESETS` → only mutates `StyleControls` |
| Tune sheet / copy | Existing `formatProvisionalCopy` |
| Source tag (CALC MODEL vs live) | `TelemetrySourceTag` with evidence labels |
| Dash field offsets | Offline parser in `src/forzaDashPacket.ts` |

## Removed / refused

- Bundled car catalog with invented HP, lap, 0–60, and top-speed baselines
- 15-row preset tower with fabricated `lapDelta` / `piDelta` benchmarks
- UDP bind, WebSocket bridge, and 60 Hz simulated “live” tire temps
- Fake sector times, grip index, and upgrade PI calculators presented as game truth
- FORZALAB branding inside ATLAS UI

## Constraints honored

- Offline-first: no sockets opened by this adaptation
- Evidence model: fixture output stays `unconfirmed_fixture`; imports stay `user_entered`
- Live telemetry parser seam remains `not-present` in `lapAnalysis.ts`
- Verified `RANGE_REGISTRY` gate unchanged and still empty of unverified data
