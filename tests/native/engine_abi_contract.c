#include "atlas_engine.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

#define CHECK(condition, message) do { if (!(condition)) { fprintf(stderr, "FAIL: %s\\n", message); return 1; } } while (0)

int main(void) {
  CHECK(atlas_engine_abi_version() >= ATLAS_ENGINE_ABI_VERSION, "ABI v4 required");
  CHECK(strcmp(atlas_engine_version(), "0.9.0-engineering-abi4") == 0, "unexpected engine version");
  CHECK(atlas_discipline_count() == ATLAS_DISCIPLINE_COUNT, "discipline count");
  CHECK(strcmp(atlas_feature_name(ATLAS_FEATURE_TUNING_INTELLIGENCE), "tuning_intelligence") == 0, "tuning intelligence feature");
  CHECK(atlas_game_count() == ATLAS_GAME_COUNT, "documented game count");
  CHECK(atlas_engine_catalog_count() == 0, "current embedded production catalog must remain empty");
  CHECK(strcmp(atlas_phase2_range_evidence_status(), "unconfirmed_fixture_only") == 0,
        "legacy solver must identify its fixture-only range evidence");

  const unsigned int prohibited_features = (1u << ATLAS_FEATURE_CATALOG_LOOKUP) |
                                            (1u << ATLAS_FEATURE_LAP_ANALYTICS);
  for (int game = 0; game < ATLAS_GAME_COUNT; ++game) {
    atlas_adapter_info info = {0};
    info.struct_size = (int)sizeof(info);
    info.game = game;
    char error[512] = {0};
    CHECK(atlas_adapter_get_info(game, &info, error, sizeof(error)) == 1, "adapter metadata call");
    CHECK(info.ranges_verified == 0, "fixture ranges must not become verified");
    CHECK(info.catalog_evidence == ATLAS_EVIDENCE_MISSING, "catalog evidence remains missing");
    CHECK((info.feature_mask & prohibited_features) == 0, "no catalog lookup or lap analytics API");
    for (int range = 0; range < ATLAS_RANGE_COUNT; ++range) {
      CHECK(info.range_evidence[range] == ATLAS_EVIDENCE_UNCONFIRMED_FIXTURE,
            "all current per-game range evidence is fixture-only");
    }

    atlas_phase2_vehicle_input input = {1500.0, 0.55, 2.7, 1.6, 0.68, 2, 1, 400.0, 600.0};
    atlas_phase2_tune output = {0};
    char notes[4096] = {0};
    CHECK(atlas_compose_grip_street(game, 0, &input, &output, notes, sizeof(notes), error, sizeof(error)) == 1,
          "explicit fixture-only compose should exercise the real solver");
    CHECK(strcmp(atlas_phase2_range_evidence_status(), "unconfirmed_fixture_only") == 0,
          "solver evidence status must stay fixture-only");
    CHECK(isfinite(output.spring_front) && isfinite(output.spring_rear) &&
          isfinite(output.brake_balance) && isfinite(output.brake_pressure), "finite output values");

    memset(error, 0, sizeof(error));
    CHECK(atlas_compose_grip_street(game, ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES, &input, &output,
                                    notes, sizeof(notes), error, sizeof(error)) == 0,
          "production mode must refuse unconfirmed fixture ranges");
    CHECK(error[0] != '\\0', "verified-range refusal includes an error message");
  }

  atlas_phase2_vehicle_input invalid = {NAN, 0.55, 2.7, 1.6, 0.68, 2, 0, 400.0, 600.0};
  atlas_phase2_tune failed = {0};
  failed.spring_front = 1.0;
  char error[512] = {0};
  CHECK(atlas_compose_grip_street(ATLAS_GAME_FH5, 0, &invalid, &failed, NULL, 0, error, sizeof(error)) == 0,
        "non-finite input must be rejected");
  CHECK(error[0] != '\\0', "invalid input includes an error message");
  CHECK(failed.spring_front == 0.0 && failed.adjusted_count == 0, "failed output is zeroed");

  puts("ATLAS app C ABI contract: passed (ABI v4; real library; all three game adapters; fixture evidence and refusal gates)");
  return 0;
}
