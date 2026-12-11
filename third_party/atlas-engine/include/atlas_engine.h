#pragma once
/* ATLAS-D.B.P engine: public C ABI (C11 / C++ compatible).
 *
 * Contract
 *  - Thread-safe and reentrant: the engine keeps no mutable global state.
 *  - No C++ exception ever crosses this boundary; failures are reported through return values.
 *  - All structs use only IEEE-754 binary64 `double` and 32-bit `int`; layout is pinned by
 *    tests/unit/c_abi_smoke.c on LP64/LLP64 targets.
 *  - Existing struct layouts and function signatures are append-only within one ABI version.
 */
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
/* ABI version 2 is purely additive: every version-1 function and struct is unchanged. Hosts that need the
 * version-2 functions should check atlas_engine_abi_version() >= 2 at run time. */
#define ATLAS_ENGINE_ABI_VERSION 2

const char* atlas_engine_version(void);
/* ABI version of the linked library (see ATLAS_ENGINE_ABI_VERSION). */
int atlas_engine_abi_version(void);
/* Number of vehicles in the embedded catalog, or -1 if the embedded catalog cannot be loaded. */
int atlas_engine_catalog_count(void);

typedef struct atlas_phase2_vehicle_input {
  double mass_kg;                /* [1, 100000]   */
  double front_weight_fraction;  /* [0.05, 0.95]  */
  double wheelbase_m;            /* [0.1, 20]     */
  double track_m;                /* [0.1, 10]     */
  double tire_diameter_m;        /* [0.05, 5]     */
  int drivetrain;                /* 0 = FWD, 1 = RWD, 2 = AWD; any other value is rejected */
  int adjustable_aero;           /* any non-zero value means true */
  double power_kw;               /* [0, 100000]   */
  double torque_nm;              /* [0, 100000]   */
} atlas_phase2_vehicle_input;
typedef struct atlas_phase2_tune {
  double spring_front, spring_rear, ride_front, ride_rear;
  double bump_front, bump_rear, rebound_front, rebound_rear;
  double arb_front, arb_rear, camber_front, camber_rear;
  double toe_front, toe_rear, caster, pressure_front, pressure_rear;
  double diff_accel, diff_decel, brake_balance, brake_pressure;
  int adjusted_count;            /* number of values moved onto a range limit */
} atlas_phase2_tune;

/* Composes a Grip-Street tune. Returns 1 on success, 0 on failure.
 *  - Non-finite or out-of-limit inputs are rejected (never clamped silently).
 *  - On failure `*out` is zeroed and `error` (if non-NULL and error_size > 0) receives a
 *    NUL-terminated, possibly truncated message.
 *  - The result is computed against built-in range tables whose evidence status is reported by
 *    atlas_phase2_range_evidence_status(); it must not be presented as verified game data until
 *    that status says so. */
int atlas_phase2_compose_grip_street(const atlas_phase2_vehicle_input*, atlas_phase2_tune*, char*, size_t);
/* Evidence status of the range tables used by atlas_phase2_compose_grip_street, e.g.
 * "unconfirmed_fixture_only". Static string; never NULL. */
const char* atlas_phase2_range_evidence_status(void);

/* ======================= ABI version 2 ===================================================================
 * Conventions for all version-2 functions: return 1 on success and 0 on failure; `error` handling is as above;
 * no exception crosses the boundary. Version-2 structs start with `int struct_size`:
 *   - input structs: the caller sets struct_size = sizeof(its struct); it must be >= the size of the struct in
 *     the header it was compiled against;
 *   - output structs: the caller sets struct_size = sizeof(its struct); the library writes at most that many
 *     bytes (so a caller built against an older, smaller struct keeps working when fields are appended).
 * Layouts do not depend on pointer size. */
enum { ATLAS_GAME_FH5 = 0, ATLAS_GAME_FH6 = 1, ATLAS_GAME_FM2023 = 2, ATLAS_GAME_COUNT = 3 };
enum { ATLAS_FEATURE_GRIP_STREET_TUNE = 0, ATLAS_FEATURE_GEARING = 1, ATLAS_FEATURE_AERO = 2, ATLAS_FEATURE_SHARE_STRING = 3,
       ATLAS_FEATURE_CATALOG_LOOKUP = 4, ATLAS_FEATURE_LAP_ANALYTICS = 5, ATLAS_FEATURE_COUNT = 6 };
enum { ATLAS_EVIDENCE_MISSING = 0, ATLAS_EVIDENCE_UNCONFIRMED_FIXTURE = 1, ATLAS_EVIDENCE_VERIFIED = 2 };
enum { ATLAS_RANGE_SPRING = 0, ATLAS_RANGE_RIDE_HEIGHT = 1, ATLAS_RANGE_DAMPER = 2, ATLAS_RANGE_ARB = 3, ATLAS_RANGE_CAMBER = 4,
       ATLAS_RANGE_TOE = 5, ATLAS_RANGE_CASTER = 6, ATLAS_RANGE_PRESSURE = 7, ATLAS_RANGE_DIFFERENTIAL = 8,
       ATLAS_RANGE_BRAKE_BALANCE = 9, ATLAS_RANGE_BRAKE_PRESSURE = 10, ATLAS_RANGE_COUNT = 11 };
enum { ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES = 1 };
enum { ATLAS_SHARE_MAX_NOTES = 256, ATLAS_SHARE_MAX_NOTE_BYTES = 4096, ATLAS_SHARE_TEXT_FIELD_BYTES = 257 };

int atlas_game_count(void);
const char* atlas_game_name(int game);            /* NULL for an invalid game */
const char* atlas_feature_name(int feature);      /* NULL if invalid; snake_case key, e.g. "grip_street_tune" */
const char* atlas_evidence_name(int evidence);    /* "missing" | "unconfirmed_fixture" | "verified"; NULL if invalid */
const char* atlas_range_field_name(int field);    /* tuning-page item key, e.g. "caster"; NULL if invalid */

/* What the engine knows about a game, including how much of it is verified. */
typedef struct atlas_adapter_info {
  int struct_size;
  int game;
  char game_name[16];
  int ranges_verified;                    /* 1 only if every range has verified evidence */
  unsigned int feature_mask;              /* bit (1 << ATLAS_FEATURE_x) set = supported */
  int range_evidence[ATLAS_RANGE_COUNT];  /* ATLAS_EVIDENCE_* per tuning range */
  int catalog_evidence;                   /* ATLAS_EVIDENCE_* of the vehicle catalog */
  double range_min[ATLAS_RANGE_COUNT];
  double range_max[ATLAS_RANGE_COUNT];
} atlas_adapter_info;
int atlas_adapter_get_info(int game, atlas_adapter_info* out, char* error, size_t error_size);

/* Grip-Street tune for a game. flags: 0 or ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES (refuse unless every range of the
 * game is verified; any unknown flag bit is rejected). `notes` (optional) receives the adjustment notes separated
 * by '\n', NUL-terminated and truncated to notes_size. Limits and failure behaviour as for the version-1 call. */
int atlas_compose_grip_street(int game, unsigned int flags, const atlas_phase2_vehicle_input* in, atlas_phase2_tune* out,
                              char* notes, size_t notes_size, char* error, size_t error_size);

typedef struct atlas_gearing_input {
  int struct_size;
  int gear_count;          /* 2..8 */
  int drivetrain;          /* 0 FWD, 1 RWD, 2 AWD (currently unused by the solver, still validated) */
  int reserved;            /* must be 0 */
  double redline_rpm;      /* [100, 100000] */
  double tire_diameter_m;  /* [0.05, 5] */
  double target_speed_kph; /* [1, 2000] */
  double torque_nm;        /* (0, 100000] */
} atlas_gearing_input;
typedef struct atlas_gearing_output {
  int struct_size;
  int gear_count;
  double final_drive;
  double predicted_top_speed_kph;
  double ratios[8];        /* first gear_count entries are valid, strictly descending */
} atlas_gearing_output;
int atlas_gearing_solve(int game, const atlas_gearing_input* in, atlas_gearing_output* out, char* error, size_t error_size);

typedef struct atlas_aero_output {
  int struct_size;
  int active;              /* 0 when the vehicle has no adjustable aero (downforce values are then 0) */
  double front_downforce_n;
  double rear_downforce_n;
} atlas_aero_output;
int atlas_aero_solve(int game, const atlas_phase2_vehicle_input* in, double target_speed_kph, atlas_aero_output* out, char* error, size_t error_size);

/* AT1 share strings (format: docs/SERIALIZATION.md). */
typedef struct atlas_share_header {
  int struct_size;
  int note_count;                                   /* 0..ATLAS_SHARE_MAX_NOTES */
  char game[ATLAS_SHARE_TEXT_FIELD_BYTES];          /* NUL-terminated, 1..256 bytes, no '|' ',' or control characters */
  char car_id[ATLAS_SHARE_TEXT_FIELD_BYTES];
  char engine_version[ATLAS_SHARE_TEXT_FIELD_BYTES];
  char catalog_version[ATLAS_SHARE_TEXT_FIELD_BYTES];
  char reserved[4];                                 /* must be zero */
  double values[21];                                /* spring_front .. brake_pressure, atlas_phase2_tune order */
} atlas_share_header;
/* Encodes header + notes (notes[i] has note_lens[i] raw bytes, up to ATLAS_SHARE_MAX_NOTE_BYTES each). The text is
 * written NUL-terminated to `out` if it fits; `*needed` (optional) always receives the text length without the NUL.
 * If out_size <= needed the call fails with "output buffer too small" and writes nothing: size, call again. */
int atlas_share_encode(const atlas_share_header* header, const char* const* notes, const size_t* note_lens,
                       char* out, size_t out_size, size_t* needed, char* error, size_t error_size);
typedef struct atlas_share_decoded atlas_share_decoded;  /* opaque; owns the decoded notes */
/* Decodes text[0..length). On success *out_handle receives a handle (release with atlas_share_decoded_free) and
 * `header` (optional) is filled; on failure *out_handle is NULL. Notes are read with atlas_share_decoded_note. */
int atlas_share_decode(const char* text, size_t length, atlas_share_decoded** out_handle, atlas_share_header* header,
                       char* error, size_t error_size);
/* Copies up to buf_size bytes of note `index` into buf (raw bytes, NOT NUL-terminated); *length (optional) receives
 * the full note length. Returns 0 for a NULL handle or an index outside [0, note_count). */
int atlas_share_decoded_note(const atlas_share_decoded* handle, int index, char* buf, size_t buf_size, size_t* length);
void atlas_share_decoded_free(atlas_share_decoded* handle);  /* NULL-safe */
#ifdef __cplusplus
}
#endif
