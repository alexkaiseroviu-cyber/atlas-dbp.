#pragma once
// ATLAS-D.B.P engineering model (ABI v4). SI units. No invented coefficients.
#include <string>
#include "../m2_vehicle_model/dynamics.hpp"

namespace atlas::eng {

inline constexpr const char* kModelVersion = "atlas-eng-1";
inline constexpr double kDtMax = 0.05;
inline constexpr double kSpeedMin = 1.0;
inline constexpr double kSpeedMax = 200.0;
inline constexpr double kSlipAngleMax = 0.20;
inline constexpr int kStepMax = 100000;

enum class Provenance : int {
  Verified = 0,
  UserEntered = 1,
  Measured = 2,
  Estimated = 3,
  Unverified = 4,
  Missing = 5,
  Unsupported = 6,
  Conflicted = 7
};

enum class Class : int {
  VerifiedGame = 0,
  CalibratedGame = 1,
  PhysicalAnalysis = 2,
  EngineeringHeuristic = 3,
  Insufficient = 4,
  Unsupported = 5,
  NotApplicable = 6,
  InvalidInput = 7
};

bool known_provenance(int state);
bool usable(Provenance state);
const char* provenance_name(Provenance state);
const char* class_name(Class c);
Provenance worst(Provenance a, Provenance b);
Class classification_for(Provenance evidence);

struct Metric {
  bool present = false;
  double value = 0.0;
  Provenance evidence = Provenance::Missing;
  Class classification = Class::Insufficient;
  const char* unit = "";
  std::string explanation;
  std::string limitations;
};

struct TireRequest {
  double fz = 0, kappa = 0, alpha = 0, mu_x = 0, mu_y = 0, cx = 0, cy = 0;
  Provenance fz_s = Provenance::Missing, kappa_s = Provenance::Missing, alpha_s = Provenance::Missing;
  Provenance mu_x_s = Provenance::Missing, mu_y_s = Provenance::Missing;
  Provenance cx_s = Provenance::Missing, cy_s = Provenance::Missing;
  bool has_load = false, has_camber = false, has_temperature = false, has_surface = false;
  double load_k = 0, fz_ref = 0, camber = 0, c_gamma = 0, temp_c = 0, temp_ref = 0, kt = 0, surface = 0;
  Provenance load_s = Provenance::Missing, camber_s = Provenance::Missing;
  Provenance temperature_s = Provenance::Missing, surface_s = Provenance::Missing;
};

struct TireForces {
  Metric fx, fy, mu_x_eff, mu_y_eff;
  std::string limitations;
  std::string error;
  bool valid = false;
};

struct SuspensionRates {
  Metric wheel_rate, frequency_hz, critical_damping, zeta_bump, zeta_rebound;
  std::string error;
  bool valid = false;
};

struct LongSimResult {
  bool valid = false;
  Class classification = Class::InvalidInput;
  Provenance evidence = Provenance::Missing;
  double v = 0, s = 0, ax = 0;
  int steps_completed = 0;
  int traction_limited = 0;
  std::string limitations;
  std::string error;
};

struct GearKinResult {
  bool valid = false;
  Class classification = Class::InvalidInput;
  Provenance evidence = Provenance::Missing;
  int gear_count = 0;
  double speed_at_redline_kph[8]{};
  double rpm_at_target[8]{};
  double spacing[7]{};
  std::string limitations;
  std::string error;
};

struct SimState {
  bool valid = false;
  Class classification = Class::InvalidInput;
  int steps_completed = 0;
  int stopped = 0;
  double vx = 0, vy = 0, yaw_rate = 0, ax = 0, ay = 0, yaw_acc = 0;
  double alpha_front = 0, alpha_rear = 0;
  double omega[4]{};
  std::string limitations;
  std::string error;
};

struct ParetoResult {
  bool valid = false;
  Class classification = Class::InvalidInput;
  int n = 0;
  int domination[8]{};
  std::string error;
};

struct OptimizeResult {
  bool valid = false;
  Class classification = Class::InvalidInput;
  int n = 0;
  int domination[8]{};
  double v_final[8]{};
  double top_speed_kph[8]{};
  std::string limitations;
  std::string error;
};

Metric dynamic_pressure(double rho, Provenance rho_s, double speed_mps, Provenance speed_s);
Metric aero_force(double rho, Provenance rho_s, double speed_mps, Provenance speed_s,
                  double coefficient, Provenance coefficient_s, double area, Provenance area_s,
                  Metric* dynamic_pressure_out);
Metric derived_cg_x_from_front(double front_weight_fraction, Provenance ff_s, double wheelbase_m, Provenance wheelbase_s);
TireForces tire_forces(const TireRequest& in);
SuspensionRates suspension_rates(double k_spring, Provenance k_s, double motion_ratio, Provenance mr_s,
                                 double corner_mass, Provenance mass_s,
                                 bool has_bump, double c_bump, Provenance bump_s,
                                 bool has_rebound, double c_rebound, Provenance rebound_s);
Metric longitudinal_load_transfer(double mass, Provenance mass_s, double ax, Provenance ax_s,
                                  double cg_height, Provenance h_s, double wheelbase, Provenance l_s);
Metric lateral_load_transfer(double mass, Provenance mass_s, double ay, Provenance ay_s,
                             double cg_height, Provenance h_s, double track, Provenance track_s);
Metric wheel_force(double torque, Provenance torque_s, double gear, Provenance gear_s,
                   double final_drive, Provenance fd_s, double eta, Provenance eta_s,
                   double radius, Provenance radius_s, bool has_traction, double mu, double fz,
                   Provenance traction_s, double* delivered, int* limited);

LongSimResult longitudinal_sim(double mass, Provenance mass_s, double torque, Provenance torque_s,
                               double gear, Provenance gear_s, double final_drive, Provenance fd_s,
                               double eta, Provenance eta_s, double radius, Provenance radius_s,
                               double dt, int steps, double v0, bool has_traction, double mu, double fz,
                               Provenance traction_s);

GearKinResult gearing_kinematics(double redline, Provenance redline_s, double diameter, Provenance diameter_s,
                                 double target_kph, Provenance speed_s, double final_drive, Provenance fd_s,
                                 int gear_count, Provenance count_s, const double ratios[8], Provenance ratio_s);

SimState simulate_bicycle(double mass, double iz, double wheelbase, double front_fraction, bool has_cg, double cg_height,
                          double steer, double vx, double vy, double yaw_rate, double dt, int steps,
                          double mu_x, double mu_y, double cx, double cy, double drive_force, int driven_axle,
                          Provenance evidence);

SimState simulate_double_track(double mass, double iz, double wheelbase, double front_fraction, bool has_cg, double cg_height,
                               double track_front, double track_rear, double radius, double wheel_inertia,
                               double steer, double vx, double vy, double yaw_rate, double dt, int steps,
                               double mu_x, double mu_y, double cx, double cy,
                               double torque_front, double torque_rear, bool has_left, double left_fraction,
                               double brake_torque, const double omega0[4],
                               bool has_roll, double k_roll_front, double k_roll_rear,
                               Provenance evidence);

ParetoResult pareto_domination(const double* objectives, int n_cand, int n_obj);
OptimizeResult optimize_supplied_gears(double mass, double torque, double eta, double radius, double redline,
                                       double diameter, double dt, int steps, double v0,
                                       const double* final_drives, const double* gear_ratios, int n,
                                       Provenance evidence);

struct Calibration {
  bool valid = false;
  Class classification = Class::PhysicalAnalysis;
  double error = 0, abs_error = 0, rel_error = 0;
  bool has_relative = false;
  std::string limitations;
  std::string error_text;
};
Calibration compare_observation(double predicted, Provenance predicted_s, double observed, Provenance observed_s);

// Canonical ATLAS-ENG1 document. Every key is always emitted. Duplicate keys are conflicted.
std::string empty_vehicle_document();
bool migrate_phase2_vehicle(double mass_kg, double front_weight_fraction, double wheelbase_m, double track_m,
                            double tire_diameter_m, int drivetrain, double power_kw, double torque_nm,
                            std::string& document, std::string& error);
bool canonical_vehicle_document(const std::string& text, std::string& canonical, std::string& error);

}  // namespace atlas::eng
