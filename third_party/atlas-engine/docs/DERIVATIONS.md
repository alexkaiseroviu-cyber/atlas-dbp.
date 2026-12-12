# Solver formulas, units and evidence status

The solvers are closed-form (no iteration, so no convergence criteria apply). **Every calibration constant below is an
unsupported heuristic carried over from the Phase 2-3 slice: none has been validated against game data or a cited
source.** They are inventoried here so they are visible, not endorsed. The independent test vectors
(`tests/golden/math-reference.csv`, 900 rows computed with 60-digit decimal arithmetic by
`tools/gen_math_reference.py`) prove that the C++ implements these formulas faithfully; they do **not** prove the
formulas or constants are right for any game.

## Tune composer (`src/m14_tune_composer/phase2.cpp`, `compose_grip_street`)

Corner weights `W_f = m g ff / 2`, `W_r = m g (1-ff) / 2` with `g = 9.80665` (physical constant).

| Quantity | Formula | Units | Evidence |
|---|---|---|---|
| wheel rate | `k = 4 W f^2 / 1000`, f = 1.55 Hz front, 1.65 Hz rear | kN/m (= N/mm) | **f targets unsupported.** Exact `k=(2πf)²·W/g` is `4π²/g = 4.0257` times `W f²`; the code uses 4, so it is 0.64% *below* the exact value (checked by `math_reference_tests`). |
| spring | `round(1.05 k, 1)` | kN/m | factor 1.05 unsupported; **no conversion to game units** (see P1-7) |
| ride height | `round(8 - m/2000, 0.1)`, rear `+0.2` | unitless fixture scale | unsupported |
| critical damping | `c = 2 sqrt(k m_corner)`, damper = `0.18 c`, bump `0.35`, rebound `0.65` | N·s/m | the `2 sqrt(km)` form is textbook; 0.18/0.35/0.65 unsupported; uses unscaled `k` (spring uses `1.05 k`) |
| ARB | `round(20 · clamp(ff+0.025, 0.35, 0.70), 0.1)` front, `20·(1-bias)` rear | fixture scale | unsupported |
| camber | front `clamp(-1 - 0.8·track/2, -3.0, -0.5)`, rear `clamp(-0.7 - 0.5·track/2, -2.5, -0.2)` | degrees | unsupported |
| toe / caster | 0.0 / 0.1; caster 5.5 (FWD) or 6.5 | degrees | unsupported |
| tire pressure | `clamp(2.00 + W/(track·10000), 1.8, 2.4)` | bar-like fixture | **dimensionally unexplained** (N/m scaled by 1e-4) |
| differential | FWD 35/10, RWD 60/25, AWD 50/20 (accel/decel %) | % | unsupported |
| brake balance | `clamp(100·(2 W_f + ΔW)/(m g), 45, 65)` = `clamp(100·(ff + (a/g)(h/L)), 45, 65)`, `ΔW = m g · 0.9 · 1.1 / wheelbase`; pressure 70 | % | accounting **fixed in 0.7.0** (Phase 5 added half the axle transfer to a per-wheel weight, i.e. half the share). `0.9 g` and `h = 1.1 m` remain **unsupported assumptions** (a typical road-car CG is ~0.5 m; CG height is not an input). With them every plausible vehicle now sits on the 65 clamp, so the value carries no information until CG height is an input and the clamp is justified. |

## Phase 5 Tuning Intelligence (`src/m2_vehicle_model`, `src/m15_tuning_intelligence`)

Physical relationships used by the recommendation pipeline (SI units):

| Quantity | Formula | Evidence |
|---|---|---|
| Ride frequency | `f = (1/(2π)) √(k/m)` | Textbook; target `f` by discipline is an engineering heuristic, not a game value |
| Spring rate target | `k = m (2π f)²` | SI N/m from heuristic `f`; assumes equal L/R split, motion ratio = 1, no unsprung mass; **not** a Forza spring slider |
| Critical damping | `c_c = 2 √(k m)` | Textbook |
| Damping split | `c_bump = ζ_total · 0.35 · c_c`, `c_reb = ζ_total · 0.65 · c_c` | ζ_total by discipline: circuit/road 0.35, off-road/rally/cross-country 0.25, else 0.30; SI N·s/m only |
| Brake front share | `ff + (a/g)(h/L)` | Requires caller-supplied CG height; **no silent assumed CG**; domain default modeled `a/g` = 1.0 (circuit/road) or 0.8 (else) |
| Dynamic pressure | `q = ½ ρ v²` with ρ = 1.225 | Standard air; Cl/A are **not** invented; `q` is diagnostic only (not proposed as aero slider) |
| Tire load index | `W_corner / track` | Physical N/m diagnostic; **not** proposed as cold pressure |
| Spring roll stiffness share | relative `k · track² / 2` | Relative diagnostic only; not proposed as ARB slider; fixture/game spring scales are not silently converted kN→N |
| Corner weights | axle × 0.5 | Equal left/right assumption (no cross-weight input) |

Discipline ride-frequency heuristics (Hz front/rear): circuit 2.0/2.15, road 1.7/1.85, street 1.45/1.55, drag 1.3/1.6, drift 1.6/1.5, off-road/cross-country/rally 1.2/1.25, speed 1.5/1.6, default 1.4/1.5.

Gearing domain: gear_count `0→6`, other out-of-range rejected; torque ≤ 0 rejected (no silent `1.0`); legacy final-drive/ratio solver constants are **not** proposed as tune values. Kinematic traction/power-band flags use thresholds torque>500 N·m & overall[0]>12, and 1st-gear redline speed < 0.15·target.

Game-slider mapping remains evidence-gated. Legacy Grip-Street / gearing / aero constants below stay unsupported.
Damping analysis accepts baseline spring rates only when they are already plausible SI N/m (>1000); otherwise it derives SI targets from ride-frequency heuristics rather than inventing a unit conversion.

## Gearing and aero (`src/m8_gearing/phase3.cpp`)
* `final_drive = round(clamp(3.90 + (T-300)/1000, 2.5, 5.0), 0.01)`; first gear `clamp(3.20 (+0.35 if T<350), 2.2, 4.0)`;
  top ratio `clamp(redline / wheel_rpm / final_drive, 0.6, 1.2)` (this part is exact kinematics:
  `wheel_rpm = v / (π d) · 60`). All other constants unsupported.
* Intermediate ratios are the geometric progression `r_i = first · q^i` with `q^(n-1) = top/first`. The Phase 5 code used
  `std::pow`; the audit replaced it with repeated multiplication and a fixed 64-step bisection, so the result is
  bit-identical on every platform. It reproduces the previous outputs exactly on 200,000 random cases.
* Aero: `F = ½ ρ Cl v² A` with ρ = 1.225 kg/m³ (standard air), `Cl = 1.20` and `A = track · wheelbase · 0.08`
  **both unsupported** (the "area" is a plan-view proxy), front share `clamp(ff + 0.03, 0.35, 0.65)`.

## Numerical conditioning
No subtraction of nearly equal quantities, no iterative method, only `+ - * /`, `sqrt`, `round` and comparisons.
Input limits (`docs/API.md`) keep every intermediate finite; `sqrt(max(1, ·))` guards the damping root. Non-finite values
are errors rather than clamped (the Phase 5 `clamp` turned NaN into a range limit).

## Floating-point determinism
`-ffp-contract=off` (`/fp:strict` on MSVC); `FLT_EVAL_METHOD == 0` is a compile-time requirement; `-ffast-math` is a
compile error; `std::pow/exp/log/sin/...` are forbidden in engine sources (CTest `atlas_no_libm_transcendentals`).
Rationale and evidence: GCC defaults to `-ffp-contract=fast` and Clang to `=on`, which fuse `a*b+c` on arm64 and change
the last bit; the runtime detector `m1::fp_contraction_disabled()` reported *contracted* for GCC aarch64 without the flag
and *not contracted* with it. A fixed 310,645-value digest (`tests/golden/determinism-digest.txt`) is identical across
GCC/Clang, -O0..-O3, `-march=haswell` (FMA available), libstdc++/libc++, ASan/UBSan, aarch64, armhf and big-endian s390x.
