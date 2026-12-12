#include "dynamics.hpp"
#include "fp_env.hpp"
#include <cmath>

namespace atlas::m2 {
namespace {
bool finite_positive(double x) { return std::isfinite(x) && x > 0.0; }
}

bool build_chassis(const atlas::phase2::VehicleInput& in, double cg_height_m, bool has_cg_height,
                   ChassisState& out, std::string& error) {
  out = ChassisState{};
  if (!atlas::phase2::validate_vehicle(in, error)) return false;
  if (has_cg_height) {
    if (!std::isfinite(cg_height_m) || cg_height_m <= 0.05 || cg_height_m > 3.0) {
      error = "invalid vehicle input: cg_height_m";
      return false;
    }
  }
  ChassisState s{};
  s.mass_kg = in.mass_kg;
  s.front_weight_fraction = in.front_weight_fraction;
  s.rear_weight_fraction = 1.0 - in.front_weight_fraction;
  s.wheelbase_m = in.wheelbase_m;
  s.track_m = in.track_m;
  s.tire_radius_m = in.tire_diameter_m * 0.5;
  s.drivetrain = in.drivetrain;
  s.adjustable_aero = in.adjustable_aero;
  s.power_w = in.power_kw * 1000.0;
  s.torque_nm = in.torque_nm;
  s.has_cg_height = has_cg_height;
  s.cg_height_m = has_cg_height ? cg_height_m : 0.0;
  s.weights.front_axle_n = in.mass_kg * kGravity * in.front_weight_fraction;
  s.weights.rear_axle_n = in.mass_kg * kGravity * s.rear_weight_fraction;
  // Equal left/right split assumption (no cross-weight / lateral CG input).
  s.weights.front_corner_n = s.weights.front_axle_n * 0.5;
  s.weights.rear_corner_n = s.weights.rear_axle_n * 0.5;
  out = s;
  error.clear();
  return true;
}

bool ride_frequency_hz(double spring_n_per_m, double corner_mass_kg, double& out_hz, std::string& error) {
  out_hz = 0.0;
  if (!finite_positive(spring_n_per_m) || !finite_positive(corner_mass_kg)) {
    error = "invalid ride-frequency inputs";
    return false;
  }
  const double omega = std::sqrt(spring_n_per_m / corner_mass_kg);
  out_hz = omega / (2.0 * kPi);
  if (!std::isfinite(out_hz)) { out_hz = 0.0; error = "non-finite ride frequency"; return false; }
  error.clear();
  return true;
}

bool critical_damping(double spring_n_per_m, double corner_mass_kg, double& out_c, std::string& error) {
  out_c = 0.0;
  if (!finite_positive(spring_n_per_m) || !finite_positive(corner_mass_kg)) {
    error = "invalid critical-damping inputs";
    return false;
  }
  out_c = 2.0 * std::sqrt(spring_n_per_m * corner_mass_kg);
  if (!std::isfinite(out_c)) { out_c = 0.0; error = "non-finite critical damping"; return false; }
  error.clear();
  return true;
}

bool brake_front_share(const ChassisState& chassis, double decel_g, LongitudinalTransfer& out, std::string& error) {
  out = LongitudinalTransfer{};
  if (!std::isfinite(decel_g) || decel_g <= 0.0 || decel_g > 3.0) {
    error = "invalid brake analysis: decel_g";
    return false;
  }
  if (!chassis.has_cg_height) {
    error = "cg_height_m required for brake load-transfer analysis";
    out.valid = false;
    return false;
  }
  if (!finite_positive(chassis.mass_kg) || !finite_positive(chassis.wheelbase_m) || !finite_positive(chassis.cg_height_m)) {
    error = "invalid chassis inputs for brake load-transfer";
    return false;
  }
  if (!std::isfinite(chassis.weights.front_axle_n)) {
    error = "invalid front axle weight for brake load-transfer";
    return false;
  }
  const double transfer = chassis.mass_kg * kGravity * decel_g * chassis.cg_height_m / chassis.wheelbase_m;
  const double front = (chassis.weights.front_axle_n + transfer) / (chassis.mass_kg * kGravity);
  if (!std::isfinite(front)) { error = "non-finite brake front share"; return false; }
  if (front <= 0.0 || front >= 1.0) {
    error = "brake front share outside physically plausible (0,1) range for the supplied inputs";
    return false;
  }
  out.valid = true;
  out.assumed_decel_g = decel_g;           // modeled analysis input (caller-chosen or domain default)
  out.assumed_cg_height_m = chassis.cg_height_m;  // supplied CG; never silently invented
  out.used_assumed_cg = false;
  out.front_axle_share = front;
  out.transfer_n = transfer;
  error.clear();
  return true;
}

bool spring_roll_stiffness_nm_per_rad(double spring_n_per_m, double track_m, double& out, std::string& error) {
  out = 0.0;
  if (!finite_positive(spring_n_per_m) || !finite_positive(track_m)) {
    error = "invalid roll-stiffness inputs";
    return false;
  }
  out = 0.5 * spring_n_per_m * track_m * track_m;
  if (!std::isfinite(out)) { out = 0.0; error = "non-finite roll stiffness"; return false; }
  error.clear();
  return true;
}

}  // namespace atlas::m2
