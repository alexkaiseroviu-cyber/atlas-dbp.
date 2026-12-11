# Serialization specifications

## 1. AT1 share string (version 1) — unchanged by the audit

```
AT1|<game>|<car_id>|<engine_version>|<catalog_version>|<v0>,<v1>,...,<v20>|<notes>
```
* Exactly 7 `|`-separated fields. Field 0 is the literal `AT1` (case-sensitive).
* `game`, `car_id`, `engine_version`, `catalog_version`: 1-256 bytes, no `|`, `,`, ASCII control characters or DEL.
* Tune values: exactly 21 comma-separated tokens, each exactly 16 hex digits = the big-endian text of the IEEE-754
  binary64 bit pattern. Order: spring_front, spring_rear, ride_front, ride_rear, bump_front, bump_rear, rebound_front,
  rebound_rear, arb_front, arb_rear, camber_front, camber_rear, toe_front, toe_rear, caster, pressure_front,
  pressure_rear, diff_accel, diff_decel, brake_balance, brake_pressure. NaN and infinities are rejected; `-0.0`,
  subnormals and extrema are preserved bit-for-bit.
* Notes: `-` for no notes; otherwise comma-separated items, each the hex encoding of the note's raw bytes (an empty note
  is an empty item). At most 256 notes, 4096 bytes each.
* Total length at most 1,048,576 bytes (exactly this length is accepted, one more is rejected).
* **Canonical form:** the encoder emits lowercase hex only. The decoder also accepts uppercase hex digits, so
  `encode(decode(x)) == x` holds for canonical `x` and canonicalises otherwise. Whitespace, trailing newlines and other
  versions (`AT0`, `AT2`, `at1`) are rejected. Decoding is transactional.
* **Compatibility:** the audit changed no byte of this format; every string produced by the Phase 5 encoder still decodes.
  Incompatible future changes must use a new version token. Independent reference vector:
  `tests/golden/at1-reference-tune.txt`, derived by `tools/gen_golden_vectors.py` without engine code.

The C ABI exposes the codec as `atlas_share_encode` / `atlas_share_decode` (`docs/API.md`); strings travel as length-delimited text,
notes as raw byte ranges.

## 2. ATC2 binary catalog (version 1) — layout unchanged by the audit

All integers little-endian `u32`; `blob` = `u32 length` + bytes.
```
"ATC2" | u32 version=1 | blob game | blob catalog_version | blob verified_patch | u32 vehicle_count
vehicle*: blob id | blob make | blob model | blob category | blob raw_fields(JSON object text) |
          u32 source_count | (blob name | blob url)*
```
Validation (identical in `load_binary`, `write_binary` and `load_json`): `game` and `catalog_version` non-empty;
`verified_patch` may be empty; all text well-formed UTF-8 without NUL; at most 100,000 vehicles; per vehicle non-empty id,
make, model, category; at least 2 and at most 100 sources with non-empty names/URLs, pairwise distinct names and URLs;
`raw_fields` a complete JSON object nested at most 64 containers deep; ids unique across the catalog; no trailing bytes.
The format is canonical: an accepted file re-serialises byte-identically.

**Migration:** `load_binary` previously accepted files violating these rules (for example vehicles with fewer than two
sources). Files written by the Phase 5 `write_binary` from a catalog that came from `load_json` remain loadable. Files
that relied on the missing checks are now rejected and must be regenerated from JSON.

## 3. Catalog JSON (`data/catalog-src/<game>/catalog.json`)

Strict RFC 8259 JSON. Top level: `game`, `catalog_version`, `verified_patch`, `vehicles` (all required, no duplicates, no
unknown keys). Vehicle: `id`, `make`, `model`, `category`, `sources[{name,url}]`, optional `fields` (must be an object,
stored as raw text; `"UNKNOWN"` values are allowed and must never be treated as numbers). Strings accept `\uXXXX`
escapes (surrogate pairs validated; lone surrogates and `\u0000` rejected) and raw UTF-8 (validated). Duplicate keys,
trailing commas, malformed numbers/literals and nesting deeper than 64 are rejected with an error message.
