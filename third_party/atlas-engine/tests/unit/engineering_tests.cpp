#include "engineering.hpp"
#include "atlas_engine.h"
#include "test_support.hpp"
#include <chrono>
#include <cmath>
#include <cstring>
#include <string>

using atlas::eng::Provenance;

namespace {
constexpr Provenance U = Provenance::UserEntered;

atlas_eng_request request(int op, int n) {
  atlas_eng_request in{};
  in.struct_size = static_cast<int>(sizeof(in));
  in.op = op;
  in.n_values = n;
  for (int i = 0; i < ATLAS_ENG_VALUE_CAP; ++i) in.states[i] = ATLAS_PROVENANCE_MISSING;
  return in;
}

void user_states(atlas_eng_request& in, int n) {
  for (int i = 0; i < n; ++i) in.states[i] = ATLAS_PROVENANCE_USER_ENTERED;
}
}  // namespace

void exact_aero_and_pressure() {
  const auto q = atlas::eng::dynamic_pressure(1.25, U, 10.0, U);
  CHECK(q.present && q.value == 62.5 && q.unit == std::string("Pa"));
  CHECK(q.classification == atlas::eng::Class::PhysicalAnalysis);
  CHECK(q.classification != atlas::eng::Class::VerifiedGame);
  const auto missing = atlas::eng::dynamic_pressure(0.0, Provenance::Missing, 10.0, U);
  CHECK(!missing.present);
  CHECK(missing.explanation.find("air_density") != std::string::npos);
  atlas::eng::Metric q2;
  const auto force = atlas::eng::aero_force(1.25, U, 10.0, U, 0.5, U, 2.0, U, &q2);
  CHECK(q2.present && q2.value == 62.5);
  CHECK(force.present && force.value == 62.5);
  const auto partial = atlas::eng::aero_force(1.25, U, 10.0, U, 0.0, Provenance::Missing, 0.0, Provenance::Missing, &q2);
  CHECK(q2.present && !partial.present);
  CHECK(partial.limitations.find("invented") != std::string::npos);
}

void tire_reference_vectors() {
  atlas::eng::TireRequest in;
  in.fz = 4000; in.fz_s = U;
  in.kappa = 0.125; in.kappa_s = U;
  in.alpha = 0; in.alpha_s = U;
  in.mu_x = 1; in.mu_x_s = U;
  in.mu_y = 1; in.mu_y_s = U;
  in.cx = 8000; in.cx_s = U;
  in.cy = 0; in.cy_s = U;
  auto linear = atlas::eng::tire_forces(in);
  CHECK(linear.valid && linear.fx.value == 1000.0 && linear.fy.value == 0.0);
  in.kappa = 1;
  auto saturated = atlas::eng::tire_forces(in);
  CHECK(saturated.valid && saturated.fx.value == 4000.0);
  in.has_load = true;
  in.load_k = 0.25;
  in.fz_ref = 4000;
  in.load_s = U;
  in.fz = 8000;
  in.cx = 1000000;
  auto sens = atlas::eng::tire_forces(in);
  CHECK(sens.valid && sens.fx.value == 6000.0 && sens.mu_x_eff.value == 0.75);
  in.has_load = false;
  in.fz = 4000;
  in.cx = 1000000;
  in.cy = 1000000;
  in.kappa = 1;
  in.alpha = -1;
  auto combined = atlas::eng::tire_forces(in);
  const double peak = 4000.0;
  const double nx = 1.0;
  const double ny = 1.0;
  const double scale = 1.0 / std::sqrt(nx * nx + ny * ny);
  CHECK(combined.valid);
  CHECK(combined.fx.value == peak * scale);
  CHECK(combined.fy.value == peak * scale);
  in.mu_x_s = Provenance::Missing;
  auto blocked = atlas::eng::tire_forces(in);
  CHECK(!blocked.valid);
  in.mu_x_s = U;
  auto no_camber = atlas::eng::tire_forces(in);
  CHECK(no_camber.limitations.find("Camber effect is unsupported") != std::string::npos);
}

void suspension_and_transfer() {
  auto rates = atlas::eng::suspension_rates(100.0, U, 2.0, U, 100.0, U, true, 200.0, U, false, 0.0, Provenance::Missing);
  CHECK(rates.valid);
  CHECK(rates.wheel_rate.value == 400.0);
  CHECK(rates.critical_damping.value == 400.0);
  CHECK(rates.zeta_bump.value == 0.5);
  CHECK(!rates.zeta_rebound.present);
  auto missing_mr = atlas::eng::suspension_rates(100.0, U, 0.0, Provenance::Missing, 100.0, U, false, 0, Provenance::Missing, false, 0, Provenance::Missing);
  CHECK(!missing_mr.valid);
  CHECK(missing_mr.wheel_rate.limitations.find("not assumed") != std::string::npos);
  const auto lon = atlas::eng::longitudinal_load_transfer(1000, U, -2, U, 0.5, U, 2, U);
  CHECK(lon.present && lon.value == 500.0);
  const auto no_h = atlas::eng::longitudinal_load_transfer(1000, U, -2, U, 0, Provenance::Missing, 2, U);
  CHECK(!no_h.present);
  const auto lat = atlas::eng::lateral_load_transfer(1000, U, 2, U, 0.5, U, 2, U);
  CHECK(lat.present && lat.value == 500.0);
  const auto cg = atlas::eng::derived_cg_x_from_front(0.25, U, 4.0, U);
  CHECK(cg.present && cg.value == 3.0);
}

void powertrain_and_gearing() {
  double delivered = 0;
  int limited = 0;
  auto wheel = atlas::eng::wheel_force(200, U, 2, U, 2, U, 0.5, U, 0.5, U, true, 1, 1000, U, &delivered, &limited);
  CHECK(wheel.present && wheel.value == 400.0 && delivered == 800.0 && limited == 0);
  wheel = atlas::eng::wheel_force(200, U, 2, U, 2, U, 0.5, U, 0.5, U, true, 1, 500, U, &delivered, &limited);
  CHECK(delivered == 500.0 && limited == 1);
  wheel = atlas::eng::wheel_force(200, U, 2, U, 2, U, 0.5, U, 0.5, U, false, 0, 0, Provenance::Missing, &delivered, &limited);
  CHECK(delivered == 800.0 && wheel.limitations.find("not applied") != std::string::npos);
  const double dt = 1.0 / 32.0;
  auto sim = atlas::eng::longitudinal_sim(1000, U, 500, U, 1, U, 1, U, 1, U, 0.5, U, dt, 32, 0, false, 0, 0, Provenance::Missing);
  CHECK(sim.valid);
  CHECK(sim.v == 1.0);
  CHECK(sim.s == 31.0 / 64.0);
  CHECK(sim.ax == 1.0);
  CHECK(sim.steps_completed == 32);
  double ratios[8] = {2.0, 1.0};
  auto missing_gears = atlas::eng::gearing_kinematics(6000, U, 0.6, U, 100, U, 3, U, 0, Provenance::Missing, ratios, U);
  CHECK(!missing_gears.valid);
  CHECK(missing_gears.limitations.find("was invented") != std::string::npos);
  auto kin = atlas::eng::gearing_kinematics(8000, U, 0.6, U, 120, U, 4, U, 2, U, ratios, U);
  CHECK(kin.valid && kin.gear_count == 2);
  const double circ = atlas::m2::kPi * 0.6;
  const double overall = 4.0 * 2.0;
  const double expect_speed = (8000.0 / overall / 60.0) * circ / (1000.0 / 3600.0);
  CHECK(kin.speed_at_redline_kph[0] == expect_speed);
  CHECK(kin.spacing[0] == 2.0);
}

void simulation_reference() {
  const double dt = 1.0 / 32.0;
  auto held = atlas::eng::simulate_bicycle(1000, 1000, 2.5, 0.5, false, 0, 0, 16, 0, 0, dt, 4, 1, 1, 0, 1000, 0, 1, U);
  CHECK(held.valid && held.steps_completed == 4);
  CHECK(held.vx == 16.0 && held.vy == 0.0 && held.yaw_rate == 0.0);
  auto step = atlas::eng::simulate_bicycle(1024, 1024, 2, 0.5, false, 0, 1.0 / 1024.0, 16, 0, 0, dt, 1, 1.0, 1.0, 0, 1024, 0, 0, U);
  CHECK(step.valid && step.steps_completed == 1);
  CHECK(step.vy == 1.0 / 32768.0);
  CHECK(step.yaw_rate == 1.0 / 32768.0);
  CHECK(step.vx == 16.0);
  auto again = atlas::eng::simulate_bicycle(1024, 1024, 2, 0.5, false, 0, 1.0 / 1024.0, 16, 0, 0, dt, 1, 1.0, 1.0, 0.0, 1024, 0, 0, U);
  CHECK(again.vx == step.vx && again.vy == step.vy && again.yaw_rate == step.yaw_rate);
  double omega[4] = {32, 32, 32, 32};
  auto coast = atlas::eng::simulate_double_track(1024, 1024, 2, 0.5, false, 0, 2, 2, 0.5, 1, 0, 16, 0, 0, dt, 3, 1.0, 1.0, 100, 100, 0, 0, false, 0, 0, omega, false, 0, 0, U);
  CHECK(coast.valid && coast.steps_completed == 3);
  CHECK(coast.vx == 16.0 && coast.vy == 0.0 && coast.yaw_rate == 0.0);
  CHECK(coast.omega[0] == 32.0 && coast.omega[3] == 32.0);
  auto refused = atlas::eng::simulate_double_track(1024, 1024, 2, 0.5, false, 0, 2, 2, 0.5, 1, 0, 16, 0, 0, dt, 1, 1, 1, 100, 100, 0, 10, false, 0, 0, omega, false, 0, 0, U);
  CHECK(!refused.valid);
  CHECK(refused.classification == atlas::eng::Class::Insufficient);
  CHECK(refused.error.find("equal split was not assumed") != std::string::npos);
  auto slow = atlas::eng::simulate_bicycle(1000, 1000, 2.5, 0.5, false, 0, 0, 0.2, 0, 0, dt, 1, 1, 1, 0, 1000, 0, 1, U);
  CHECK(!slow.valid);
}

void pareto_optimize_and_calibration() {
  const double rows[6] = {1, 2, 2, 1, 3, 3};
  auto pareto = atlas::eng::pareto_domination(rows, 3, 2);
  CHECK(pareto.valid);
  CHECK(pareto.domination[0] == 0 && pareto.domination[1] == 0 && pareto.domination[2] == 2);
  auto none = atlas::eng::optimize_supplied_gears(1000, 200, 1, 0.3, 6000, 0.6, 0.01, 10, 0, nullptr, nullptr, 0, U);
  CHECK(none.valid && none.n == 0);
  CHECK(none.classification == atlas::eng::Class::Insufficient);
  CHECK(none.limitations.find("invent") != std::string::npos);
  const double dt = 1.0 / 32.0;
  const double finals[1] = {1};
  const double gears[1] = {1};
  auto one = atlas::eng::optimize_supplied_gears(1000, 500, 1, 0.5, 8000, 0.6, dt, 32, 0, finals, gears, 1, U);
  auto sim = atlas::eng::longitudinal_sim(1000, U, 500, U, 1, U, 1, U, 1, U, 0.5, U, dt, 32, 0, false, 0, 0, Provenance::Missing);
  CHECK(one.valid && one.n == 1 && one.domination[0] == 0);
  CHECK(one.v_final[0] == sim.v);
  auto cal = atlas::eng::compare_observation(8, U, 4, Provenance::Measured);
  CHECK(cal.valid && cal.error == -4.0 && cal.abs_error == 4.0 && cal.has_relative && cal.rel_error == -1.0);
  CHECK(cal.limitations.find("does not validate") != std::string::npos);
  CHECK(cal.classification != atlas::eng::Class::VerifiedGame);
  auto zero = atlas::eng::compare_observation(3, U, 0, U);
  CHECK(zero.valid && !zero.has_relative && zero.error == -3.0);
}

void documents_and_abi() {
  std::string doc, error;
  CHECK(atlas::eng::migrate_phase2_vehicle(1400, 0.55, 2.7, 1.55, 0.66, 1, 220, 400, doc, error));
  CHECK(doc.find("cg_height_m 0x0p+0 5\n") != std::string::npos || doc.find("cg_height_m 0x0p+0 5") != std::string::npos);
  CHECK(doc.find("track_front_m ") != std::string::npos);
  CHECK(doc.find(" 3\n") != std::string::npos);
  std::string canonical, err;
  CHECK(atlas::eng::canonical_vehicle_document(doc, canonical, err));
  std::string again;
  CHECK(atlas::eng::canonical_vehicle_document(canonical, again, err));
  CHECK(canonical == again);
  const std::string conflicted = canonical + "mass_kg 0x1p+1 1\n";
  std::string marked;
  CHECK(atlas::eng::canonical_vehicle_document(conflicted, marked, err));
  CHECK(marked.find("mass_kg ") != std::string::npos);
  const auto mass_line = marked.find("mass_kg ");
  CHECK(marked.find(" 7\n", mass_line) != std::string::npos);
  char buffer[8192];
  std::size_t needed = 0;
  char abi_error[128] = {};
  atlas_phase2_vehicle_input vehicle{1400, 0.55, 2.7, 1.55, 0.66, 1, 1, 220, 400};
  CHECK(atlas_vehicle_migrate_phase2(&vehicle, buffer, sizeof buffer, &needed, abi_error, sizeof abi_error) == 1);
  CHECK(needed > 0 && std::strcmp(buffer, doc.c_str()) == 0);
  auto req = request(ATLAS_ENG_DYNAMIC_PRESSURE, 2);
  user_states(req, 2);
  req.values[0] = 1.25;
  req.values[1] = 10;
  atlas_eng_result out{};
  out.struct_size = static_cast<int>(sizeof(out));
  CHECK(atlas_engineering_eval(&req, &out, abi_error, sizeof abi_error) == 1);
  CHECK(out.ok == 1 && out.present[0] == 1 && out.values_out[0] == 62.5);
  CHECK(out.classification == ATLAS_CLASS_PHYSICAL_ANALYSIS);
  CHECK(std::strcmp(out.model_version, "atlas-eng-1") == 0);
  req = request(ATLAS_ENG_AERO_FORCE, 4);
  user_states(req, 2);
  req.values[0] = 1.25;
  req.values[1] = 10;
  req.states[2] = ATLAS_PROVENANCE_MISSING;
  req.states[3] = ATLAS_PROVENANCE_MISSING;
  CHECK(atlas_engineering_eval(&req, &out, abi_error, sizeof abi_error) == 1);
  CHECK(out.present[0] == 1 && out.present[1] == 0);
  CHECK(out.classification != ATLAS_CLASS_VERIFIED_GAME);
  req = request(ATLAS_ENG_GEARING_KINEMATICS, 5);
  user_states(req, 4);
  req.values[4] = 0;
  req.states[4] = ATLAS_PROVENANCE_MISSING;
  CHECK(atlas_engineering_eval(&req, &out, abi_error, sizeof abi_error) == 1);
  CHECK(out.classification == ATLAS_CLASS_INSUFFICIENT);
  CHECK(out.present[0] == 0);
  auto bad = atlas::eng::longitudinal_sim(1, U, 1e200, U, 1, U, 1, U, 1, U, 1, U, 0.03125, 2, 0, false, 0, 0, Provenance::Missing);
  CHECK(!bad.valid && bad.error.find("speed bound") != std::string::npos);
  auto invalid = atlas::eng::longitudinal_sim(1000, U, 100, U, 1, U, 1, U, 1, U, 0.3, U, 0, 10, 0, false, 0, 0, Provenance::Missing);
  CHECK(!invalid.valid);
}

void benchmark_bicycle() {
  const auto start = std::chrono::steady_clock::now();
  atlas::eng::SimState last;
  for (int i = 0; i < 50; ++i) {
    last = atlas::eng::simulate_bicycle(1000, 1200, 2.6, 0.52, true, 0.5, 0.01, 20, 0, 0, 0.01, 400, 1.1, 1.2, 0, 8000, 500, 1, U);
  }
  const auto elapsed = std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now() - start).count();
  std::printf("engineering_bench bicycle_steps=20000 elapsed_ns=%lld valid=%d\n", static_cast<long long>(elapsed), last.valid ? 1 : 0);
  CHECK(last.valid);
  CHECK(elapsed > 0);
  CHECK(elapsed < 2000000000LL);
}

int main() {
  exact_aero_and_pressure();
  tire_reference_vectors();
  suspension_and_transfer();
  powertrain_and_gearing();
  simulation_reference();
  pareto_optimize_and_calibration();
  documents_and_abi();
  benchmark_bicycle();
  return atlas_test::finish("engineering_tests");
}
