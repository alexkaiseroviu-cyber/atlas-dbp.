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
/* ABI version 4 is additive. Every version-1, version-2, and version-3 function and struct is unchanged.
 * Hosts select features with atlas_engine_abi_version() >= 2, >= 3, or >= 4 at run time. */
#define ATLAS_ENGINE_ABI_VERSION 4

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
       ATLAS_FEATURE_CATALOG_LOOKUP = 4, ATLAS_FEATURE_LAP_ANALYTICS = 5, ATLAS_FEATURE_TUNING_INTELLIGENCE = 6,
       ATLAS_FEATURE_COUNT = 7 };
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

/* ======================= ABI version 3 — Tuning Intelligence Engine =====================================
 * Physical domain analysis + evidence-gated recommendation pipeline. Game-slider recommendations are never
 * invented: when verified ranges are missing, findings are marked physical_only or evidence_insufficient. */
enum {
  ATLAS_DISCIPLINE_ROAD = 0,
  ATLAS_DISCIPLINE_CIRCUIT = 1,
  ATLAS_DISCIPLINE_STREET = 2,
  ATLAS_DISCIPLINE_DRAG = 3,
  ATLAS_DISCIPLINE_DRIFT = 4,
  ATLAS_DISCIPLINE_OFF_ROAD = 5,
  ATLAS_DISCIPLINE_CROSS_COUNTRY = 6,
  ATLAS_DISCIPLINE_RALLY = 7,
  ATLAS_DISCIPLINE_SPEED = 8,
  ATLAS_DISCIPLINE_COUNT = 9
};
enum {
  ATLAS_CONFIDENCE_NONE = 0,
  ATLAS_CONFIDENCE_LOW = 1,
  ATLAS_CONFIDENCE_MEDIUM = 2,
  ATLAS_CONFIDENCE_HIGH = 3
};
enum {
  ATLAS_AVAIL_AVAILABLE = 0,
  ATLAS_AVAIL_PHYSICAL_ONLY = 1,
  ATLAS_AVAIL_EVIDENCE_INSUFFICIENT = 2,
  ATLAS_AVAIL_UNSUPPORTED = 3,
  ATLAS_AVAIL_INVALID_INPUT = 4,
  ATLAS_AVAIL_NOT_APPLICABLE = 5
};
enum {
  ATLAS_EVIDENCE_USER_ENTERED = 3,
  ATLAS_EVIDENCE_UNVERIFIED = 4,
  ATLAS_EVIDENCE_UNSUPPORTED = 5
};
enum {
  ATLAS_PARAM_PRESSURE_FRONT = 0,
  ATLAS_PARAM_PRESSURE_REAR = 1,
  ATLAS_PARAM_SPRING_FRONT = 2,
  ATLAS_PARAM_SPRING_REAR = 3,
  ATLAS_PARAM_RIDE_FRONT = 4,
  ATLAS_PARAM_RIDE_REAR = 5,
  ATLAS_PARAM_BUMP_FRONT = 6,
  ATLAS_PARAM_BUMP_REAR = 7,
  ATLAS_PARAM_REBOUND_FRONT = 8,
  ATLAS_PARAM_REBOUND_REAR = 9,
  ATLAS_PARAM_ARB_FRONT = 10,
  ATLAS_PARAM_ARB_REAR = 11,
  ATLAS_PARAM_CAMBER_FRONT = 12,
  ATLAS_PARAM_CAMBER_REAR = 13,
  ATLAS_PARAM_TOE_FRONT = 14,
  ATLAS_PARAM_TOE_REAR = 15,
  ATLAS_PARAM_CASTER = 16,
  ATLAS_PARAM_DIFF_ACCEL = 17,
  ATLAS_PARAM_DIFF_DECEL = 18,
  ATLAS_PARAM_DIFF_CENTER = 19,
  ATLAS_PARAM_BRAKE_BALANCE = 20,
  ATLAS_PARAM_BRAKE_PRESSURE = 21,
  ATLAS_PARAM_FINAL_DRIVE = 22,
  ATLAS_PARAM_AERO_FRONT = 23,
  ATLAS_PARAM_AERO_REAR = 24,
  ATLAS_PARAM_COUNT = 25
};
enum {
  ATLAS_RECOMMEND_SUCCESS = 0,
  ATLAS_RECOMMEND_PARTIAL = 1,
  ATLAS_RECOMMEND_UNAVAILABLE = 2,
  ATLAS_RECOMMEND_ERROR = 3
};
enum {
  ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS = 1
};
enum { ATLAS_RECOMMEND_MAX_PARAMS = 32, ATLAS_RECOMMEND_MAX_WARNINGS = 8, ATLAS_RECOMMEND_TEXT = 192, ATLAS_RECOMMEND_SUMMARY = 512 };

int atlas_discipline_count(void);
const char* atlas_discipline_name(int discipline);
const char* atlas_confidence_name(int confidence);
const char* atlas_availability_name(int availability);
const char* atlas_parameter_name(int parameter_id);

typedef struct atlas_setup_values {
  int struct_size;
  double values[21];     /* atlas_phase2_tune field order */
  int has_value[21];     /* non-zero => values[i] is present */
  int gear_count;        /* 0 if gearing absent; else 2..8 */
  double gear_ratios[8];
  double final_drive;
  int has_gearing;
  double aero_front_n;
  double aero_rear_n;
  int has_aero;
  double diff_center;
  int has_diff_center;
} atlas_setup_values;

typedef struct atlas_recommend_input {
  int struct_size;
  int game;                              /* ATLAS_GAME_* */
  int discipline;                        /* ATLAS_DISCIPLINE_* */
  atlas_phase2_vehicle_input vehicle;
  double cg_height_m;                    /* used only when has_cg_height != 0 */
  int has_cg_height;
  double tire_temp_front_c;
  double tire_temp_rear_c;
  int has_tire_temps;
  atlas_setup_values baseline;
  int has_baseline;
  double target_speed_kph;
  int has_target_speed;
  double redline_rpm;
  int has_redline;
  int gear_count;                        /* 0 => default 6 when gearing analysis runs */
  unsigned int flags;                    /* ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS */
  int upgrade_compatibility;             /* 0 ok, 1 unknown, 2 verified incompatible */
  int reserved;
} atlas_recommend_input;

typedef struct atlas_parameter_result {
  int parameter_id;
  double current_value;
  double proposed_value;
  int has_current;
  int has_proposed;
  int evidence;                          /* ATLAS_EVIDENCE_* including v3 extensions */
  int confidence;                        /* ATLAS_CONFIDENCE_* */
  int availability;                      /* ATLAS_AVAIL_* */
  char unit[32];
  char explanation[ATLAS_RECOMMEND_TEXT];
  char expected_effect[ATLAS_RECOMMEND_TEXT];
  char warning[ATLAS_RECOMMEND_TEXT];
} atlas_parameter_result;

typedef struct atlas_recommend_result {
  int struct_size;
  int status;                            /* ATLAS_RECOMMEND_* */
  int ranges_verified;
  int physical_analysis_complete;
  int parameter_count;
  atlas_parameter_result parameters[ATLAS_RECOMMEND_MAX_PARAMS];
  int warning_count;
  char warnings[ATLAS_RECOMMEND_MAX_WARNINGS][ATLAS_RECOMMEND_TEXT];
  char summary[ATLAS_RECOMMEND_SUMMARY];
  char rejection_reason[ATLAS_RECOMMEND_TEXT];
} atlas_recommend_result;

/* Runs the Phase 5 recommendation pipeline. Returns 1 when a result struct was filled (including
 * Partial/Unavailable statuses), 0 only for hard errors (null args / exception). On hard error,
 * *out is zeroed when non-NULL. */
int atlas_recommend_tune(const atlas_recommend_input* in, atlas_recommend_result* out, char* error, size_t error_size);

typedef struct atlas_gearing_analysis {
  int struct_size;
  int gear_count;
  double final_drive;
  double predicted_top_speed_kph;
  double ratios[8];
  double overall[8];
  double speed_at_redline_kph[8];
  double rpm_at_target_speed[8];
  double spacing_ratio[7];
  double mean_spacing;
  double spacing_spread;
  int traction_warning;
  int power_band_warning;
  char notes[ATLAS_RECOMMEND_SUMMARY];
} atlas_gearing_analysis;

/* Extended kinematic gearing analysis. Uses the existing gearing solver for ratio proposals, then
 * derives overall ratios, speed-per-gear, RPM windows, and spacing metrics.
 * Ratio proposals from this call remain the legacy heuristic synthesizer. They are not a validated
 * optimum. Supply real ratios to atlas_engineering_eval (ATLAS_ENG_GEARING_KINEMATICS). */
int atlas_gearing_analyze(int game, const atlas_gearing_input* in, atlas_gearing_analysis* out, char* error, size_t error_size);

/* ======================= ABI version 4 — engineering model ==============================================
 * Packed evaluation. The host fills `values` and per-slot provenance `states`. The library never
 * invents a missing coefficient. `ok` is 1 when the request was interpreted, including partial
 * results; 0 is reserved for null arguments, a bad struct_size, or an unknown op.
 *
 * Provenance states:
 *   0 verified, 1 user_entered, 2 measured, 3 estimated, 4 unverified,
 *   5 missing, 6 unsupported, 7 conflicted.
 * Classification:
 *   0 verified_game (not produced by these physical ops),
 *   1 calibrated_game (not produced here),
 *   2 physical_analysis, 3 engineering_heuristic, 4 insufficient,
 *   5 unsupported, 6 not_applicable, 7 invalid_input.
 *
 * Slot layouts are part of the ABI. See docs/ENGINEERING-CORE.md. */
enum {
  ATLAS_PROVENANCE_VERIFIED = 0,
  ATLAS_PROVENANCE_USER_ENTERED = 1,
  ATLAS_PROVENANCE_MEASURED = 2,
  ATLAS_PROVENANCE_ESTIMATED = 3,
  ATLAS_PROVENANCE_UNVERIFIED = 4,
  ATLAS_PROVENANCE_MISSING = 5,
  ATLAS_PROVENANCE_UNSUPPORTED = 6,
  ATLAS_PROVENANCE_CONFLICTED = 7
};
enum {
  ATLAS_CLASS_VERIFIED_GAME = 0,
  ATLAS_CLASS_CALIBRATED_GAME = 1,
  ATLAS_CLASS_PHYSICAL_ANALYSIS = 2,
  ATLAS_CLASS_ENGINEERING_HEURISTIC = 3,
  ATLAS_CLASS_INSUFFICIENT = 4,
  ATLAS_CLASS_UNSUPPORTED = 5,
  ATLAS_CLASS_NOT_APPLICABLE = 6,
  ATLAS_CLASS_INVALID_INPUT = 7
};
enum {
  ATLAS_ENG_DYNAMIC_PRESSURE = 1,
  ATLAS_ENG_AERO_FORCE = 2,
  ATLAS_ENG_TIRE = 3,
  ATLAS_ENG_SUSPENSION = 4,
  ATLAS_ENG_LONGITUDINAL_TRANSFER = 5,
  ATLAS_ENG_LATERAL_TRANSFER = 6,
  ATLAS_ENG_WHEEL_FORCE = 7,
  ATLAS_ENG_GEARING_KINEMATICS = 8,
  ATLAS_ENG_BICYCLE_SIM = 9,
  ATLAS_ENG_DOUBLE_TRACK_SIM = 10,
  ATLAS_ENG_LONGITUDINAL_SIM = 11,
  ATLAS_ENG_PARETO = 12,
  ATLAS_ENG_CALIBRATE = 13,
  ATLAS_ENG_OPTIMIZE_GEARS = 14
};
enum { ATLAS_ENG_VALUE_CAP = 48, ATLAS_ENG_OUT_CAP = 24 };

typedef struct atlas_eng_request {
  int struct_size;
  int op;
  int n_values;
  double values[ATLAS_ENG_VALUE_CAP];
  int states[ATLAS_ENG_VALUE_CAP];
} atlas_eng_request;

typedef struct atlas_eng_result {
  int struct_size;
  int ok;
  int classification;
  int n_out;
  double values_out[ATLAS_ENG_OUT_CAP];
  int present[ATLAS_ENG_OUT_CAP];
  int evidence[ATLAS_ENG_OUT_CAP];
  char model_version[32];
  char explanation[320];
  char limitations[320];
  char error[192];
} atlas_eng_result;

int atlas_engineering_eval(const atlas_eng_request* in, atlas_eng_result* out, char* error, size_t error_size);
/* Migrate a v1/v2 vehicle input into an ATLAS-ENG1 document. Known fields are user_entered.
 * The single track width is copied to both axles and marked estimated. CG height is missing.
 * No specification is invented. */
int atlas_vehicle_migrate_phase2(const atlas_phase2_vehicle_input* in, char* out, size_t out_size, size_t* needed,
                                 char* error, size_t error_size);
/* Parse an ATLAS-ENG1 document and write its canonical form. Duplicate keys become conflicted. */
int atlas_vehicle_document_check(const char* text, size_t length, char* report, size_t report_size,
                                 char* error, size_t error_size);

#ifdef __cplusplus
}
#endif
