#include "engineering.hpp"
#include "fp_env.hpp"
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <sstream>

namespace atlas::eng {
namespace {

bool finite(double x) { return std::isfinite(x); }

bool require_usable(Provenance state, const char* name, std::string& error) {
  if (!known_provenance(static_cast<int>(state))) {
    error = std::string(name) + " has an invalid provenance state";
    return false;
  }
  if (!usable(state)) {
    error = std::string(name) + " is " + provenance_name(state);
    return false;
  }
  return true;
}

bool require_number(double value, Provenance state, const char* name, std::string& error) {
  if (!require_usable(state, name, error)) return false;
  if (!finite(value)) {
    error = std::string(name) + " is not finite";
    return false;
  }
  return true;
}

void append_note(std::string& text, const char* note) {
  if (note == nullptr || note[0] == '\0') return;
  if (!text.empty()) text += ' ';
  text += note;
}

struct Field {
  const char* key;
  double value;
  Provenance state;
  bool seen;
};

constexpr int kFieldCount = 60;
const char* kKeys[kFieldCount] = {
    "mass_kg", "sprung_mass_kg", "unsprung_front_kg", "unsprung_rear_kg", "front_weight_fraction",
    "corner_fl_n", "corner_fr_n", "corner_rl_n", "corner_rr_n", "wheelbase_m", "track_front_m", "track_rear_m",
    "cg_x_from_front_m", "cg_height_m", "yaw_inertia_kgm2", "pitch_inertia_kgm2", "roll_inertia_kgm2",
    "wheel_inertia_kgm2", "tire_diameter_m", "motion_ratio_front", "motion_ratio_rear", "spring_front_npm",
    "spring_rear_npm", "bump_front_nsm", "rebound_front_nsm", "bump_rear_nsm", "rebound_rear_nsm",
    "arb_front_nmprad", "arb_rear_nmprad", "ride_height_m", "travel_m", "drivetrain", "power_w", "torque_nm",
    "redline_rpm", "gear_count", "gear_ratio_0", "gear_ratio_1", "gear_ratio_2", "gear_ratio_3", "gear_ratio_4",
    "gear_ratio_5", "gear_ratio_6", "gear_ratio_7", "final_drive", "drivetrain_efficiency",
    "awd_front_torque_fraction", "air_density_kgm3", "drag_coefficient", "frontal_area_m2", "cl_front", "cl_rear",
    "mu_long", "mu_lat", "slip_stiffness_x", "slip_stiffness_y", "load_sensitivity", "load_ref_n",
    "camber_stiffness", "surface_grip"};

void blank_fields(Field* fields) {
  for (int i = 0; i < kFieldCount; ++i) {
    fields[i].key = kKeys[i];
    fields[i].value = 0.0;
    fields[i].state = Provenance::Missing;
    fields[i].seen = false;
  }
}

int find_key(const std::string& key) {
  for (int i = 0; i < kFieldCount; ++i) {
    if (key == kKeys[i]) return i;
  }
  return -1;
}

void set_field(Field* fields, const char* key, double value, Provenance state) {
  const int i = find_key(key);
  if (i >= 0) {
    fields[i].value = value;
    fields[i].state = state;
    fields[i].seen = true;
  }
}

std::string write_fields(const Field* fields) {
  std::string out = "ATLAS-ENG1\n";
  char line[160];
  for (int i = 0; i < kFieldCount; ++i) {
    std::snprintf(line, sizeof line, "%s %a %d\n", fields[i].key, fields[i].value, static_cast<int>(fields[i].state));
    out += line;
  }
  return out;
}

double clip(double x, double lo, double hi) {
  if (x < lo) return lo;
  if (x > hi) return hi;
  return x;
}

bool steps_ok(int steps, double dt, std::string& error) {
  if (steps < 1 || steps > kStepMax) {
    error = "step count is outside [1, 100000]";
    return false;
  }
  if (!(finite(dt) && dt > 0.0 && dt <= kDtMax)) {
    error = "dt must be in (0, 0.05]";
    return false;
  }
  return true;
}

void scale_mu(double& mu, const char* label, std::string& notes) {
  if (mu < 0.0) {
    mu = 0.0;
    append_note(notes, label);
  }
}

}  // namespace

bool known_provenance(int state) { return state >= 0 && state <= static_cast<int>(Provenance::Conflicted); }

bool usable(Provenance state) {
  return state == Provenance::Verified || state == Provenance::UserEntered || state == Provenance::Measured ||
         state == Provenance::Estimated || state == Provenance::Unverified;
}

const char* provenance_name(Provenance state) {
  switch (state) {
    case Provenance::Verified: return "verified";
    case Provenance::UserEntered: return "user_entered";
    case Provenance::Measured: return "measured";
    case Provenance::Estimated: return "estimated";
    case Provenance::Unverified: return "unverified";
    case Provenance::Missing: return "missing";
    case Provenance::Unsupported: return "unsupported";
    case Provenance::Conflicted: return "conflicted";
  }
  return "invalid";
}

const char* class_name(Class c) {
  switch (c) {
    case Class::VerifiedGame: return "verified_game_recommendation";
    case Class::CalibratedGame: return "calibrated_game_recommendation";
    case Class::PhysicalAnalysis: return "physical_analysis_only";
    case Class::EngineeringHeuristic: return "engineering_heuristic";
    case Class::Insufficient: return "insufficient_evidence";
    case Class::Unsupported: return "unsupported";
    case Class::NotApplicable: return "not_applicable";
    case Class::InvalidInput: return "invalid_input";
  }
  return "invalid_input";
}

Provenance worst(Provenance a, Provenance b) {
  auto rank = [](Provenance p) {
    switch (p) {
      case Provenance::Conflicted: return 0;
      case Provenance::Missing: return 1;
      case Provenance::Unsupported: return 2;
      case Provenance::Unverified: return 3;
      case Provenance::Estimated: return 4;
      case Provenance::UserEntered: return 5;
      case Provenance::Measured: return 6;
      case Provenance::Verified: return 7;
    }
    return 0;
  };
  return rank(a) <= rank(b) ? a : b;
}

Class classification_for(Provenance evidence) {
  switch (evidence) {
    case Provenance::Verified:
    case Provenance::Measured:
    case Provenance::UserEntered:
    case Provenance::Estimated:
      return Class::PhysicalAnalysis;
    case Provenance::Unverified:
      return Class::EngineeringHeuristic;
    case Provenance::Unsupported:
      return Class::Unsupported;
    case Provenance::Conflicted:
      return Class::InvalidInput;
    case Provenance::Missing:
      return Class::Insufficient;
  }
  return Class::InvalidInput;
}

Metric dynamic_pressure(double rho, Provenance rho_s, double speed_mps, Provenance speed_s) {
  Metric m;
  std::string error;
  if (!require_number(rho, rho_s, "air_density", error) || !require_number(speed_mps, speed_s, "speed", error)) {
    m.explanation = error;
    m.limitations = "Dynamic pressure was not computed. Standard sea-level density was not substituted.";
    m.classification = classification_for(worst(rho_s, speed_s));
    m.evidence = worst(rho_s, speed_s);
    if (!known_provenance(static_cast<int>(rho_s)) || !known_provenance(static_cast<int>(speed_s))) {
      m.classification = Class::InvalidInput;
    }
    return m;
  }
  if (!(rho > 0.0) || speed_mps < 0.0) {
    m.classification = Class::InvalidInput;
    m.explanation = "air_density must be positive and speed must be non-negative";
    return m;
  }
  m.present = true;
  m.value = 0.5 * rho * speed_mps * speed_mps;
  m.evidence = worst(rho_s, speed_s);
  m.classification = classification_for(m.evidence);
  m.unit = "Pa";
  m.explanation = "Dynamic pressure q = 0.5 * air_density * speed^2. This is not a downforce.";
  if (!finite(m.value)) {
    m.present = false;
    m.classification = Class::InvalidInput;
    m.explanation = "dynamic pressure is not finite";
  }
  return m;
}

Metric aero_force(double rho, Provenance rho_s, double speed_mps, Provenance speed_s, double coefficient,
                  Provenance coefficient_s, double area, Provenance area_s, Metric* dynamic_pressure_out) {
  Metric q = dynamic_pressure(rho, rho_s, speed_mps, speed_s);
  if (dynamic_pressure_out) *dynamic_pressure_out = q;
  Metric force;
  if (!q.present) {
    force.explanation = q.explanation;
    force.limitations = "Aerodynamic force was not computed because dynamic pressure is unavailable.";
    force.evidence = q.evidence;
    force.classification = q.classification;
    return force;
  }
  std::string error;
  if (!require_number(coefficient, coefficient_s, "coefficient", error) || !require_number(area, area_s, "area", error)) {
    force.explanation = error;
    force.limitations = "Dynamic pressure is available. Force requires a supplied coefficient and area; neither was invented.";
    force.evidence = worst(q.evidence, worst(coefficient_s, area_s));
    force.classification = classification_for(force.evidence);
    if (!known_provenance(static_cast<int>(coefficient_s)) || !known_provenance(static_cast<int>(area_s))) {
      force.classification = Class::InvalidInput;
    }
    return force;
  }
  if (!(area > 0.0)) {
    force.classification = Class::InvalidInput;
    force.explanation = "area must be positive";
    return force;
  }
  force.present = true;
  force.value = q.value * coefficient * area;
  force.evidence = worst(worst(q.evidence, coefficient_s), area_s);
  force.classification = classification_for(force.evidence);
  force.unit = "N";
  force.explanation = "F = q * coefficient * area, with q = 0.5 * air_density * speed^2. Positive coefficient is downforce.";
  force.limitations = "This force is only as credible as the supplied coefficient, area, density, and speed.";
  if (!finite(force.value)) {
    force.present = false;
    force.classification = Class::InvalidInput;
    force.explanation = "aerodynamic force is not finite";
  }
  return force;
}

Metric derived_cg_x_from_front(double front_weight_fraction, Provenance ff_s, double wheelbase_m, Provenance wheelbase_s) {
  Metric m;
  std::string error;
  if (!require_number(front_weight_fraction, ff_s, "front_weight_fraction", error) ||
      !require_number(wheelbase_m, wheelbase_s, "wheelbase", error)) {
    m.explanation = error;
    m.limitations = "CG longitudinal position was not invented.";
    m.evidence = worst(ff_s, wheelbase_s);
    m.classification = known_provenance(static_cast<int>(ff_s)) && known_provenance(static_cast<int>(wheelbase_s))
                           ? classification_for(m.evidence)
                           : Class::InvalidInput;
    return m;
  }
  if (!(front_weight_fraction > 0.0 && front_weight_fraction < 1.0) || !(wheelbase_m > 0.0)) {
    m.classification = Class::InvalidInput;
    m.explanation = "front_weight_fraction must be in (0,1) and wheelbase must be positive";
    return m;
  }
  m.present = true;
  m.value = (1.0 - front_weight_fraction) * wheelbase_m;
  m.evidence = worst(ff_s, wheelbase_s);
  m.classification = classification_for(m.evidence);
  m.unit = "m";
  m.explanation = "Distance from the front axle to the CG derived from static weight distribution: (1 - front_weight_fraction) * wheelbase.";
  m.limitations = "This is not a measured CG height and does not locate the CG vertically.";
  return m;
}

TireForces tire_forces(const TireRequest& in) {
  TireForces out;
  std::string error;
  if (!require_number(in.fz, in.fz_s, "fz", error) || !require_number(in.kappa, in.kappa_s, "kappa", error) ||
      !require_number(in.alpha, in.alpha_s, "alpha", error) || !require_number(in.mu_x, in.mu_x_s, "mu_x", error) ||
      !require_number(in.mu_y, in.mu_y_s, "mu_y", error) || !require_number(in.cx, in.cx_s, "Cx", error) ||
      !require_number(in.cy, in.cy_s, "Cy", error)) {
    out.error = error;
    out.fx.explanation = error;
    out.fx.classification = Class::Insufficient;
    out.fy.classification = Class::Insufficient;
    return out;
  }
  if (!(in.fz >= 0.0) || !(in.mu_x >= 0.0) || !(in.mu_y >= 0.0) || !(in.cx >= 0.0) || !(in.cy >= 0.0)) {
    out.error = "fz, friction, and slip stiffness must be non-negative";
    out.fx.classification = Class::InvalidInput;
    out.fy.classification = Class::InvalidInput;
    return out;
  }
  Provenance evidence = worst(worst(worst(in.fz_s, in.kappa_s), worst(in.alpha_s, in.mu_x_s)),
                              worst(worst(in.mu_y_s, in.cx_s), in.cy_s));
  double mu_x = in.mu_x;
  double mu_y = in.mu_y;
  if (in.has_load) {
    if (!require_number(in.load_k, in.load_s, "load_sensitivity", error) || !(in.fz_ref > 0.0) || !finite(in.fz_ref)) {
      out.error = error.empty() ? "load reference load must be positive" : error;
      out.fx.classification = Class::InvalidInput;
      return out;
    }
    mu_x = mu_x * (1.0 - in.load_k * (in.fz - in.fz_ref) / in.fz_ref);
    mu_y = mu_y * (1.0 - in.load_k * (in.fz - in.fz_ref) / in.fz_ref);
    scale_mu(mu_x, "Load sensitivity reduced longitudinal friction to zero.", out.limitations);
    scale_mu(mu_y, "Load sensitivity reduced lateral friction to zero.", out.limitations);
    evidence = worst(evidence, in.load_s);
  } else {
    append_note(out.limitations, "Load sensitivity was not applied because its coefficient was not supplied.");
  }
  if (in.has_temperature) {
    if (!require_number(in.kt, in.temperature_s, "temperature_coefficient", error) || !finite(in.temp_c) || !finite(in.temp_ref)) {
      out.error = error.empty() ? "temperature inputs are not finite" : error;
      out.fx.classification = Class::InvalidInput;
      return out;
    }
    const double scale = 1.0 + in.kt * (in.temp_c - in.temp_ref);
    mu_x *= scale;
    mu_y *= scale;
    scale_mu(mu_x, "Temperature scaling reduced longitudinal friction to zero.", out.limitations);
    scale_mu(mu_y, "Temperature scaling reduced lateral friction to zero.", out.limitations);
    evidence = worst(evidence, in.temperature_s);
  } else {
    append_note(out.limitations, "Temperature effect is unsupported because no temperature coefficient was supplied.");
  }
  if (in.has_surface) {
    if (!require_number(in.surface, in.surface_s, "surface_grip", error) || !(in.surface >= 0.0)) {
      out.error = error.empty() ? "surface grip must be non-negative" : error;
      out.fx.classification = Class::InvalidInput;
      return out;
    }
    mu_x *= in.surface;
    mu_y *= in.surface;
    evidence = worst(evidence, in.surface_s);
  } else {
    append_note(out.limitations, "Surface grip was not applied because no surface factor was supplied.");
  }
  const double peak_x = mu_x * in.fz;
  const double peak_y = mu_y * in.fz;
  double fx = clip(in.cx * in.kappa, -peak_x, peak_x);
  double fy = -in.cy * in.alpha;
  if (in.has_camber) {
    if (!require_number(in.c_gamma, in.camber_s, "camber_stiffness", error) || !finite(in.camber)) {
      out.error = error.empty() ? "camber is not finite" : error;
      out.fx.classification = Class::InvalidInput;
      return out;
    }
    fy += in.c_gamma * in.camber;
    evidence = worst(evidence, in.camber_s);
  } else {
    append_note(out.limitations, "Camber effect is unsupported because camber stiffness was not supplied.");
  }
  fy = clip(fy, -peak_y, peak_y);
  if (peak_x > 0.0 && peak_y > 0.0) {
    const double nx = fx / peak_x;
    const double ny = fy / peak_y;
    const double rho2 = nx * nx + ny * ny;
    if (rho2 > 1.0) {
      const double scale = 1.0 / std::sqrt(rho2);
      fx *= scale;
      fy *= scale;
    }
  }
  if (!finite(fx) || !finite(fy) || !finite(mu_x) || !finite(mu_y)) {
    out.error = "tire force is not finite";
    out.fx.classification = Class::InvalidInput;
    return out;
  }
  out.valid = true;
  out.fx.present = true;
  out.fx.value = fx;
  out.fx.unit = "N";
  out.fx.evidence = evidence;
  out.fx.classification = classification_for(evidence);
  out.fx.explanation = "Piecewise-linear slip stiffness, friction saturation, then a friction ellipse. No Pacejka coefficients are assumed.";
  out.fy = out.fx;
  out.fy.value = fy;
  out.mu_x_eff = out.fx;
  out.mu_x_eff.value = mu_x;
  out.mu_x_eff.unit = "1";
  out.mu_y_eff = out.mu_x_eff;
  out.mu_y_eff.value = mu_y;
  out.fx.limitations = out.limitations;
  out.fy.limitations = out.limitations;
  return out;
}

SuspensionRates suspension_rates(double k_spring, Provenance k_s, double motion_ratio, Provenance mr_s, double corner_mass,
                                 Provenance mass_s, bool has_bump, double c_bump, Provenance bump_s, bool has_rebound,
                                 double c_rebound, Provenance rebound_s) {
  SuspensionRates out;
  std::string error;
  if (!require_number(k_spring, k_s, "spring_stiffness", error) || !require_number(motion_ratio, mr_s, "motion_ratio", error) ||
      !require_number(corner_mass, mass_s, "corner_mass", error)) {
    out.error = error;
    out.wheel_rate.explanation = error;
    out.wheel_rate.classification = Class::Insufficient;
    out.wheel_rate.limitations = "A motion ratio of 1 was not assumed.";
    return out;
  }
  if (!(k_spring > 0.0) || !(motion_ratio > 0.0) || !(corner_mass > 0.0)) {
    out.error = "spring stiffness, motion ratio, and corner mass must be positive";
    out.wheel_rate.classification = Class::InvalidInput;
    return out;
  }
  const Provenance evidence = worst(worst(k_s, mr_s), mass_s);
  const double k_wheel = k_spring * motion_ratio * motion_ratio;
  const double omega = std::sqrt(k_wheel / corner_mass);
  const double hz = omega / (2.0 * atlas::m2::kPi);
  const double c_crit = 2.0 * std::sqrt(k_wheel * corner_mass);
  if (!finite(k_wheel) || !finite(hz) || !finite(c_crit)) {
    out.error = "suspension rate is not finite";
    out.wheel_rate.classification = Class::InvalidInput;
    return out;
  }
  out.valid = true;
  out.wheel_rate.present = true;
  out.wheel_rate.value = k_wheel;
  out.wheel_rate.unit = "N/m";
  out.wheel_rate.evidence = evidence;
  out.wheel_rate.classification = classification_for(evidence);
  out.wheel_rate.explanation = "Wheel rate = spring stiffness * motion_ratio^2, with motion_ratio = spring_displacement / wheel_displacement.";
  out.frequency_hz = out.wheel_rate;
  out.frequency_hz.value = hz;
  out.frequency_hz.unit = "Hz";
  out.frequency_hz.explanation = "Ride frequency = (1 / (2*pi)) * sqrt(wheel_rate / corner_mass).";
  out.critical_damping = out.wheel_rate;
  out.critical_damping.value = c_crit;
  out.critical_damping.unit = "N*s/m";
  out.critical_damping.explanation = "Critical damping = 2 * sqrt(wheel_rate * corner_mass).";
  if (has_bump) {
    if (!require_number(c_bump, bump_s, "bump_damping", error) || !(c_bump >= 0.0)) {
      out.error = error.empty() ? "bump damping must be non-negative" : error;
      out.valid = false;
      return out;
    }
    out.zeta_bump = out.wheel_rate;
    out.zeta_bump.value = c_bump / c_crit;
    out.zeta_bump.unit = "1";
    out.zeta_bump.evidence = worst(evidence, bump_s);
    out.zeta_bump.classification = classification_for(out.zeta_bump.evidence);
    out.zeta_bump.explanation = "Bump damping ratio = bump coefficient / critical damping. The coefficient is SI, not a game slider.";
  } else {
    out.zeta_bump.explanation = "Bump damping ratio was not computed because no SI bump coefficient was supplied.";
    out.zeta_bump.classification = Class::Insufficient;
    out.zeta_bump.limitations = "A game damper slider was not interpreted as N*s/m.";
  }
  if (has_rebound) {
    if (!require_number(c_rebound, rebound_s, "rebound_damping", error) || !(c_rebound >= 0.0)) {
      out.error = error.empty() ? "rebound damping must be non-negative" : error;
      out.valid = false;
      return out;
    }
    out.zeta_rebound = out.wheel_rate;
    out.zeta_rebound.value = c_rebound / c_crit;
    out.zeta_rebound.unit = "1";
    out.zeta_rebound.evidence = worst(evidence, rebound_s);
    out.zeta_rebound.classification = classification_for(out.zeta_rebound.evidence);
    out.zeta_rebound.explanation = "Rebound damping ratio = rebound coefficient / critical damping.";
  } else {
    out.zeta_rebound.explanation = "Rebound damping ratio was not computed because no SI rebound coefficient was supplied.";
    out.zeta_rebound.classification = Class::Insufficient;
  }
  return out;
}

Metric longitudinal_load_transfer(double mass, Provenance mass_s, double ax, Provenance ax_s, double cg_height,
                                  Provenance h_s, double wheelbase, Provenance l_s) {
  Metric m;
  std::string error;
  if (!require_number(mass, mass_s, "mass", error) || !require_number(ax, ax_s, "ax", error) ||
      !require_number(cg_height, h_s, "cg_height", error) || !require_number(wheelbase, l_s, "wheelbase", error)) {
    m.explanation = error;
    m.limitations = "Longitudinal load transfer was not computed. CG height was not assumed.";
    m.evidence = worst(worst(mass_s, ax_s), worst(h_s, l_s));
    m.classification = Class::Insufficient;
    return m;
  }
  if (!(mass > 0.0) || !(cg_height > 0.0) || !(wheelbase > 0.0)) {
    m.classification = Class::InvalidInput;
    m.explanation = "mass, cg height, and wheelbase must be positive";
    return m;
  }
  m.present = true;
  m.value = -mass * ax * cg_height / wheelbase;
  m.unit = "N";
  m.evidence = worst(worst(mass_s, ax_s), worst(h_s, l_s));
  m.classification = classification_for(m.evidence);
  m.explanation = "Front-axle normal-load change = -mass * ax * cg_height / wheelbase. ax is positive forward, so braking increases front load.";
  if (!finite(m.value)) {
    m.present = false;
    m.classification = Class::InvalidInput;
    m.explanation = "load transfer is not finite";
  }
  return m;
}

Metric lateral_load_transfer(double mass, Provenance mass_s, double ay, Provenance ay_s, double cg_height,
                             Provenance h_s, double track, Provenance track_s) {
  Metric m;
  std::string error;
  if (!require_number(mass, mass_s, "mass", error) || !require_number(ay, ay_s, "ay", error) ||
      !require_number(cg_height, h_s, "cg_height", error) || !require_number(track, track_s, "track", error)) {
    m.explanation = error;
    m.limitations = "Lateral load transfer was not computed.";
    m.classification = Class::Insufficient;
    m.evidence = worst(worst(mass_s, ay_s), worst(h_s, track_s));
    return m;
  }
  if (!(mass > 0.0) || !(cg_height > 0.0) || !(track > 0.0)) {
    m.classification = Class::InvalidInput;
    m.explanation = "mass, cg height, and track must be positive";
    return m;
  }
  m.present = true;
  m.value = mass * ay * cg_height / track;
  m.unit = "N";
  m.evidence = worst(worst(mass_s, ay_s), worst(h_s, track_s));
  m.classification = classification_for(m.evidence);
  m.explanation = "Total left-to-right normal-load shift = mass * ay * cg_height / track. Positive ay (to the left) unloads the left wheels.";
  if (!finite(m.value)) {
    m.present = false;
    m.classification = Class::InvalidInput;
    m.explanation = "lateral load transfer is not finite";
  }
  return m;
}

Metric wheel_force(double torque, Provenance torque_s, double gear, Provenance gear_s, double final_drive,
                   Provenance fd_s, double eta, Provenance eta_s, double radius, Provenance radius_s, bool has_traction,
                   double mu, double fz, Provenance traction_s, double* delivered, int* limited) {
  Metric m;
  if (delivered) *delivered = 0.0;
  if (limited) *limited = 0;
  std::string error;
  if (!require_number(torque, torque_s, "torque", error) || !require_number(gear, gear_s, "gear_ratio", error) ||
      !require_number(final_drive, fd_s, "final_drive", error) || !require_number(eta, eta_s, "efficiency", error) ||
      !require_number(radius, radius_s, "radius", error)) {
    m.explanation = error;
    m.classification = Class::Insufficient;
    m.limitations = "No gear ratio or efficiency was assumed.";
    return m;
  }
  if (!(gear > 0.0) || !(final_drive > 0.0) || !(eta > 0.0 && eta <= 1.0) || !(radius > 0.0)) {
    m.classification = Class::InvalidInput;
    m.explanation = "gear and final drive must be positive, efficiency must be in (0,1], and radius must be positive";
    return m;
  }
  const double wheel_torque = torque * gear * final_drive * eta;
  double fx = wheel_torque / radius;
  int was_limited = 0;
  Provenance evidence = worst(worst(worst(torque_s, gear_s), worst(fd_s, eta_s)), radius_s);
  if (has_traction) {
    if (!require_number(mu, traction_s, "mu", error) || !(mu >= 0.0) || !(fz >= 0.0) || !finite(fz)) {
      m.explanation = error.empty() ? "traction fz must be non-negative" : error;
      m.classification = Class::InvalidInput;
      return m;
    }
    const double cap = mu * fz;
    if (fx > cap) {
      fx = cap;
      was_limited = 1;
    } else if (fx < -cap) {
      fx = -cap;
      was_limited = 1;
    }
    evidence = worst(evidence, traction_s);
  }
  if (!finite(fx) || !finite(wheel_torque)) {
    m.classification = Class::InvalidInput;
    m.explanation = "wheel force is not finite";
    return m;
  }
  m.present = true;
  m.value = wheel_torque;
  m.unit = "N*m";
  m.evidence = evidence;
  m.classification = classification_for(evidence);
  m.explanation = "Wheel torque = engine_torque * gear * final_drive * efficiency. Delivered longitudinal force is wheel_torque / radius.";
  if (!has_traction) m.limitations = "Traction limit was not applied because mu or normal load was not supplied.";
  if (delivered) *delivered = fx;
  if (limited) *limited = was_limited;
  return m;
}

LongSimResult longitudinal_sim(double mass, Provenance mass_s, double torque, Provenance torque_s, double gear,
                               Provenance gear_s, double final_drive, Provenance fd_s, double eta, Provenance eta_s,
                               double radius, Provenance radius_s, double dt, int steps, double v0, bool has_traction,
                               double mu, double fz, Provenance traction_s) {
  LongSimResult out;
  double delivered = 0.0;
  int limited = 0;
  Metric torque_metric = wheel_force(torque, torque_s, gear, gear_s, final_drive, fd_s, eta, eta_s, radius, radius_s,
                                     has_traction, mu, fz, traction_s, &delivered, &limited);
  if (!torque_metric.present) {
    out.error = torque_metric.explanation;
    out.classification = torque_metric.classification;
    out.limitations = torque_metric.limitations;
    return out;
  }
  std::string error;
  if (!require_number(mass, mass_s, "mass", error) || !(mass > 0.0) || !finite(v0)) {
    out.error = error.empty() ? "mass must be positive and initial speed finite" : error;
    out.classification = error.empty() ? Class::InvalidInput : Class::Insufficient;
    return out;
  }
  if (!steps_ok(steps, dt, error)) {
    out.error = error;
    out.classification = Class::InvalidInput;
    return out;
  }
  const double ax = delivered / mass;
  if (!finite(ax)) {
    out.error = "acceleration is not finite";
    out.classification = Class::InvalidInput;
    return out;
  }
  double v = v0;
  double s = 0.0;
  int done = 0;
  for (int i = 0; i < steps; ++i) {
    s += v * dt;
    v += ax * dt;
    ++done;
    if (!finite(s) || !finite(v)) {
      out.error = "non-finite longitudinal state";
      out.classification = Class::InvalidInput;
      out.steps_completed = done;
      return out;
    }
    if (v > kSpeedMax || v < -50.0) {
      out.error = "speed bound exceeded";
      out.classification = Class::InvalidInput;
      out.steps_completed = done;
      out.v = v;
      out.s = s;
      return out;
    }
  }
  out.valid = true;
  out.v = v;
  out.s = s;
  out.ax = ax;
  out.steps_completed = done;
  out.traction_limited = limited;
  out.evidence = worst(torque_metric.evidence, mass_s);
  out.classification = classification_for(out.evidence);
  out.limitations = "Explicit Euler: position uses the speed at the start of the step, then speed is updated. Constant torque; not an RPM-resolved curve. Rotational inertia is not included.";
  if (!has_traction) append_note(out.limitations, torque_metric.limitations.c_str());
  return out;
}

GearKinResult gearing_kinematics(double redline, Provenance redline_s, double diameter, Provenance diameter_s,
                                 double target_kph, Provenance speed_s, double final_drive, Provenance fd_s,
                                 int gear_count, Provenance count_s, const double ratios[8], Provenance ratio_s) {
  GearKinResult out;
  std::string error;
  if (!require_number(redline, redline_s, "redline", error) || !require_number(diameter, diameter_s, "tire_diameter", error) ||
      !require_number(target_kph, speed_s, "target_speed", error) || !require_number(final_drive, fd_s, "final_drive", error) ||
      !require_usable(count_s, "gear_count", error) || !require_usable(ratio_s, "gear_ratios", error)) {
    out.error = error;
    out.classification = Class::Insufficient;
    out.limitations = "No gear count or ratio was invented. The ABI v3 compatibility default of 6 is not used here.";
    return out;
  }
  if (!(redline > 0.0) || !(diameter > 0.0) || !(target_kph > 0.0) || !(final_drive > 0.0) || gear_count < 1 || gear_count > 8) {
    out.error = "redline, diameter, target speed, and final drive must be positive and gear_count must be in [1,8]";
    out.classification = Class::InvalidInput;
    return out;
  }
  const double circ = atlas::m2::kPi * diameter;
  const double kph_to_mps = 1000.0 / 3600.0;
  const double wheel_rpm_at_target = (target_kph * kph_to_mps / circ) * 60.0;
  for (int i = 0; i < gear_count; ++i) {
    if (!(finite(ratios[i]) && ratios[i] > 0.0)) {
      out.error = "each supplied gear ratio must be finite and positive";
      out.classification = Class::InvalidInput;
      return out;
    }
    const double overall = final_drive * ratios[i];
    const double wheel_rpm = redline / overall;
    out.speed_at_redline_kph[i] = (wheel_rpm / 60.0) * circ / kph_to_mps;
    out.rpm_at_target[i] = wheel_rpm_at_target * overall;
    if (i > 0) out.spacing[i - 1] = ratios[i - 1] / ratios[i];
    if (!finite(out.speed_at_redline_kph[i]) || !finite(out.rpm_at_target[i]) || (i > 0 && !finite(out.spacing[i - 1]))) {
      out.error = "gearing kinematics are not finite";
      out.classification = Class::InvalidInput;
      return out;
    }
  }
  out.valid = true;
  out.gear_count = gear_count;
  out.evidence = worst(worst(worst(redline_s, diameter_s), worst(speed_s, fd_s)), worst(count_s, ratio_s));
  out.classification = classification_for(out.evidence);
  out.limitations = "Kinematic analysis of supplied ratios only. It is not a gear-ratio optimization and it does not claim a game-legal ratio.";
  return out;
}

namespace {

bool axle_forces(double fz, double fx_cmd, double alpha, double mu_x, double mu_y, double cy, double& fx, double& fy,
                 std::string& error) {
  if (!(fz > 0.0)) {
    error = "axle normal load left the ground";
    return false;
  }
  if (std::fabs(alpha) > kSlipAngleMax) {
    error = "slip angle outside the 0.20 rad small-angle kinematic limit";
    return false;
  }
  const double peak_x = mu_x * fz;
  const double peak_y = mu_y * fz;
  fx = clip(fx_cmd, -peak_x, peak_x);
  fy = clip(-cy * alpha, -peak_y, peak_y);
  if (peak_x > 0.0 && peak_y > 0.0) {
    const double nx = fx / peak_x;
    const double ny = fy / peak_y;
    const double rho2 = nx * nx + ny * ny;
    if (rho2 > 1.0) {
      const double scale = 1.0 / std::sqrt(rho2);
      fx *= scale;
      fy *= scale;
    }
  }
  return finite(fx) && finite(fy);
}

}  // namespace

SimState simulate_bicycle(double mass, double iz, double wheelbase, double front_fraction, bool has_cg, double cg_height,
                          double steer, double vx, double vy, double yaw_rate, double dt, int steps, double mu_x,
                          double mu_y, double cx, double cy, double drive_force, int driven_axle, Provenance evidence) {
  (void)cx;
  SimState out;
  out.vx = vx;
  out.vy = vy;
  out.yaw_rate = yaw_rate;
  std::string error;
  if (!usable(evidence)) {
    out.error = "simulation evidence is not usable";
    out.classification = classification_for(evidence);
    return out;
  }
  if (!(mass > 0.0) || !(iz > 0.0) || !(wheelbase > 0.0) || !(front_fraction > 0.0 && front_fraction < 1.0) ||
      !(mu_x >= 0.0) || !(mu_y >= 0.0) || !(cy >= 0.0) || !finite(steer) || !finite(vx) || !finite(vy) ||
      !finite(yaw_rate) || !finite(drive_force) || (has_cg && !(cg_height > 0.0))) {
    out.error = "bicycle inputs are invalid";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (driven_axle < 0 || driven_axle > 2) {
    out.error = "driven_axle must be 0 front, 1 rear, or 2 both";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (!(vx >= kSpeedMin)) {
    out.error = "initial speed is below the 1 m/s small-angle model minimum";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (!steps_ok(steps, dt, error)) {
    out.error = error;
    out.classification = Class::InvalidInput;
    return out;
  }
  append_note(out.limitations, "Bicycle model: small-angle slip, explicit Euler, no wheel-spin state.");
  if (!has_cg) append_note(out.limitations, "CG height was not supplied, so longitudinal load transfer was not applied.");
  if (driven_axle == 2) append_note(out.limitations, "driven_axle 2 splits the supplied force equally. That split was requested, not inferred from an AWD differential.");
  const double lf = (1.0 - front_fraction) * wheelbase;
  const double lr = front_fraction * wheelbase;
  const double g = atlas::m2::kGravity;
  double ax_prev = 0.0;
  for (int i = 0; i < steps; ++i) {
    if (!(vx >= kSpeedMin) || vx > kSpeedMax) {
      out.stopped = 1;
      out.error = "speed left the model bounds";
      break;
    }
    const double alpha_f = (vy + lf * yaw_rate) / vx - steer;
    const double alpha_r = (vy - lr * yaw_rate) / vx;
    out.alpha_front = alpha_f;
    out.alpha_rear = alpha_r;
    double df = 0.0;
    if (has_cg) df = -mass * ax_prev * cg_height / wheelbase;
    const double fz_f = mass * g * front_fraction + df;
    const double fz_r = mass * g * (1.0 - front_fraction) - df;
    double fx_cmd_f = 0.0;
    double fx_cmd_r = 0.0;
    if (driven_axle == 0) fx_cmd_f = drive_force;
    else if (driven_axle == 1) fx_cmd_r = drive_force;
    else {
      fx_cmd_f = 0.5 * drive_force;
      fx_cmd_r = 0.5 * drive_force;
    }
    double fx_f = 0, fy_f = 0, fx_r = 0, fy_r = 0;
    if (!axle_forces(fz_f, fx_cmd_f, alpha_f, mu_x, mu_y, cy, fx_f, fy_f, error) ||
        !axle_forces(fz_r, fx_cmd_r, alpha_r, mu_x, mu_y, cy, fx_r, fy_r, error)) {
      out.stopped = 1;
      out.error = error;
      break;
    }
    const double fx = fx_f + fx_r;
    const double fy = fy_f + fy_r;
    const double mz = fy_f * lf - fy_r * lr;
    const double ax = fx / mass;
    const double ay = fy / mass;
    const double yaw_acc = mz / iz;
    if (!finite(ax) || !finite(ay) || !finite(yaw_acc)) {
      out.stopped = 1;
      out.error = "non-finite bicycle acceleration";
      break;
    }
    const double vx_new = vx + (ax + vy * yaw_rate) * dt;
    const double vy_new = vy + (ay - vx * yaw_rate) * dt;
    const double r_new = yaw_rate + yaw_acc * dt;
    if (!finite(vx_new) || !finite(vy_new) || !finite(r_new)) {
      out.stopped = 1;
      out.error = "non-finite bicycle state";
      break;
    }
    vx = vx_new;
    vy = vy_new;
    yaw_rate = r_new;
    ax_prev = ax;
    out.ax = ax;
    out.ay = ay;
    out.yaw_acc = yaw_acc;
    out.steps_completed = i + 1;
  }
  out.vx = vx;
  out.vy = vy;
  out.yaw_rate = yaw_rate;
  out.valid = out.error.empty();
  out.classification = out.valid ? classification_for(evidence) : Class::InvalidInput;
  return out;
}

SimState simulate_double_track(double mass, double iz, double wheelbase, double front_fraction, bool has_cg, double cg_height,
                               double track_front, double track_rear, double radius, double wheel_inertia, double steer,
                               double vx, double vy, double yaw_rate, double dt, int steps, double mu_x, double mu_y,
                               double cx, double cy, double torque_front, double torque_rear, bool has_left,
                               double left_fraction, double brake_torque, const double omega0[4], bool has_roll,
                               double k_roll_front, double k_roll_rear, Provenance evidence) {
  SimState out;
  out.vx = vx;
  out.vy = vy;
  out.yaw_rate = yaw_rate;
  for (int i = 0; i < 4; ++i) out.omega[i] = omega0 ? omega0[i] : 0.0;
  if (!usable(evidence)) {
    out.classification = classification_for(evidence);
    out.error = "simulation evidence is not usable";
    return out;
  }
  if (!(mass > 0.0) || !(iz > 0.0) || !(wheelbase > 0.0) || !(front_fraction > 0.0 && front_fraction < 1.0) ||
      !(track_front > 0.0) || !(track_rear > 0.0) || !(radius > 0.0) || !(wheel_inertia > 0.0) || !(mu_x >= 0.0) ||
      !(mu_y >= 0.0) || !(cx >= 0.0) || !(cy >= 0.0) || !(brake_torque >= 0.0) || !finite(steer) || !finite(vx) ||
      !finite(vy) || !finite(yaw_rate) || !finite(torque_front) || !finite(torque_rear)) {
    out.error = "double-track inputs are invalid";
    out.classification = Class::InvalidInput;
    return out;
  }
  const bool driven = torque_front != 0.0 || torque_rear != 0.0;
  if (driven && (!has_left || !(left_fraction >= 0.0 && left_fraction <= 1.0))) {
    out.error = "left/right torque fraction was not supplied; an equal split was not assumed";
    out.classification = Class::Insufficient;
    return out;
  }
  if (has_cg && !(cg_height > 0.0)) {
    out.error = "cg height must be positive when supplied";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (has_roll && (!(k_roll_front >= 0.0) || !(k_roll_rear >= 0.0) || !(k_roll_front + k_roll_rear > 0.0))) {
    out.error = "roll stiffness pair must be non-negative and not both zero";
    out.classification = Class::InvalidInput;
    return out;
  }
  for (int i = 0; i < 4; ++i) {
    if (!finite(out.omega[i])) {
      out.error = "initial wheel speed is not finite";
      out.classification = Class::InvalidInput;
      return out;
    }
  }
  std::string error;
  if (!(vx >= kSpeedMin)) {
    out.error = "initial speed is below the 1 m/s model minimum";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (!steps_ok(steps, dt, error)) {
    out.error = error;
    out.classification = Class::InvalidInput;
    return out;
  }
  append_note(out.limitations, "Double-track explicit Euler. Lateral load transfer is applied only when both axle roll stiffnesses are supplied.");
  if (!has_cg) append_note(out.limitations, "CG height missing: longitudinal load transfer was not applied.");
  if (!has_roll) append_note(out.limitations, "Roll stiffness missing: lateral load transfer was not applied.");
  const double lf = (1.0 - front_fraction) * wheelbase;
  const double lr = front_fraction * wheelbase;
  const double x[4] = {lf, lf, -lr, -lr};
  const double y[4] = {0.5 * track_front, -0.5 * track_front, 0.5 * track_rear, -0.5 * track_rear};
  const double g = atlas::m2::kGravity;
  double ax_prev = 0.0;
  double ay_prev = 0.0;
  double omega[4];
  for (int i = 0; i < 4; ++i) omega[i] = out.omega[i];
  for (int step = 0; step < steps; ++step) {
    if (!(vx >= kSpeedMin) || vx > kSpeedMax) {
      out.stopped = 1;
      out.error = "speed left the model bounds";
      break;
    }
    double fz[4];
    const double static_f = 0.5 * mass * g * front_fraction;
    const double static_r = 0.5 * mass * g * (1.0 - front_fraction);
    fz[0] = fz[1] = static_f;
    fz[2] = fz[3] = static_r;
    if (has_cg) {
      const double d_long = -mass * ax_prev * cg_height / wheelbase;
      fz[0] += 0.5 * d_long;
      fz[1] += 0.5 * d_long;
      fz[2] -= 0.5 * d_long;
      fz[3] -= 0.5 * d_long;
    }
    if (has_roll) {
      const double sumk = k_roll_front + k_roll_rear;
      const double front_share = k_roll_front / sumk;
      const double rear_share = 1.0 - front_share;
      const double shift_f = mass * ay_prev * cg_height * front_share / track_front;
      const double shift_r = mass * ay_prev * cg_height * rear_share / track_rear;
      fz[0] -= shift_f;
      fz[1] += shift_f;
      fz[2] -= shift_r;
      fz[3] += shift_r;
    }
    double fx_sum = 0.0, fy_sum = 0.0, mz = 0.0;
    double fx_w[4], fy_w[4];
    bool stop = false;
    for (int i = 0; i < 4; ++i) {
      const double vx_w = vx - yaw_rate * y[i];
      const double vy_w = vy + yaw_rate * x[i];
      if (!(std::fabs(vx_w) >= kSpeedMin)) {
        out.error = "contact-patch speed below the model minimum";
        stop = true;
        break;
      }
      const double alpha = vy_w / vx_w - (i < 2 ? steer : 0.0);
      if (std::fabs(alpha) > kSlipAngleMax) {
        out.error = "slip angle outside the 0.20 rad small-angle kinematic limit";
        stop = true;
        break;
      }
      if (!(fz[i] > 0.0)) {
        out.error = "a wheel normal load left the ground";
        stop = true;
        break;
      }
      const double kappa = (omega[i] * radius - vx_w) / std::fabs(vx_w);
      const double peak_x = mu_x * fz[i];
      const double peak_y = mu_y * fz[i];
      double fx = clip(cx * kappa, -peak_x, peak_x);
      double fy = clip(-cy * alpha, -peak_y, peak_y);
      if (peak_x > 0.0 && peak_y > 0.0) {
        const double rho2 = (fx / peak_x) * (fx / peak_x) + (fy / peak_y) * (fy / peak_y);
        if (rho2 > 1.0) {
          const double scale = 1.0 / std::sqrt(rho2);
          fx *= scale;
          fy *= scale;
        }
      }
      if (!finite(fx) || !finite(fy)) {
        out.error = "non-finite tire force";
        stop = true;
        break;
      }
      fx_w[i] = fx;
      fy_w[i] = fy;
      fx_sum += fx;
      fy_sum += fy;
      mz += x[i] * fy - y[i] * fx;
    }
    if (stop) {
      out.stopped = 1;
      break;
    }
    const double ax = fx_sum / mass;
    const double ay = fy_sum / mass;
    const double yaw_acc = mz / iz;
    const double vx_new = vx + (ax + vy * yaw_rate) * dt;
    const double vy_new = vy + (ay - vx * yaw_rate) * dt;
    const double r_new = yaw_rate + yaw_acc * dt;
    if (!finite(vx_new) || !finite(vy_new) || !finite(r_new)) {
      out.stopped = 1;
      out.error = "non-finite double-track state";
      break;
    }
    const double left = has_left ? left_fraction : 0.0;
    const double drive[4] = {torque_front * left, torque_front * (1.0 - left), torque_rear * left, torque_rear * (1.0 - left)};
    for (int i = 0; i < 4; ++i) {
      const double sign = omega[i] > 0.0 ? 1.0 : (omega[i] < 0.0 ? -1.0 : 0.0);
      const double t_net = drive[i] - sign * brake_torque - fx_w[i] * radius;
      omega[i] += (t_net / wheel_inertia) * dt;
      if (!finite(omega[i])) {
        out.stopped = 1;
        out.error = "non-finite wheel speed";
        stop = true;
        break;
      }
    }
    if (stop) break;
    vx = vx_new;
    vy = vy_new;
    yaw_rate = r_new;
    ax_prev = ax;
    ay_prev = ay;
    out.ax = ax;
    out.ay = ay;
    out.yaw_acc = yaw_acc;
    out.steps_completed = step + 1;
  }
  out.vx = vx;
  out.vy = vy;
  out.yaw_rate = yaw_rate;
  for (int i = 0; i < 4; ++i) out.omega[i] = omega[i];
  out.valid = out.error.empty();
  out.classification = out.valid ? classification_for(evidence) : (out.classification == Class::Insufficient ? out.classification : Class::InvalidInput);
  if (out.stopped && out.classification != Class::Insufficient) out.classification = Class::InvalidInput;
  return out;
}

ParetoResult pareto_domination(const double* objectives, int n_cand, int n_obj) {
  ParetoResult out;
  if (objectives == nullptr || n_cand < 1 || n_cand > 8 || n_obj < 1 || n_obj > 4) {
    out.error = "pareto needs 1..8 candidates and 1..4 objectives";
    out.classification = Class::InvalidInput;
    return out;
  }
  for (int i = 0; i < n_cand * n_obj; ++i) {
    if (!finite(objectives[i])) {
      out.error = "pareto objective is not finite";
      out.classification = Class::InvalidInput;
      return out;
    }
  }
  for (int i = 0; i < n_cand; ++i) {
    int dominated_by = 0;
    for (int j = 0; j < n_cand; ++j) {
      if (i == j) continue;
      bool le = true;
      bool lt = false;
      for (int k = 0; k < n_obj; ++k) {
        const double a = objectives[j * n_obj + k];
        const double b = objectives[i * n_obj + k];
        if (a > b) le = false;
        if (a < b) lt = true;
      }
      if (le && lt) ++dominated_by;
    }
    out.domination[i] = dominated_by;
  }
  out.valid = true;
  out.n = n_cand;
  out.classification = Class::PhysicalAnalysis;
  return out;
}

OptimizeResult optimize_supplied_gears(double mass, double torque, double eta, double radius, double redline, double diameter,
                                       double dt, int steps, double v0, const double* final_drives, const double* gear_ratios,
                                       int n, Provenance evidence) {
  OptimizeResult out;
  if (!usable(evidence)) {
    out.classification = classification_for(evidence);
    out.error = "optimization evidence is not usable";
    return out;
  }
  if (n < 0 || n > 8 || (n > 0 && (final_drives == nullptr || gear_ratios == nullptr))) {
    out.error = "candidate count must be in 0..8";
    out.classification = Class::InvalidInput;
    return out;
  }
  if (n == 0) {
    out.valid = true;
    out.classification = Class::Insufficient;
    out.error = "no candidate ratios were supplied";
    out.limitations = "Gear optimization did not invent ratio bounds or a final-drive range.";
    return out;
  }
  const Provenance user = evidence;
  double objectives[16];
  for (int i = 0; i < n; ++i) {
    LongSimResult sim = longitudinal_sim(mass, user, torque, user, gear_ratios[i], user, final_drives[i], user, eta, user,
                                         radius, user, dt, steps, v0, false, 0.0, 0.0, Provenance::Missing);
    if (!sim.valid) {
      out.error = sim.error;
      out.classification = sim.classification;
      out.limitations = sim.limitations;
      return out;
    }
    GearKinResult kin = gearing_kinematics(redline, user, diameter, user, 100.0, user, final_drives[i], user, 1, user,
                                           &gear_ratios[i], user);
    if (!kin.valid) {
      out.error = kin.error;
      out.classification = kin.classification;
      return out;
    }
    out.v_final[i] = sim.v;
    out.top_speed_kph[i] = kin.speed_at_redline_kph[0];
    objectives[2 * i] = -sim.v;
    objectives[2 * i + 1] = -kin.speed_at_redline_kph[0];
  }
  ParetoResult pareto = pareto_domination(objectives, n, 2);
  if (!pareto.valid) {
    out.error = pareto.error;
    out.classification = pareto.classification;
    return out;
  }
  out.valid = true;
  out.n = n;
  out.classification = Class::PhysicalAnalysis;
  for (int i = 0; i < n; ++i) out.domination[i] = pareto.domination[i];
  out.limitations = "Objectives are negative final speed and negative kinematic top speed, both lower-is-better. Constant torque, no rotational inertia, no traction limit, and no invented ratio bounds. A non-dominated set is not a single verified optimum.";
  return out;
}

Calibration compare_observation(double predicted, Provenance predicted_s, double observed, Provenance observed_s) {
  Calibration out;
  std::string error;
  if (!require_number(predicted, predicted_s, "predicted", error) || !require_number(observed, observed_s, "observed", error)) {
    out.classification = Class::Insufficient;
    out.error_text = error;
    out.limitations = "No comparison was invented from a missing observation.";
    return out;
  }
  out.valid = true;
  out.error = observed - predicted;
  out.abs_error = out.error < 0.0 ? -out.error : out.error;
  out.classification = Class::PhysicalAnalysis;
  out.limitations = "This is a numerical comparison of a supplied prediction and a supplied observation. Passing a formula test does not validate the model. Game calibration and real-world accuracy are separate and are not claimed here.";
  if (observed != 0.0) {
    out.has_relative = true;
    out.rel_error = out.error / observed;
    if (!finite(out.rel_error)) {
      out.has_relative = false;
      out.valid = false;
      out.classification = Class::InvalidInput;
      out.error_text = "relative error is not finite";
    }
  } else {
    out.limitations += " Relative error was not computed because the observation is zero.";
  }
  return out;
}

std::string empty_vehicle_document() {
  Field fields[kFieldCount];
  blank_fields(fields);
  return write_fields(fields);
}

bool migrate_phase2_vehicle(double mass_kg, double front_weight_fraction, double wheelbase_m, double track_m,
                            double tire_diameter_m, int drivetrain, double power_kw, double torque_nm,
                            std::string& document, std::string& error) {
  if (!(finite(mass_kg) && mass_kg >= 1.0 && mass_kg <= 100000.0) ||
      !(finite(front_weight_fraction) && front_weight_fraction >= 0.05 && front_weight_fraction <= 0.95) ||
      !(finite(wheelbase_m) && wheelbase_m >= 0.1 && wheelbase_m <= 20.0) ||
      !(finite(track_m) && track_m >= 0.1 && track_m <= 10.0) ||
      !(finite(tire_diameter_m) && tire_diameter_m >= 0.05 && tire_diameter_m <= 5.0) ||
      !(finite(power_kw) && power_kw >= 0.0 && power_kw <= 100000.0) ||
      !(finite(torque_nm) && torque_nm >= 0.0 && torque_nm <= 100000.0) || drivetrain < 0 || drivetrain > 2) {
    error = "phase2 vehicle input is outside the existing validation limits";
    return false;
  }
  Field fields[kFieldCount];
  blank_fields(fields);
  set_field(fields, "mass_kg", mass_kg, Provenance::UserEntered);
  set_field(fields, "front_weight_fraction", front_weight_fraction, Provenance::UserEntered);
  set_field(fields, "wheelbase_m", wheelbase_m, Provenance::UserEntered);
  set_field(fields, "track_front_m", track_m, Provenance::Estimated);
  set_field(fields, "track_rear_m", track_m, Provenance::Estimated);
  set_field(fields, "tire_diameter_m", tire_diameter_m, Provenance::UserEntered);
  set_field(fields, "drivetrain", static_cast<double>(drivetrain), Provenance::UserEntered);
  set_field(fields, "power_w", power_kw * 1000.0, Provenance::UserEntered);
  set_field(fields, "torque_nm", torque_nm, Provenance::UserEntered);
  document = write_fields(fields);
  error.clear();
  return true;
}

bool canonical_vehicle_document(const std::string& text, std::string& canonical, std::string& error) {
  Field fields[kFieldCount];
  blank_fields(fields);
  std::istringstream in(text);
  std::string line;
  if (!std::getline(in, line)) {
    error = "vehicle document is empty";
    return false;
  }
  if (!line.empty() && line.back() == '\r') line.pop_back();
  if (line != "ATLAS-ENG1") {
    error = "vehicle document must start with ATLAS-ENG1";
    return false;
  }
  while (std::getline(in, line)) {
    if (!line.empty() && line.back() == '\r') line.pop_back();
    if (line.empty()) continue;
    std::string key;
    std::string value_text;
    std::string state_text;
    std::istringstream row(line);
    if (!(row >> key >> value_text >> state_text)) {
      error = "vehicle document row is malformed";
      return false;
    }
    const int index = find_key(key);
    if (index < 0) {
      error = "unknown vehicle field " + key;
      return false;
    }
    char* end = nullptr;
    const double value = std::strtod(value_text.c_str(), &end);
    if (end == value_text.c_str() || *end != '\0' || !finite(value)) {
      error = "vehicle field value is not a finite number";
      return false;
    }
    char* state_end = nullptr;
    const long state = std::strtol(state_text.c_str(), &state_end, 10);
    if (state_end == state_text.c_str() || *state_end != '\0' || !known_provenance(static_cast<int>(state))) {
      error = "vehicle field provenance is invalid";
      return false;
    }
    if (fields[index].seen) {
      fields[index].state = Provenance::Conflicted;
    } else {
      fields[index].value = value;
      fields[index].state = static_cast<Provenance>(state);
      fields[index].seen = true;
    }
  }
  canonical = write_fields(fields);
  error.clear();
  return true;
}

}  // namespace atlas::eng
