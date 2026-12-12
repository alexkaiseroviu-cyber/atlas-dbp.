#!/usr/bin/env python3
"""Independent derivation of the AT1 reference vector (no engine code involved).

AT1 layout:  AT1|game|car|engine_version|catalog_version|21 doubles (16-hex IEEE-754 big-endian
bit patterns, comma separated)|notes (comma separated lowercase hex of the raw bytes, or '-')
Run:  python3 tools/gen_golden_vectors.py > tests/golden/at1-reference-tune.txt
"""
import struct

VALUES = [  # order = spring_front .. brake_pressure (21 values)
    1.0, -0.0, 5e-324, 1.7976931348623157e308, 2.2250738585072014e-308, 0.1, 100.0,
    -3.5, 255.5, 1e-9, -1e-300, 123456789.125, 0.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0,
]
NOTES = [b"adjusted to configured range limit", b"", "\u00e9".encode("utf-8"), b"a,b|c", bytes([0, 255, 10])]

def hex64(x: float) -> str:
    return struct.pack(">d", x).hex()

assert len(VALUES) == 21
line = "|".join([
    "AT1", "FH5", "car-ref", "1", "cat-ref",
    ",".join(hex64(v) for v in VALUES),
    ",".join(n.hex() for n in NOTES),
])
print(line)
