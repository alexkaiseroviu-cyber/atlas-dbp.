#include "test_support.hpp"
#include "atlas_engine.h"
#include <cmath>
#include <cstring>

namespace {

atlas_phase2_vehicle_input sample_input() {
  atlas_phase2_vehicle_input v{};
  v.mass_kg = 1400;
  v.front_weight_fraction = 0.55;
  v.wheelbase_m = 2.7;
  v.track_m = 1.6;
  v.tire_diameter_m = 0.66;
  v.drivetrain = 1;
  v.adjustable_aero = 1;
  v.power_kw = 300;
  v.torque_nm = 450;
  return v;
}

void abi_version_is_three() {
  CHECK(atlas_engine_abi_version() >= 3);
  CHECK(ATLAS_ENGINE_ABI_VERSION >= 4);
  CHECK(atlas_engine_abi_version() == ATLAS_ENGINE_ABI_VERSION);
  CHECK(atlas_discipline_count() == ATLAS_DISCIPLINE_COUNT);
  CHECK(std::strcmp(atlas_discipline_name(ATLAS_DISCIPLINE_DRAG), "drag") == 0);
  CHECK(atlas_discipline_name(-1) == nullptr);
  CHECK(atlas_discipline_name(99) == nullptr);
  CHECK(std::strcmp(atlas_parameter_name(ATLAS_PARAM_SPRING_FRONT), "spring_front") == 0);
  CHECK(atlas_parameter_name(-1) == nullptr);
  CHECK(atlas_parameter_name(ATLAS_PARAM_COUNT) == nullptr);
  CHECK(std::strcmp(atlas_availability_name(ATLAS_AVAIL_PHYSICAL_ONLY), "physical_only") == 0);
  CHECK(atlas_availability_name(99) == nullptr);
  CHECK(std::strcmp(atlas_confidence_name(ATLAS_CONFIDENCE_MEDIUM), "medium") == 0);
  CHECK(atlas_confidence_name(-1) == nullptr);
  CHECK(std::strcmp(atlas_evidence_name(ATLAS_EVIDENCE_UNVERIFIED), "unverified") == 0);
  CHECK(std::strcmp(atlas_feature_name(ATLAS_FEATURE_TUNING_INTELLIGENCE), "tuning_intelligence") == 0);
}

void recommend_tune_fills_partial_result() {
  atlas_recommend_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.game = ATLAS_GAME_FH5;
  in.discipline = ATLAS_DISCIPLINE_CIRCUIT;
  in.vehicle = sample_input();
  in.has_cg_height = 1;
  in.cg_height_m = 0.5;
  in.has_target_speed = 1;
  in.target_speed_kph = 250;
  in.has_redline = 1;
  in.redline_rpm = 7500;
  in.gear_count = 6;
  in.flags = ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS;
  in.upgrade_compatibility = 0;
  atlas_recommend_result out{};
  out.struct_size = static_cast<int>(sizeof(out));
  char error[256] = {};
  CHECK(atlas_recommend_tune(&in, &out, error, sizeof error));
  CHECK(out.status == ATLAS_RECOMMEND_PARTIAL);
  CHECK(out.ranges_verified == 0);
  CHECK(out.physical_analysis_complete == 1);
  CHECK(out.parameter_count > 0);
  CHECK(out.summary[0] != '\0');
  bool saw_physical = false;
  for (int i = 0; i < out.parameter_count; ++i) {
    if (out.parameters[i].availability == ATLAS_AVAIL_PHYSICAL_ONLY) saw_physical = true;
    CHECK(std::isfinite(out.parameters[i].proposed_value) || out.parameters[i].has_proposed == 0);
  }
  CHECK(saw_physical);
}

void recommend_rejects_null_and_nan() {
  atlas_recommend_result out{};
  out.struct_size = static_cast<int>(sizeof(out));
  char error[256] = {};
  CHECK(!atlas_recommend_tune(nullptr, &out, error, sizeof error));
  atlas_recommend_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.game = ATLAS_GAME_FH5;
  in.discipline = ATLAS_DISCIPLINE_ROAD;
  in.vehicle = sample_input();
  in.vehicle.mass_kg = std::nan("");
  CHECK(!atlas_recommend_tune(&in, &out, error, sizeof error));
  CHECK(error[0] != '\0');
}

void recommend_rejects_invalid_discipline_and_zeroes_output() {
  atlas_recommend_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.game = ATLAS_GAME_FH5;
  in.discipline = 99;
  in.vehicle = sample_input();
  atlas_recommend_result out{};
  out.struct_size = static_cast<int>(sizeof(out));
  out.status = 123;
  out.parameter_count = 7;
  char error[256] = {};
  CHECK(!atlas_recommend_tune(&in, &out, error, sizeof error));
  CHECK(std::strstr(error, "discipline") != nullptr);
  CHECK(out.status == 0);
  CHECK(out.parameter_count == 0);
  CHECK(out.summary[0] == '\0');
}

void recommend_incompatible_upgrade_unavailable() {
  atlas_recommend_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.game = ATLAS_GAME_FH5;
  in.discipline = ATLAS_DISCIPLINE_DRAG;
  in.vehicle = sample_input();
  in.upgrade_compatibility = 2;
  atlas_recommend_result out{};
  out.struct_size = static_cast<int>(sizeof(out));
  char error[256] = {};
  CHECK(atlas_recommend_tune(&in, &out, error, sizeof error));
  CHECK(out.status == ATLAS_RECOMMEND_UNAVAILABLE);
  CHECK(out.rejection_reason[0] != '\0');
}

void gearing_analyze_extends_solver() {
  atlas_gearing_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.gear_count = 6;
  in.drivetrain = 1;
  in.reserved = 0;
  in.redline_rpm = 7500;
  in.tire_diameter_m = 0.66;
  in.target_speed_kph = 280;
  in.torque_nm = 450;
  atlas_gearing_analysis out{};
  out.struct_size = static_cast<int>(sizeof(out));
  char error[256] = {};
  CHECK(atlas_gearing_analyze(ATLAS_GAME_FH5, &in, &out, error, sizeof error));
  CHECK(out.gear_count == 6);
  CHECK(out.final_drive > 0.0);
  CHECK(out.overall[0] > out.overall[5]);
  CHECK(out.speed_at_redline_kph[0] < out.speed_at_redline_kph[5]);
  CHECK(out.notes[0] != '\0');
}

void gearing_analyze_rejects_invalid() {
  atlas_gearing_input in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.gear_count = 1;
  in.drivetrain = 1;
  in.redline_rpm = 7500;
  in.tire_diameter_m = 0.66;
  in.target_speed_kph = 280;
  in.torque_nm = 450;
  atlas_gearing_analysis out{};
  out.struct_size = static_cast<int>(sizeof(out));
  char error[256] = {};
  CHECK(!atlas_gearing_analyze(ATLAS_GAME_FH5, &in, &out, error, sizeof error));
}

void adapter_reports_tuning_intelligence_feature() {
  atlas_adapter_info info{};
  info.struct_size = static_cast<int>(sizeof(info));
  char error[256] = {};
  CHECK(atlas_adapter_get_info(ATLAS_GAME_FH5, &info, error, sizeof error));
  CHECK((info.feature_mask & (1u << ATLAS_FEATURE_TUNING_INTELLIGENCE)) != 0u);
}

}  // namespace

int main() {
  abi_version_is_three();
  recommend_tune_fills_partial_result();
  recommend_rejects_null_and_nan();
  recommend_rejects_invalid_discipline_and_zeroes_output();
  recommend_incompatible_upgrade_unavailable();
  gearing_analyze_extends_solver();
  gearing_analyze_rejects_invalid();
  adapter_reports_tuning_intelligence_feature();
  return atlas_test::finish("abi_v3_tests");
}
