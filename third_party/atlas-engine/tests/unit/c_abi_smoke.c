/* Pure C11 consumer of the public header: proves the header is valid C, that the static library links from a
 * C translation unit, pins struct layouts, and exercises the version-2 API from C.
 * Layout assertions are conditional on `double` being 8-byte aligned inside structs (x86-64, arm64, armhf, s390x
 * ...), so they also run on 32-bit ARM. */
#include "atlas_engine.h"
#include <stddef.h>
#include <stdio.h>
#include <string.h>

#define LAYOUT(cond) _Static_assert(_Alignof(double) != 8 || (cond), #cond)
_Static_assert(sizeof(double) == 8, "double must be IEEE-754 binary64");
_Static_assert(sizeof(int) == 4, "int must be 32 bits");
/* version 1 */
LAYOUT(offsetof(atlas_phase2_vehicle_input, mass_kg) == 0);
LAYOUT(offsetof(atlas_phase2_vehicle_input, front_weight_fraction) == 8);
LAYOUT(offsetof(atlas_phase2_vehicle_input, wheelbase_m) == 16);
LAYOUT(offsetof(atlas_phase2_vehicle_input, track_m) == 24);
LAYOUT(offsetof(atlas_phase2_vehicle_input, tire_diameter_m) == 32);
LAYOUT(offsetof(atlas_phase2_vehicle_input, drivetrain) == 40);
LAYOUT(offsetof(atlas_phase2_vehicle_input, adjustable_aero) == 44);
LAYOUT(offsetof(atlas_phase2_vehicle_input, power_kw) == 48);
LAYOUT(offsetof(atlas_phase2_vehicle_input, torque_nm) == 56);
LAYOUT(sizeof(atlas_phase2_vehicle_input) == 64);
LAYOUT(offsetof(atlas_phase2_tune, spring_front) == 0);
LAYOUT(offsetof(atlas_phase2_tune, brake_pressure) == 160);
LAYOUT(offsetof(atlas_phase2_tune, adjusted_count) == 168);
LAYOUT(sizeof(atlas_phase2_tune) == 176);
/* version 2 (independent of pointer size) */
LAYOUT(offsetof(atlas_adapter_info, game) == 4 && offsetof(atlas_adapter_info, game_name) == 8);
LAYOUT(offsetof(atlas_adapter_info, ranges_verified) == 24 && offsetof(atlas_adapter_info, feature_mask) == 28);
LAYOUT(offsetof(atlas_adapter_info, range_evidence) == 32 && offsetof(atlas_adapter_info, catalog_evidence) == 76);
LAYOUT(offsetof(atlas_adapter_info, range_min) == 80 && offsetof(atlas_adapter_info, range_max) == 168 && sizeof(atlas_adapter_info) == 256);
LAYOUT(offsetof(atlas_gearing_input, gear_count) == 4 && offsetof(atlas_gearing_input, drivetrain) == 8 && offsetof(atlas_gearing_input, reserved) == 12);
LAYOUT(offsetof(atlas_gearing_input, redline_rpm) == 16 && offsetof(atlas_gearing_input, torque_nm) == 40 && sizeof(atlas_gearing_input) == 48);
LAYOUT(offsetof(atlas_gearing_output, final_drive) == 8 && offsetof(atlas_gearing_output, predicted_top_speed_kph) == 16);
LAYOUT(offsetof(atlas_gearing_output, ratios) == 24 && sizeof(atlas_gearing_output) == 88);
LAYOUT(offsetof(atlas_aero_output, active) == 4 && offsetof(atlas_aero_output, front_downforce_n) == 8 && sizeof(atlas_aero_output) == 24);
LAYOUT(offsetof(atlas_share_header, note_count) == 4 && offsetof(atlas_share_header, game) == 8 && offsetof(atlas_share_header, car_id) == 265);
LAYOUT(offsetof(atlas_share_header, engine_version) == 522 && offsetof(atlas_share_header, catalog_version) == 779);
LAYOUT(offsetof(atlas_share_header, reserved) == 1036 && offsetof(atlas_share_header, values) == 1040 && sizeof(atlas_share_header) == 1208);

static int failures = 0;
#define CHECK(x) do { if (!(x)) { ++failures; fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #x); } } while (0)

int main(void) {
  atlas_phase2_vehicle_input in = {1500.0, 0.52, 2.7, 1.6, 0.65, 1, 1, 220.0, 320.0};
  atlas_phase2_tune out;
  char err[64], notes[512];
  memset(&out, 0, sizeof out);
  CHECK(atlas_engine_version() != NULL);
  CHECK(atlas_engine_abi_version() == ATLAS_ENGINE_ABI_VERSION && ATLAS_ENGINE_ABI_VERSION >= 2);
  CHECK(atlas_engine_catalog_count() >= 0);
  CHECK(atlas_phase2_compose_grip_street(&in, &out, err, sizeof err) == 1);
  CHECK(out.brake_pressure > 0.0);
  in.drivetrain = 77;
  CHECK(atlas_phase2_compose_grip_street(&in, &out, err, sizeof err) == 0);
  CHECK(memchr(err, '\0', sizeof err) != NULL);
  in.drivetrain = 1;

  /* adapters and evidence */
  {
    atlas_adapter_info info; int g;
    CHECK(atlas_game_count() == ATLAS_GAME_COUNT);
    for (g = 0; g < ATLAS_GAME_COUNT; ++g) {
      info.struct_size = (int)sizeof info;
      CHECK(atlas_adapter_get_info(g, &info, err, sizeof err) == 1);
      CHECK(info.ranges_verified == 0 && info.range_evidence[ATLAS_RANGE_CAMBER] == ATLAS_EVIDENCE_UNCONFIRMED_FIXTURE);
      CHECK((info.feature_mask & (1u << ATLAS_FEATURE_LAP_ANALYTICS)) == 0u && info.range_min[ATLAS_RANGE_CAMBER] < info.range_max[ATLAS_RANGE_CAMBER]);
    }
    CHECK(strcmp(atlas_game_name(ATLAS_GAME_FM2023), "FM2023") == 0);
  }
  /* compose per game; verified-only mode refuses fixture data */
  CHECK(atlas_compose_grip_street(ATLAS_GAME_FH6, 0, &in, &out, notes, sizeof notes, err, sizeof err) == 1 && out.adjusted_count >= 0);
  CHECK(atlas_compose_grip_street(ATLAS_GAME_FH6, ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES, &in, &out, notes, sizeof notes, err, sizeof err) == 0);
  /* gearing + aero */
  {
    atlas_gearing_input gi; atlas_gearing_output go; atlas_aero_output ao;
    memset(&gi, 0, sizeof gi); gi.struct_size = (int)sizeof gi; gi.gear_count = 6; gi.drivetrain = 1;
    gi.redline_rpm = 7000.0; gi.tire_diameter_m = 0.65; gi.target_speed_kph = 260.0; gi.torque_nm = 320.0;
    memset(&go, 0, sizeof go); go.struct_size = (int)sizeof go;
    CHECK(atlas_gearing_solve(ATLAS_GAME_FH5, &gi, &go, err, sizeof err) == 1 && go.gear_count == 6 && go.ratios[0] > go.ratios[5]);
    memset(&ao, 0, sizeof ao); ao.struct_size = (int)sizeof ao;
    CHECK(atlas_aero_solve(ATLAS_GAME_FH5, &in, 200.0, &ao, err, sizeof err) == 1 && ao.active == 1 && ao.front_downforce_n > 0.0);
  }
  /* share string round trip from C */
  {
    static atlas_share_header h, back;
    const char* notes_in[2] = {"hello", "w\0rld"};
    const size_t lens[2] = {5, 5};
    char text[2048], buf[16]; size_t needed = 0, len = 0; atlas_share_decoded* d = NULL;
    memset(&h, 0, sizeof h); h.struct_size = (int)sizeof h; h.note_count = 2;
    strcpy(h.game, "FH5"); strcpy(h.car_id, "c-1"); strcpy(h.engine_version, "1"); strcpy(h.catalog_version, "v");
    h.values[0] = 12.5; h.values[20] = -0.0;
    CHECK(atlas_share_encode(&h, notes_in, lens, text, sizeof text, &needed, err, sizeof err) == 1 && strlen(text) == needed);
    memset(&back, 0, sizeof back); back.struct_size = (int)sizeof back;
    CHECK(atlas_share_decode(text, needed, &d, &back, err, sizeof err) == 1 && d != NULL && back.note_count == 2 && back.values[0] == 12.5);
    CHECK(atlas_share_decoded_note(d, 1, buf, sizeof buf, &len) == 1 && len == 5 && memcmp(buf, "w\0rld", 5) == 0);
    atlas_share_decoded_free(d);
    CHECK(atlas_share_decode("AT1|broken", 10, &d, &back, err, sizeof err) == 0 && d == NULL);
  }
  printf("c_abi_smoke: %d failures\n", failures);
  return failures ? 1 : 0;
}
