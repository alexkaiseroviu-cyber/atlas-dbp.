# Engineering core (ABI v4)

The C++17 static library remains the only place that evaluates vehicle dynamics. TypeScript, Swift, and Kotlin forward inputs and display engine text. They do not reimplement the formulas below.

ABI v4 is additive. ABI v1, v2, and v3 structs and functions are unchanged. `atlas_engine_abi_version()` returns 4.

## Provenance

Every supplied quantity uses one of: `verified`, `user_entered`, `measured`, `estimated`, `unverified`, `missing`, `unsupported`, `conflicted`.

Missing, unsupported, and conflicted inputs are not replaced with a coefficient. A result's provenance is the most restrictive usable input. Unverified inputs are classified as an engineering heuristic. User-entered, measured, estimated, and verified physical inputs are classified as physical analysis. These operations do not emit a verified game recommendation.

## Models

| Module | Equation | What is refused |
|---|---|---|
| Dynamic pressure | `q = 0.5 * air_density * speed^2` | A missing density. 1.225 kg/m³ is not inserted. |
| Aerodynamic force | `F = q * coefficient * area` | A missing coefficient or area. Positive coefficient means downforce. |
| Tire | Piecewise-linear slip stiffness, friction peak `mu * Fz`, then a friction ellipse | Missing `mu` or stiffness. Camber, temperature, and surface terms are omitted and reported when their coefficients are absent. |
| Suspension | `k_wheel = k_spring * MR^2`, `f = sqrt(k_wheel / m) / (2*pi)`, `c_crit = 2 * sqrt(k_wheel * m)` | A missing motion ratio. Game sliders are not read as N/m. |
| Load transfer | Front axle change `-m * ax * h / L`. Lateral shift `m * ay * h / track` | A missing CG height. |
| Wheel force | `T_wheel = T * gear * final * efficiency`, `Fx = T_wheel / radius`, clipped by `mu * Fz` only when both are supplied | An assumed efficiency or ratio. |
| Gearing kinematics | Speed and RPM from supplied ratios | A missing gear count. No default of 6. |
| Longitudinal step | Explicit Euler: `s += v * dt`, then `v += a * dt`, with `dt` in `(0, 0.05]` | Constant torque is labeled as not an RPM curve. Rotational inertia is not included. |
| Bicycle and double-track | Body-frame explicit Euler. Slip angle `(v_y ± x * yaw_rate) / v_x - steer`, limited to 0.20 rad | Speed below 1 m/s or above 200 m/s. Lateral load transfer without both axle roll stiffnesses. An equal left/right torque split that was not supplied. |
| Pareto | A candidate dominates another when every objective is less or equal and one is strictly less. Lower is better | Invented slider limits. An empty candidate list is insufficient evidence, not an optimum. |
| Calibration compare | `error = observed - predicted` | Calling the result validated. Unit tests do not create game calibration or real-world accuracy. |

Numerical integration is explicit Euler in a fixed order. `sqrt` is used. Transcendental libm functions are not.

## Legacy behavior that remains

`atlas_phase2_compose_grip_street`, `atlas_gearing_solve`, and `atlas_aero_solve` keep their previous numeric results so the existing golden vectors and ABI callers stay valid. Those results are still unsupported heuristics:

- Grip-Street composition still uses undocumented ride-frequency, damper, and brake-deceleration heuristics, including an unverified 1.1 m CG height inside that legacy function only.
- `atlas_aero_solve` still returns the historical fabricated downforce number. It is not a validated force. ABI v4 `ATLAS_ENG_AERO_FORCE` is the force path that requires a coefficient and area.
- `atlas_gearing_solve` still synthesizes ratios from the historical heuristic. ABI v4 kinematics require supplied ratios.
- ABI v3 `gear_count == 0` still selects 6 gears, and the finding text now says that this is a compatibility default rather than a measured gearbox. The iOS and Android bridges no longer substitute 6 when the field is omitted; they pass 0 so that label is reached.

Phase 5 domain analysis no longer substitutes a spring rate of 1 when ARB roll share is requested without springs.

## Serialization

`ATLAS-ENG1` is a new document. It does not replace AT1 share strings. `atlas_vehicle_migrate_phase2` copies the existing vehicle fields as `user_entered`, copies the single track width to both axles as `estimated`, and leaves CG height `missing`. Duplicate keys become `conflicted`.

## What this is not

No production vehicle record, Forza slider range, tire model coefficient, or aerodynamic map was added. The formulas are mathematically tested. They are not a validated model of a Forza car or a real car. Lap Analytics still does not contain the separate telemetry parser; `compareModelObservation` only forwards numbers the caller already has.
