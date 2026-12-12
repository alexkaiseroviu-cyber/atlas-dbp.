#pragma once
// Shared vehicle-dynamics layer (SI units). Physical relationships only — no game slider mapping.
#include <string>
#include "../m14_tune_composer/phase2.hpp"

namespace atlas::m2 {

constexpr double kGravity = 9.80665;
constexpr double kPi = 3.14159265358979323846;

struct CornerWeights {
  double front_axle_n;
  double rear_axle_n;
  double front_corner_n;  // per wheel
  double rear_corner_n;
};

struct ChassisState {
  CornerWeights weights;
  double mass_kg;
  double front_weight_fraction;
  double rear_weight_fraction;
  double wheelbase_m;
  double track_m;
  double tire_radius_m;
  atlas::phase2::Drivetrain drivetrain;
  bool adjustable_aero;
  double power_w;
  double torque_nm;
  bool has_cg_height;
  double cg_height_m;
};

struct LongitudinalTransfer {
  bool valid;
  double assumed_decel_g;     // only set when assumptions are used
  double assumed_cg_height_m; // only set when assumptions are used
  bool used_assumed_cg;
  double front_axle_share;    // 0..1 under the modeled deceleration
  double transfer_n;
};

bool build_chassis(const atlas::phase2::VehicleInput& in, double cg_height_m, bool has_cg_height,
                   ChassisState& out, std::string& error);

// Ride frequency in Hz from spring rate (N/m) and corner mass (kg): f = (1/(2π)) * sqrt(k/m).
bool ride_frequency_hz(double spring_n_per_m, double corner_mass_kg, double& out_hz, std::string& error);

// Critical damping c_c = 2 * sqrt(k * m) [N·s/m].
bool critical_damping(double spring_n_per_m, double corner_mass_kg, double& out_c, std::string& error);

// Front axle brake share under longitudinal deceleration: ff + (a/g)*(h/L).
// When CG height is missing, returns valid=false (no silent substitution).
bool brake_front_share(const ChassisState& chassis, double decel_g, LongitudinalTransfer& out, std::string& error);

// Static roll-stiffness contribution from springs alone (relative): k * track^2 / 2.
bool spring_roll_stiffness_nm_per_rad(double spring_n_per_m, double track_m, double& out, std::string& error);

}  // namespace atlas::m2
