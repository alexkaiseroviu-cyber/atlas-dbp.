#include "test_support.hpp"
#include "dynamics.hpp"
#include "disciplines.hpp"
#include "domains.hpp"
#include "recommend.hpp"
#include "phase2.hpp"
#include "phase3.hpp"
#include <cmath>
#include <limits>
#include <vector>

namespace {

atlas::phase2::VehicleInput sample_vehicle() {
  atlas::phase2::VehicleInput v{};
  v.mass_kg = 1400.0;
  v.front_weight_fraction = 0.55;
  v.wheelbase_m = 2.7;
  v.track_m = 1.6;
  v.tire_diameter_m = 0.66;
  v.drivetrain = atlas::phase2::Drivetrain::RWD;
  v.adjustable_aero = true;
  v.power_kw = 300.0;
  v.torque_nm = 450.0;
  return v;
}

void chassis_and_frequencies() {
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.5, true, chassis, e));
  CHECK(std::fabs(chassis.weights.front_axle_n - 1400.0 * 9.80665 * 0.55) < 1e-6);
  double hz = 0.0;
  const double mf = chassis.weights.front_corner_n / atlas::m2::kGravity;
  CHECK(atlas::m2::ride_frequency_hz(40000.0, mf, hz, e));
  CHECK(hz > 0.5 && hz < 5.0);
  double cc = 0.0;
  CHECK(atlas::m2::critical_damping(40000.0, mf, cc, e));
  CHECK(cc > 0.0);
  atlas::m2::ChassisState no_cg{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.0, false, no_cg, e));
  atlas::m2::LongitudinalTransfer x{};
  CHECK(!atlas::m2::brake_front_share(no_cg, 1.0, x, e));
  CHECK(atlas::m2::brake_front_share(chassis, 1.0, x, e));
  CHECK(x.valid && x.front_axle_share > 0.5 && x.front_axle_share < 1.0);
}

void rejects_nan_vehicle() {
  auto v = sample_vehicle();
  v.mass_kg = std::nan("");
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(!atlas::m2::build_chassis(v, 0.5, true, chassis, e));
}

void discipline_profiles_differ() {
  const auto drag = atlas::tuning::discipline_profile(atlas::tuning::Discipline::Drag);
  const auto circuit = atlas::tuning::discipline_profile(atlas::tuning::Discipline::Circuit);
  const auto drift = atlas::tuning::discipline_profile(atlas::tuning::Discipline::Drift);
  CHECK(drag.launch_traction > circuit.launch_traction);
  CHECK(circuit.cornering_balance > drag.cornering_balance);
  CHECK(drift.rear_rotation > circuit.rear_rotation);
  for (int i = 0; i < static_cast<int>(atlas::tuning::Discipline::Count); ++i) {
    atlas::tuning::Discipline d{};
    CHECK(atlas::tuning::discipline_from_int(i, d));
    CHECK(atlas::tuning::discipline_name(d) != nullptr);
  }
  atlas::tuning::Discipline bad{};
  CHECK(!atlas::tuning::discipline_from_int(-1, bad));
  CHECK(!atlas::tuning::discipline_from_int(99, bad));
}

void domains_produce_evidence_gated_findings() {
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.5, true, chassis, e));
  atlas::tuning::DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = atlas::tuning::Discipline::Circuit;
  ctx.profile = atlas::tuning::discipline_profile(ctx.discipline);
  ctx.ranges_verified = false;
  ctx.has_baseline = false;
  ctx.has_tire_temps = false;
  ctx.has_target_speed = true;
  ctx.target_speed_kph = 250.0;
  ctx.has_redline = true;
  ctx.redline_rpm = 7500.0;
  ctx.requested_gear_count = 6;

  std::vector<atlas::tuning::DomainFinding> out;
  CHECK(atlas::tuning::analyze_tire_pressure(ctx, out, e));
  CHECK(atlas::tuning::analyze_gearing(ctx, out, e));
  CHECK(atlas::tuning::analyze_alignment(ctx, out, e));
  CHECK(atlas::tuning::analyze_arb(ctx, out, e));
  CHECK(atlas::tuning::analyze_springs_ride(ctx, out, e));
  CHECK(atlas::tuning::analyze_damping(ctx, out, e));
  CHECK(atlas::tuning::analyze_aero(ctx, out, e));
  CHECK(atlas::tuning::analyze_braking(ctx, out, e));
  CHECK(atlas::tuning::analyze_differential(ctx, out, e));
  CHECK(out.size() >= 10);
  bool saw_physical = false;
  bool saw_insufficient = false;
  for (const auto& f : out) {
    if (f.availability == atlas::tuning::Availability::PhysicalOnly) saw_physical = true;
    if (f.availability == atlas::tuning::Availability::EvidenceInsufficient) saw_insufficient = true;
    CHECK(f.availability != atlas::tuning::Availability::Available);
  }
  CHECK(saw_physical);
  CHECK(saw_insufficient);
}

void awd_gets_center_diff_fwd_does_not() {
  std::string e;
  auto v = sample_vehicle();
  v.drivetrain = atlas::phase2::Drivetrain::AWD;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(v, 0.5, true, chassis, e));
  atlas::tuning::DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = atlas::tuning::Discipline::Road;
  ctx.profile = atlas::tuning::discipline_profile(ctx.discipline);
  std::vector<atlas::tuning::DomainFinding> awd;
  CHECK(atlas::tuning::analyze_differential(ctx, awd, e));
  bool awd_center_applicable = false;
  for (const auto& f : awd) {
    if (f.id == atlas::tuning::ParameterId::DiffCenter && f.availability != atlas::tuning::Availability::NotApplicable) {
      awd_center_applicable = true;
    }
  }
  CHECK(awd_center_applicable);

  v.drivetrain = atlas::phase2::Drivetrain::FWD;
  CHECK(atlas::m2::build_chassis(v, 0.5, true, chassis, e));
  ctx.chassis = chassis;
  std::vector<atlas::tuning::DomainFinding> fwd;
  CHECK(atlas::tuning::analyze_differential(ctx, fwd, e));
  bool fwd_center_na = false;
  for (const auto& f : fwd) {
    if (f.id == atlas::tuning::ParameterId::DiffCenter && f.availability == atlas::tuning::Availability::NotApplicable) {
      fwd_center_na = true;
    }
  }
  CHECK(fwd_center_na);
}

void gearing_kinematics_deterministic() {
  atlas::phase3::GearingInput in{};
  in.redline_rpm = 7500;
  in.tire_diameter_m = 0.66;
  in.gear_count = 6;
  in.target_speed_kph = 280;
  in.torque_nm = 450;
  in.drivetrain = atlas::phase2::Drivetrain::RWD;
  atlas::tuning::GearingAnalysis a{}, b{};
  std::string e;
  CHECK(atlas::tuning::analyze_gearing_kinematics(in, nullptr, a, e));
  CHECK(atlas::tuning::analyze_gearing_kinematics(in, nullptr, b, e));
  CHECK(a.final_drive == b.final_drive);
  CHECK(a.predicted_top_speed_kph == b.predicted_top_speed_kph);
  for (int i = 0; i < a.gear_count; ++i) {
    CHECK(a.ratios[i] == b.ratios[i]);
    CHECK(a.overall[i] == b.overall[i]);
    CHECK(a.speed_at_redline_kph[i] == b.speed_at_redline_kph[i]);
  }
  CHECK(a.ratios[0] > a.ratios[a.gear_count - 1]);
}

void recommendation_pipeline_partial_without_verified_ranges() {
  atlas::tuning::RecommendRequest req{};
  req.game = 0;
  req.discipline = atlas::tuning::Discipline::Circuit;
  req.vehicle = sample_vehicle();
  req.has_cg_height = true;
  req.cg_height_m = 0.52;
  req.has_tire_temps = false;
  req.has_baseline = false;
  req.has_target_speed = true;
  req.target_speed_kph = 250;
  req.has_redline = true;
  req.redline_rpm = 7500;
  req.gear_count = 6;
  req.require_verified_game_sliders = true;
  req.upgrade_compatibility = 0;
  atlas::tuning::RecommendResponse resp{};
  std::string e;
  CHECK(atlas::tuning::recommend(req, resp, e));
  CHECK(resp.status == atlas::tuning::RecommendStatus::Partial);
  CHECK(!resp.ranges_verified);
  CHECK(resp.physical_analysis_complete);
  CHECK(!resp.parameters.empty());
}

void recommendation_rejects_incompatible_upgrade() {
  atlas::tuning::RecommendRequest req{};
  req.game = 0;
  req.discipline = atlas::tuning::Discipline::Drag;
  req.vehicle = sample_vehicle();
  req.upgrade_compatibility = 2;
  atlas::tuning::RecommendResponse resp{};
  std::string e;
  CHECK(!atlas::tuning::recommend(req, resp, e));
  CHECK(resp.status == atlas::tuning::RecommendStatus::Unavailable);
}

void recommendation_rejects_nan() {
  atlas::tuning::RecommendRequest req{};
  req.game = 0;
  req.discipline = atlas::tuning::Discipline::Street;
  req.vehicle = sample_vehicle();
  req.vehicle.power_kw = std::numeric_limits<double>::infinity();
  atlas::tuning::RecommendResponse resp{};
  std::string e;
  CHECK(!atlas::tuning::recommend(req, resp, e));
}

void spring_rate_matches_ride_frequency_equation() {
  // k = m (2π f)^2  ⇒  f = √(k/m)/(2π)
  const double mass = 350.0;
  const double hz = 1.7;
  const double k = mass * (2.0 * atlas::m2::kPi * hz) * (2.0 * atlas::m2::kPi * hz);
  double out = 0.0;
  std::string e;
  CHECK(atlas::m2::ride_frequency_hz(k, mass, out, e));
  CHECK(std::fabs(out - hz) < 1e-9);
}

void brake_share_equation_and_rejects_missing_cg() {
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.55, true, chassis, e));
  atlas::m2::LongitudinalTransfer x{};
  CHECK(atlas::m2::brake_front_share(chassis, 1.0, x, e));
  const double expected = chassis.front_weight_fraction + (1.0) * (0.55 / chassis.wheelbase_m);
  CHECK(std::fabs(x.front_axle_share - expected) < 1e-9);
  CHECK(!x.used_assumed_cg);
  atlas::m2::ChassisState no_cg = chassis;
  no_cg.has_cg_height = false;
  CHECK(!atlas::m2::brake_front_share(no_cg, 1.0, x, e));
}

void damping_rejects_fixture_scale_baseline_without_silent_kn_conversion() {
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.5, true, chassis, e));
  atlas::tuning::DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = atlas::tuning::Discipline::Circuit;
  ctx.profile = atlas::tuning::discipline_profile(ctx.discipline);
  ctx.has_baseline = true;
  ctx.baseline = atlas::tuning::SetupValues{};
  ctx.baseline.has_value[0] = true;
  ctx.baseline.has_value[1] = true;
  ctx.baseline.values[0] = 20.0;  // fixture-like, not SI N/m
  ctx.baseline.values[1] = 22.0;
  std::vector<atlas::tuning::DomainFinding> out;
  CHECK(atlas::tuning::analyze_damping(ctx, out, e));
  // Falls back to physical spring targets instead of inventing kN→N conversion.
  bool saw_physical_damping = false;
  for (const auto& f : out) {
    if (f.id == atlas::tuning::ParameterId::BumpFront && f.availability == atlas::tuning::Availability::PhysicalOnly) {
      saw_physical_damping = true;
      CHECK(f.proposed > 100.0);  // SI N·s/m from physical spring targets
    }
  }
  CHECK(saw_physical_damping);
}

void tire_pressure_is_load_index_not_slider() {
  std::string e;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(sample_vehicle(), 0.5, true, chassis, e));
  atlas::tuning::DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = atlas::tuning::Discipline::Road;
  ctx.profile = atlas::tuning::discipline_profile(ctx.discipline);
  std::vector<atlas::tuning::DomainFinding> out;
  CHECK(atlas::tuning::analyze_tire_pressure(ctx, out, e));
  CHECK(out.size() >= 2);
  CHECK(out[0].unit == "N/m");
  CHECK(out[0].explanation.find("tire load index") != std::string::npos);
  CHECK(out[0].explanation.find("contact pressure") != std::string::npos);
  CHECK(out[0].availability == atlas::tuning::Availability::PhysicalOnly);
  CHECK(!out[0].has_proposed);
  CHECK(!out[1].has_proposed);
}

void gearing_rejects_silent_torque_and_invalid_gear_count_and_does_not_propose_final_drive() {
  std::string e;
  auto v = sample_vehicle();
  v.torque_nm = 0.0;
  atlas::m2::ChassisState chassis{};
  CHECK(atlas::m2::build_chassis(v, 0.5, true, chassis, e));
  atlas::tuning::DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = atlas::tuning::Discipline::Drag;
  ctx.profile = atlas::tuning::discipline_profile(ctx.discipline);
  ctx.has_redline = true;
  ctx.redline_rpm = 7500;
  ctx.has_target_speed = true;
  ctx.target_speed_kph = 280;
  ctx.requested_gear_count = 6;
  std::vector<atlas::tuning::DomainFinding> out;
  CHECK(atlas::tuning::analyze_gearing(ctx, out, e));
  CHECK(!out.empty());
  CHECK(out[0].availability == atlas::tuning::Availability::EvidenceInsufficient);
  CHECK(!out[0].has_proposed);

  out.clear();
  v.torque_nm = 450.0;
  CHECK(atlas::m2::build_chassis(v, 0.5, true, chassis, e));
  ctx.chassis = chassis;
  ctx.requested_gear_count = 99;
  CHECK(atlas::tuning::analyze_gearing(ctx, out, e));
  CHECK(out[0].availability == atlas::tuning::Availability::InvalidInput);

  out.clear();
  ctx.requested_gear_count = 6;
  CHECK(atlas::tuning::analyze_gearing(ctx, out, e));
  CHECK(out[0].availability == atlas::tuning::Availability::EvidenceInsufficient);
  CHECK(!out[0].has_proposed);
}

}  // namespace

int main() {
  chassis_and_frequencies();
  rejects_nan_vehicle();
  discipline_profiles_differ();
  domains_produce_evidence_gated_findings();
  awd_gets_center_diff_fwd_does_not();
  gearing_kinematics_deterministic();
  recommendation_pipeline_partial_without_verified_ranges();
  recommendation_rejects_incompatible_upgrade();
  recommendation_rejects_nan();
  spring_rate_matches_ride_frequency_equation();
  brake_share_equation_and_rejects_missing_cg();
  damping_rejects_fixture_scale_baseline_without_silent_kn_conversion();
  tire_pressure_is_load_index_not_slider();
  gearing_rejects_silent_torque_and_invalid_gear_count_and_does_not_propose_final_drive();
  return atlas_test::finish("tuning_intelligence_tests");
}
