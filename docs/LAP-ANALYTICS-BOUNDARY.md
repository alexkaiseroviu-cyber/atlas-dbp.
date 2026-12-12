# Lap Analytics integration boundary

## Ownership
Live Forza UDP / WebSocket race telemetry parsing is **owned by a separate development agent**. ATLAS-D.B.P must not duplicate that parser, invent measured channels, or open network sockets for telemetry.

## Present in this application
- Empty Lap Analysis channel surfaces (charts, sectors, speed, braking, acceleration, cornering, comparisons)
- User-entered lap time notes (`source: user_entered`)
- Offline Dash (324-byte) hex/byte inspection for user-imported buffers only
- Explicit `telemetryParserStatus()` reporting `available: false`

## Not present
- Live UDP / WebSocket listeners
- Bundled telemetry session archives presented as measured data
- Engine ABI lap-analytics APIs
- Automatic promotion of typed lap notes into measured telemetry

## Expected handoff contract
When the other agent delivers a parser, integrate it at the Lap Analysis seam only:

1. Keep Garage, Build, Tune, Setups, Compare, Settings, and the C++ engine unchanged unless a measured channel genuinely requires a new typed field.
2. Supply measured sessions with an explicit non-user source label (for example `telemetry_parser`), never `user_entered`.
3. Populate the empty Lap Analysis channels from parser output; do not invent values when a channel is missing.
4. Preserve offline Dash inspection as a local import tool; it does not count as a live parser.
5. Keep the application offline for all non-telemetry features. Any live capture must remain opt-in, local, and free of analytics/cloud sync.

## Verification labels
| Capability | Status |
|---|---|
| User-entered lap notes | Implemented · Automated-test verified |
| Offline Dash inspect | Implemented · Automated-test verified |
| Live telemetry parser | Outstanding · owned elsewhere |
| Measured Lap Analysis channels | Outstanding · awaiting parser handoff |
