#!/usr/bin/env python3
"""Independent high-precision reference for the Phase 2/3 solvers (numerical fidelity only).

Every quantity is evaluated with 60-digit `decimal` arithmetic (exact powers, exact square roots)
and rounded with ROUND_HALF_UP (= std::round for the sign-symmetric cases used here). Rows in which
any value lies within 1e-6 steps of a rounding tie are skipped, so the expected integers do not
depend on double-precision tie-breaking. This validates that the C++ implementation of the
documented formulas is numerically faithful; it does NOT validate the engineering constants.

Run:  python3 tools/gen_math_reference.py > tests/golden/math-reference.csv
"""
import random
from decimal import Decimal as D, getcontext, ROUND_HALF_UP

getcontext().prec = 60
G = D("9.80665")
PI = D("3.14159265358979323846264338327950288419716939937510")
KPH_TO_MPS = D(1000) / D(3600)

def clamp(x, lo, hi):
    return max(D(lo), min(D(hi), x))

class Tie(Exception):
    pass

def rnd(x, step):
    """round(x/step) as an integer; raises Tie if x/step is within 1e-6 of a half-integer."""
    q = x / D(step)
    frac = q - q.to_integral_value(rounding="ROUND_FLOOR")
    if abs(frac - D("0.5")) < D("1e-6"):
        raise Tie()
    return int(q.to_integral_value(rounding=ROUND_HALF_UP))

def val(k, step):
    return D(k) * D(step)

def compose(m, ff, wb, track, dt):
    m, ff, wb, track = D(repr(m)), D(repr(ff)), D(repr(wb)), D(repr(track))
    rf = 1 - ff
    hz_f, hz_r = D("1.55"), D("1.65")
    wf, wr = m * G * ff / 2, m * G * rf / 2
    wheel_f, wheel_r = 4 * wf * hz_f**2 / 1000, 4 * wr * hz_r**2 / 1000
    out = {}
    out["spring_f"] = rnd(wheel_f * D("1.05"), "1.0")
    out["spring_r"] = rnd(wheel_r * D("1.05"), "1.0")
    ride_f = rnd(8 - m / 2000, "0.1")
    out["ride_f"] = ride_f
    out["ride_r"] = rnd(val(ride_f, "0.1") + D("0.2"), "0.1")
    cf = 2 * max(D(1), wheel_f * 1000 * wf / G).sqrt() * D("0.18")
    cr = 2 * max(D(1), wheel_r * 1000 * wr / G).sqrt() * D("0.18")
    out["bump_f"], out["bump_r"] = rnd(cf * D("0.35"), "0.1"), rnd(cr * D("0.35"), "0.1")
    out["rebound_f"], out["rebound_r"] = rnd(cf * D("0.65"), "0.1"), rnd(cr * D("0.65"), "0.1")
    bias = clamp(ff + D("0.025"), "0.35", "0.70")
    out["arb_f"], out["arb_r"] = rnd(20 * bias, "0.1"), rnd(20 * (1 - bias), "0.1")
    out["camber_f"] = rnd(clamp(D(-1) - D("0.8") * (track / 2), "-3.0", "-0.5"), "0.1")
    out["camber_r"] = rnd(clamp(D("-0.7") - D("0.5") * (track / 2), "-2.5", "-0.2"), "0.1")
    out["pressure_f"] = rnd(clamp(2 + wf / (track * 10000), "1.8", "2.4"), "0.1")
    out["pressure_r"] = rnd(clamp(2 + wr / (track * 10000), "1.8", "2.4"), "0.1")
    transfer = m * G * D("0.9") * D("1.1") / wb
    front_brake = (2 * wf + transfer) / (m * G)   # per-wheel wf -> axle share: ff + (a/g)(h/L)
    out["brake_balance"] = rnd(clamp(front_brake * 100, 45, 65), "1.0")
    return out

COMPOSE_FIELDS = ["spring_f", "spring_r", "ride_f", "ride_r", "bump_f", "bump_r", "rebound_f", "rebound_r",
                  "arb_f", "arb_r", "camber_f", "camber_r", "pressure_f", "pressure_r", "brake_balance"]

def gearing(redline, tire, gears, speed, torque):
    redline, tire, speed, torque = D(repr(redline)), D(repr(tire)), D(repr(speed)), D(repr(torque))
    circ = PI * tire
    wheel_rpm = (speed * KPH_TO_MPS / circ) * 60
    fd_k = rnd(clamp(D("3.90") + (torque - 300) / 1000, "2.50", "5.00"), "0.01")
    fd = val(fd_k, "0.01")
    top = clamp(redline / wheel_rpm / fd, "0.60", "1.20")
    first = clamp(D("3.20") + (D("0.35") if torque < 350 else 0), "2.20", "4.00")
    ks = []
    for i in range(gears):
        u = D(i) / D(gears - 1)
        exact = first * (top / first).ln().__mul__(u).exp() if i not in (0, gears - 1) else (first if i == 0 else top)
        k = rnd(exact, "0.01")
        if i > 0 and k >= ks[-1]:
            k = ks[-1] - 1
        ks.append(k)
    rpm = redline / (fd * val(ks[-1], "0.01"))
    top_k = rnd(rpm / 60 * circ / KPH_TO_MPS, "0.1")
    return fd_k, ks, top_k

def aero(m, ff, wb, track, speed):
    ff, wb, track, speed = D(repr(ff)), D(repr(wb)), D(repr(track)), D(repr(speed))
    v = speed * KPH_TO_MPS
    total = D("0.5") * D("1.225") * D("1.20") * v * v * track * wb * D("0.08")
    front = clamp(ff + D("0.03"), "0.35", "0.65")
    return rnd(total * front, "1.0"), rnd(total * (1 - front), "1.0")

def main():
    rng = random.Random(20261206)
    rows = []
    while sum(1 for r in rows if r[0] == "C") < 400:
        m, ff = round(rng.uniform(600, 3500), 6), round(rng.uniform(0.35, 0.65), 6)
        wb, tr = round(rng.uniform(2.2, 3.2), 6), round(rng.uniform(1.3, 1.9), 6)
        dt = rng.randrange(3)
        try:
            o = compose(m, ff, wb, tr, dt)
        except Tie:
            continue
        rows.append(("C", [repr(m), repr(ff), repr(wb), repr(tr), str(dt)] + [str(o[f]) for f in COMPOSE_FIELDS]))
    while sum(1 for r in rows if r[0] == "G") < 300:
        redline, tire = float(rng.randrange(5500, 10000, 50)), round(rng.uniform(0.55, 0.80), 4)
        gears, speed = rng.randrange(2, 9), round(rng.uniform(120, 420), 3)
        torque = round(rng.uniform(150, 1200), 3)
        try:
            fd_k, ks, top_k = gearing(redline, tire, gears, speed, torque)
        except Tie:
            continue
        rows.append(("G", [repr(redline), repr(tire), str(gears), repr(speed), repr(torque), str(fd_k), str(top_k)] + [str(k) for k in ks]))
    while sum(1 for r in rows if r[0] == "A") < 200:
        m, ff = round(rng.uniform(600, 3500), 6), round(rng.uniform(0.35, 0.65), 6)
        wb, tr, speed = round(rng.uniform(2.2, 3.2), 6), round(rng.uniform(1.3, 1.9), 6), round(rng.uniform(80, 400), 3)
        try:
            f, r = aero(m, ff, wb, tr, speed)
        except Tie:
            continue
        rows.append(("A", [repr(m), repr(ff), repr(wb), repr(tr), repr(speed), str(f), str(r)]))
    print("# ATLAS math reference: generated by tools/gen_math_reference.py (60-digit decimal). Do not edit.")
    print("# C: mass,ff,wheelbase,track,drivetrain(0 FWD/1 RWD/2 AWD),then integer step counts: " + ",".join(COMPOSE_FIELDS))
    print("# G: redline,tire,gears,speed_kph,torque,final_drive_k(0.01),top_speed_k(0.1),ratio_k(0.01)...")
    print("# A: mass,ff,wheelbase,track,speed_kph,front_N,rear_N")
    for kind, cells in rows:
        print(kind + "," + ",".join(cells))

if __name__ == "__main__":
    main()
