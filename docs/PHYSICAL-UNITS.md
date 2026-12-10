# Physical units and vehicle-input boundary

The app-facing physical-input adapter is in `src/units.ts`. It maps user-entered values into the exact SI representation expected by ABI v2:

| ABI field | Boundary unit | Imperial display input |
|---|---|---|
| `mass_kg` | kg | lb |
| `front_weight_fraction` | fraction (0–1) | percentage |
| `wheelbase_m`, `track_m`, `tire_diameter_m` | m | in |
| `power_kw` | kW | mechanical hp |
| `torque_nm` | N·m | lb-ft |
| `drivetrain` | 0 FWD / 1 RWD / 2 AWD | named selection |
| `adjustable_aero` | 0 / 1 | boolean |

The adapter validates the public ABI's numeric bounds before native invocation. The engine remains the authority and must validate again.

**Important:** This layer converts physical quantities only. It does not convert Forza tuning-slider values (springs, ride height, dampers, aero sliders, differential, brake balance, or pressure). Their scales are game-specific and currently unconfirmed fixtures. Do not label fixture outputs as verified or enable production tuning based on them.

The final engine archive reports zero embedded production vehicles. Vehicle catalog lookup therefore remains unavailable until verified records exist and the engine exposes a public lookup contract. No synthetic vehicles are inserted.
