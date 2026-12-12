#include "atlas_engine.h"
#include "engineering.hpp"
#include <cstring>
#include <new>
#include <string>

namespace {
void copy_text(char* dst, std::size_t n, const char* text) {
  if (dst == nullptr || n == 0) return;
  if (text == nullptr) text = "";
  std::size_t i = 0;
  for (; i + 1 < n && text[i] != '\0'; ++i) dst[i] = text[i];
  dst[i] = '\0';
}
void copy_text(char* dst, std::size_t n, const std::string& text) { copy_text(dst, n, text.c_str()); }

bool provenance_of(int state, atlas::eng::Provenance& out) {
  if (!atlas::eng::known_provenance(state)) return false;
  out = static_cast<atlas::eng::Provenance>(state);
  return true;
}

void prep(atlas_eng_result& local, const atlas::eng::Class classification, const std::string& explanation,
          const std::string& limitations) {
  std::memset(&local, 0, sizeof local);
  local.ok = 1;
  local.classification = static_cast<int>(classification);
  copy_text(local.model_version, sizeof local.model_version, atlas::eng::kModelVersion);
  copy_text(local.explanation, sizeof local.explanation, explanation);
  copy_text(local.limitations, sizeof local.limitations, limitations);
}

void put_metric(atlas_eng_result& local, int index, const atlas::eng::Metric& metric) {
  if (index < 0 || index >= ATLAS_ENG_OUT_CAP) return;
  local.evidence[index] = static_cast<int>(metric.evidence);
  local.present[index] = metric.present ? 1 : 0;
  local.values_out[index] = metric.present ? metric.value : 0.0;
  if (index + 1 > local.n_out) local.n_out = index + 1;
}

bool slot(const atlas_eng_request& in, int index, double& value, atlas::eng::Provenance& state, std::string& error, const char* name) {
  if (index < 0 || index >= in.n_values || index >= ATLAS_ENG_VALUE_CAP) {
    error = std::string(name) + " was not supplied";
    return false;
  }
  if (!provenance_of(in.states[index], state)) {
    error = std::string(name) + " has an invalid provenance state";
    return false;
  }
  value = in.values[index];
  return true;
}

bool optional_slot(const atlas_eng_request& in, int index, bool& present, double& value, atlas::eng::Provenance& state) {
  present = false;
  value = 0.0;
  state = atlas::eng::Provenance::Missing;
  if (index < 0 || index >= in.n_values || index >= ATLAS_ENG_VALUE_CAP) return true;
  if (!provenance_of(in.states[index], state)) return false;
  if (!atlas::eng::usable(state)) return true;
  present = true;
  value = in.values[index];
  return true;
}
}  // namespace

extern "C" int atlas_engineering_eval(const atlas_eng_request* in, atlas_eng_result* out, char* error, std::size_t error_size) {
  copy_text(error, error_size, "");
  if (out == nullptr) {
    copy_text(error, error_size, "null ABI argument");
    return 0;
  }
  const int caller_size = out->struct_size;
  if (caller_size < 8) {
    copy_text(error, error_size, "invalid struct_size");
    return 0;
  }
  const std::size_t n = caller_size < static_cast<int>(sizeof(atlas_eng_result)) ? static_cast<std::size_t>(caller_size) : sizeof(atlas_eng_result);
  auto store = [&](atlas_eng_result& local) {
    local.struct_size = caller_size;
    std::memcpy(out, &local, n);
  };
  auto fail = [&](const char* message) {
    atlas_eng_result local{};
    local.ok = 0;
    local.classification = ATLAS_CLASS_INVALID_INPUT;
    copy_text(local.error, sizeof local.error, message);
    copy_text(local.model_version, sizeof local.model_version, atlas::eng::kModelVersion);
    store(local);
    copy_text(error, error_size, message);
    return 0;
  };
  if (in == nullptr) return fail("null ABI argument");
  if (in->struct_size < static_cast<int>(sizeof(atlas_eng_request)) || in->n_values < 0 || in->n_values > ATLAS_ENG_VALUE_CAP) {
    return fail("invalid engineering request");
  }
  try {
    using atlas::eng::Provenance;
    atlas_eng_result local{};
    std::string slot_error;
    switch (in->op) {
      case ATLAS_ENG_DYNAMIC_PRESSURE: {
        double rho = 0, speed = 0;
        Provenance rho_s, speed_s;
        if (!slot(*in, 0, rho, rho_s, slot_error, "air_density") || !slot(*in, 1, speed, speed_s, slot_error, "speed")) {
          return fail(slot_error.c_str());
        }
        const atlas::eng::Metric q = atlas::eng::dynamic_pressure(rho, rho_s, speed, speed_s);
        prep(local, q.classification, q.explanation, q.limitations);
        put_metric(local, 0, q);
        store(local);
        return 1;
      }
      case ATLAS_ENG_AERO_FORCE: {
        double rho = 0, speed = 0, c = 0, area = 0;
        Provenance rs, ss, cs, as;
        if (!slot(*in, 0, rho, rs, slot_error, "air_density") || !slot(*in, 1, speed, ss, slot_error, "speed") ||
            !slot(*in, 2, c, cs, slot_error, "coefficient") || !slot(*in, 3, area, as, slot_error, "area")) {
          return fail(slot_error.c_str());
        }
        atlas::eng::Metric q;
        const atlas::eng::Metric force = atlas::eng::aero_force(rho, rs, speed, ss, c, cs, area, as, &q);
        prep(local, force.present ? force.classification : q.classification, force.explanation, force.limitations);
        put_metric(local, 0, q);
        put_metric(local, 1, force);
        if (!force.present) local.classification = static_cast<int>(force.classification);
        store(local);
        return 1;
      }
      case ATLAS_ENG_TIRE: {
        atlas::eng::TireRequest req;
        if (!slot(*in, 0, req.fz, req.fz_s, slot_error, "fz") || !slot(*in, 1, req.kappa, req.kappa_s, slot_error, "kappa") ||
            !slot(*in, 2, req.alpha, req.alpha_s, slot_error, "alpha") || !slot(*in, 3, req.mu_x, req.mu_x_s, slot_error, "mu_x") ||
            !slot(*in, 4, req.mu_y, req.mu_y_s, slot_error, "mu_y") || !slot(*in, 5, req.cx, req.cx_s, slot_error, "Cx") ||
            !slot(*in, 6, req.cy, req.cy_s, slot_error, "Cy")) {
          return fail(slot_error.c_str());
        }
        Provenance load_s, camber_s, temp_s, surface_s;
        if (!optional_slot(*in, 7, req.has_load, req.load_k, load_s) || !optional_slot(*in, 9, req.has_camber, req.camber, camber_s) ||
            !optional_slot(*in, 11, req.has_temperature, req.temp_c, temp_s) || !optional_slot(*in, 14, req.has_surface, req.surface, surface_s)) {
          return fail("invalid optional tire provenance");
        }
        req.load_s = load_s;
        req.camber_s = camber_s;
        req.temperature_s = temp_s;
        req.surface_s = surface_s;
        bool has_ref = false, has_gamma = false, has_tref = false, has_kt = false;
        Provenance ignored;
        if (!optional_slot(*in, 8, has_ref, req.fz_ref, ignored) || !optional_slot(*in, 10, has_gamma, req.c_gamma, req.camber_s) ||
            !optional_slot(*in, 12, has_tref, req.temp_ref, ignored) || !optional_slot(*in, 13, has_kt, req.kt, req.temperature_s)) {
          return fail("invalid optional tire provenance");
        }
        if (req.has_load && !has_ref) req.has_load = false;
        if (req.has_camber && !has_gamma) req.has_camber = false;
        if (!(req.has_temperature && has_tref && has_kt)) req.has_temperature = false;
        const atlas::eng::TireForces tire = atlas::eng::tire_forces(req);
        if (!tire.valid) {
          prep(local, tire.fx.classification == atlas::eng::Class::InvalidInput ? tire.fx.classification : atlas::eng::Class::Insufficient,
               tire.error, tire.limitations);
          store(local);
          return 1;
        }
        prep(local, tire.fx.classification, tire.fx.explanation, tire.limitations);
        put_metric(local, 0, tire.fx);
        put_metric(local, 1, tire.fy);
        put_metric(local, 2, tire.mu_x_eff);
        put_metric(local, 3, tire.mu_y_eff);
        store(local);
        return 1;
      }
      case ATLAS_ENG_SUSPENSION: {
        double k = 0, mr = 0, mass = 0;
        Provenance ks, mrs, ms;
        if (!slot(*in, 0, k, ks, slot_error, "spring") || !slot(*in, 1, mr, mrs, slot_error, "motion_ratio") ||
            !slot(*in, 2, mass, ms, slot_error, "corner_mass")) {
          return fail(slot_error.c_str());
        }
        bool has_bump = false, has_rebound = false;
        double cb = 0, cr = 0;
        Provenance bs, rs;
        if (!optional_slot(*in, 3, has_bump, cb, bs) || !optional_slot(*in, 4, has_rebound, cr, rs)) return fail("invalid damper provenance");
        const atlas::eng::SuspensionRates rates = atlas::eng::suspension_rates(k, ks, mr, mrs, mass, ms, has_bump, cb, bs, has_rebound, cr, rs);
        if (!rates.valid) {
          prep(local, rates.wheel_rate.classification == atlas::eng::Class::InvalidInput ? rates.wheel_rate.classification : atlas::eng::Class::Insufficient,
               rates.error.empty() ? rates.wheel_rate.explanation : rates.error, rates.wheel_rate.limitations);
          store(local);
          return 1;
        }
        prep(local, rates.wheel_rate.classification, rates.wheel_rate.explanation, "");
        put_metric(local, 0, rates.wheel_rate);
        put_metric(local, 1, rates.frequency_hz);
        put_metric(local, 2, rates.critical_damping);
        put_metric(local, 3, rates.zeta_bump);
        put_metric(local, 4, rates.zeta_rebound);
        store(local);
        return 1;
      }
      case ATLAS_ENG_LONGITUDINAL_TRANSFER: {
        double mass = 0, ax = 0, h = 0, L = 0;
        Provenance a, b, c, d;
        if (!slot(*in, 0, mass, a, slot_error, "mass") || !slot(*in, 1, ax, b, slot_error, "ax") ||
            !slot(*in, 2, h, c, slot_error, "cg_height") || !slot(*in, 3, L, d, slot_error, "wheelbase")) {
          return fail(slot_error.c_str());
        }
        const atlas::eng::Metric m = atlas::eng::longitudinal_load_transfer(mass, a, ax, b, h, c, L, d);
        prep(local, m.classification, m.explanation, m.limitations);
        put_metric(local, 0, m);
        store(local);
        return 1;
      }
      case ATLAS_ENG_LATERAL_TRANSFER: {
        double mass = 0, ay = 0, h = 0, track = 0;
        Provenance a, b, c, d;
        if (!slot(*in, 0, mass, a, slot_error, "mass") || !slot(*in, 1, ay, b, slot_error, "ay") ||
            !slot(*in, 2, h, c, slot_error, "cg_height") || !slot(*in, 3, track, d, slot_error, "track")) {
          return fail(slot_error.c_str());
        }
        const atlas::eng::Metric m = atlas::eng::lateral_load_transfer(mass, a, ay, b, h, c, track, d);
        prep(local, m.classification, m.explanation, m.limitations);
        put_metric(local, 0, m);
        store(local);
        return 1;
      }
      case ATLAS_ENG_WHEEL_FORCE: {
        double t = 0, g = 0, fd = 0, eta = 0, radius = 0;
        Provenance ts, gs, fds, es, rs;
        if (!slot(*in, 0, t, ts, slot_error, "torque") || !slot(*in, 1, g, gs, slot_error, "gear") ||
            !slot(*in, 2, fd, fds, slot_error, "final_drive") || !slot(*in, 3, eta, es, slot_error, "efficiency") ||
            !slot(*in, 4, radius, rs, slot_error, "radius")) {
          return fail(slot_error.c_str());
        }
        bool has_mu = false, has_fz = false;
        double mu = 0, fz = 0;
        Provenance mus, fzs;
        if (!optional_slot(*in, 5, has_mu, mu, mus) || !optional_slot(*in, 6, has_fz, fz, fzs)) return fail("invalid traction provenance");
        double delivered = 0;
        int limited = 0;
        const bool traction = has_mu && has_fz;
        const atlas::eng::Metric m = atlas::eng::wheel_force(t, ts, g, gs, fd, fds, eta, es, radius, rs, traction, mu, fz, mus, &delivered, &limited);
        prep(local, m.classification, m.explanation, m.limitations);
        put_metric(local, 0, m);
        if (m.present) {
          local.present[1] = 1;
          local.values_out[1] = delivered;
          local.evidence[1] = static_cast<int>(m.evidence);
          local.present[2] = 1;
          local.values_out[2] = static_cast<double>(limited);
          local.evidence[2] = static_cast<int>(m.evidence);
          local.n_out = 3;
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_GEARING_KINEMATICS: {
        double redline = 0, diameter = 0, speed = 0, fd = 0, count_value = 0;
        Provenance a, b, c, d, e, ratio_s;
        if (!slot(*in, 0, redline, a, slot_error, "redline") || !slot(*in, 1, diameter, b, slot_error, "diameter") ||
            !slot(*in, 2, speed, c, slot_error, "target_speed") || !slot(*in, 3, fd, d, slot_error, "final_drive") ||
            !slot(*in, 4, count_value, e, slot_error, "gear_count")) {
          return fail(slot_error.c_str());
        }
        if (!provenance_of(in->n_values > 5 ? in->states[5] : -1, ratio_s)) {
          prep(local, atlas::eng::Class::Insufficient, "gear ratios were not supplied", "No ratio was invented.");
          store(local);
          return 1;
        }
        const int gears = static_cast<int>(count_value);
        if (gears < 1 || gears > 8 || count_value != static_cast<double>(gears) || in->n_values < 5 + gears) {
          prep(local, atlas::eng::Class::InvalidInput, "gear_count must be an integer in [1,8] with that many ratios", "");
          store(local);
          return 1;
        }
        double ratios[8] = {};
        for (int i = 0; i < gears; ++i) ratios[i] = in->values[5 + i];
        const atlas::eng::GearKinResult kin = atlas::eng::gearing_kinematics(redline, a, diameter, b, speed, c, fd, d, gears, e, ratios, ratio_s);
        prep(local, kin.classification, kin.valid ? "Kinematic gearing from supplied ratios." : kin.error, kin.limitations);
        if (kin.valid) {
          local.n_out = 16 + (gears > 1 ? gears - 1 : 0);
          for (int i = 0; i < gears; ++i) {
            local.present[i] = 1;
            local.values_out[i] = kin.speed_at_redline_kph[i];
            local.evidence[i] = static_cast<int>(kin.evidence);
            local.present[8 + i] = 1;
            local.values_out[8 + i] = kin.rpm_at_target[i];
            local.evidence[8 + i] = static_cast<int>(kin.evidence);
          }
          for (int i = 0; i + 1 < gears; ++i) {
            local.present[16 + i] = 1;
            local.values_out[16 + i] = kin.spacing[i];
            local.evidence[16 + i] = static_cast<int>(kin.evidence);
          }
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_LONGITUDINAL_SIM: {
        double mass = 0, torque = 0, gear = 0, fd = 0, eta = 0, radius = 0, dt = 0, step_value = 0, v0 = 0;
        Provenance ps[9];
        const char* names[9] = {"mass", "torque", "gear", "final_drive", "efficiency", "radius", "dt", "steps", "v0"};
        double* vals[9] = {&mass, &torque, &gear, &fd, &eta, &radius, &dt, &step_value, &v0};
        for (int i = 0; i < 9; ++i) {
          if (!slot(*in, i, *vals[i], ps[i], slot_error, names[i])) return fail(slot_error.c_str());
        }
        bool has_mu = false, has_fz = false;
        double mu = 0, fz = 0;
        Provenance mus, fzs;
        if (!optional_slot(*in, 9, has_mu, mu, mus) || !optional_slot(*in, 10, has_fz, fz, fzs)) return fail("invalid traction provenance");
        const int steps = static_cast<int>(step_value);
        if (step_value != static_cast<double>(steps)) {
          prep(local, atlas::eng::Class::InvalidInput, "steps must be an integer", "");
          store(local);
          return 1;
        }
        const atlas::eng::LongSimResult sim = atlas::eng::longitudinal_sim(mass, ps[0], torque, ps[1], gear, ps[2], fd, ps[3], eta, ps[4],
                                                                          radius, ps[5], dt, steps, v0, has_mu && has_fz, mu, fz, mus);
        prep(local, sim.classification, sim.valid ? "Explicit Euler longitudinal step." : sim.error, sim.limitations);
        if (sim.valid || sim.steps_completed > 0) {
          local.present[0] = sim.valid ? 1 : 0;
          local.values_out[0] = sim.v;
          local.present[1] = sim.valid ? 1 : 0;
          local.values_out[1] = sim.s;
          local.present[2] = 1;
          local.values_out[2] = sim.steps_completed;
          local.present[3] = sim.valid ? 1 : 0;
          local.values_out[3] = sim.ax;
          local.present[4] = 1;
          local.values_out[4] = sim.traction_limited;
          local.n_out = 5;
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_PARETO: {
        double n_obj_v = 0, n_cand_v = 0;
        Provenance a, b;
        if (!slot(*in, 0, n_obj_v, a, slot_error, "n_obj") || !slot(*in, 1, n_cand_v, b, slot_error, "n_cand")) return fail(slot_error.c_str());
        const int n_obj = static_cast<int>(n_obj_v);
        const int n_cand = static_cast<int>(n_cand_v);
        if (n_obj_v != static_cast<double>(n_obj) || n_cand_v != static_cast<double>(n_cand) || in->n_values < 2 + n_obj * n_cand) {
          prep(local, atlas::eng::Class::InvalidInput, "pareto shape does not match n_obj and n_cand", "");
          store(local);
          return 1;
        }
        const atlas::eng::ParetoResult pareto = atlas::eng::pareto_domination(in->values + 2, n_cand, n_obj);
        prep(local, pareto.classification, pareto.valid ? "Domination count; lower objectives are better. Equal objectives do not dominate." : pareto.error, "");
        if (pareto.valid) {
          local.n_out = pareto.n;
          for (int i = 0; i < pareto.n; ++i) {
            local.present[i] = 1;
            local.values_out[i] = pareto.domination[i];
          }
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_CALIBRATE: {
        double predicted = 0, observed = 0;
        Provenance a, b;
        if (!slot(*in, 0, predicted, a, slot_error, "predicted") || !slot(*in, 1, observed, b, slot_error, "observed")) return fail(slot_error.c_str());
        const atlas::eng::Calibration cal = atlas::eng::compare_observation(predicted, a, observed, b);
        prep(local, cal.classification, cal.valid ? "observed - predicted" : cal.error_text, cal.limitations);
        if (cal.valid) {
          local.present[0] = 1;
          local.values_out[0] = cal.error;
          local.present[1] = 1;
          local.values_out[1] = cal.abs_error;
          local.present[2] = cal.has_relative ? 1 : 0;
          local.values_out[2] = cal.has_relative ? cal.rel_error : 0.0;
          local.n_out = 3;
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_OPTIMIZE_GEARS: {
        double mass = 0, torque = 0, eta = 0, radius = 0, redline = 0, diameter = 0, dt = 0, steps_v = 0, v0 = 0, n_v = 0;
        Provenance ps[10];
        double* vals[10] = {&mass, &torque, &eta, &radius, &redline, &diameter, &dt, &steps_v, &v0, &n_v};
        const char* names[10] = {"mass", "torque", "efficiency", "radius", "redline", "diameter", "dt", "steps", "v0", "n_cand"};
        for (int i = 0; i < 10; ++i) {
          if (!slot(*in, i, *vals[i], ps[i], slot_error, names[i])) return fail(slot_error.c_str());
        }
        const int steps = static_cast<int>(steps_v);
        const int n_cand = static_cast<int>(n_v);
        if (steps_v != static_cast<double>(steps) || n_v != static_cast<double>(n_cand) || n_cand < 0 || n_cand > 8 ||
            in->n_values < 10 + 2 * n_cand) {
          prep(local, atlas::eng::Class::InvalidInput, "gear candidate block is malformed", "No ratio bounds were invented.");
          store(local);
          return 1;
        }
        double finals[8] = {}, gears[8] = {};
        for (int i = 0; i < n_cand; ++i) {
          finals[i] = in->values[10 + 2 * i];
          gears[i] = in->values[11 + 2 * i];
        }
        const atlas::eng::OptimizeResult opt = atlas::eng::optimize_supplied_gears(mass, torque, eta, radius, redline, diameter, dt, steps, v0,
                                                                                  finals, gears, n_cand, ps[0]);
        prep(local, opt.classification, opt.valid && opt.n > 0 ? "Pareto comparison of supplied gear candidates." : opt.error, opt.limitations);
        if (opt.valid && opt.n > 0) {
          local.n_out = 24;
          for (int i = 0; i < opt.n; ++i) {
            local.present[i] = 1;
            local.values_out[i] = opt.domination[i];
            local.present[8 + i] = 1;
            local.values_out[8 + i] = opt.v_final[i];
            local.present[16 + i] = 1;
            local.values_out[16 + i] = opt.top_speed_kph[i];
          }
        }
        store(local);
        return 1;
      }
      case ATLAS_ENG_BICYCLE_SIM: {
        double mass = 0, iz = 0, wheelbase = 0, ff = 0, steer = 0, vx = 0, vy = 0, yaw = 0, dt = 0, steps_v = 0;
        double mu_x = 0, mu_y = 0, cx = 0, cy = 0, drive = 0, axle_v = 0;
        Provenance ps[17];
        double* vals[17] = {&mass, &iz, &wheelbase, &ff, nullptr, &steer, &vx, &vy, &yaw, &dt, &steps_v, &mu_x, &mu_y, &cx, &cy, &drive, &axle_v};
        const char* names[17] = {"mass", "yaw_inertia", "wheelbase", "front_weight_fraction", "cg_height", "steer", "vx", "vy", "yaw_rate", "dt", "steps", "mu_x", "mu_y", "Cx", "Cy", "drive_force", "driven_axle"};
        for (int i = 0; i < 17; ++i) {
          if (i == 4) continue;
          if (!slot(*in, i, *vals[i], ps[i], slot_error, names[i])) return fail(slot_error.c_str());
        }
        bool has_cg = false;
        double cg = 0;
        Provenance cg_s;
        if (!optional_slot(*in, 4, has_cg, cg, cg_s)) return fail("invalid cg provenance");
        const int steps = static_cast<int>(steps_v);
        const int axle = static_cast<int>(axle_v);
        if (steps_v != static_cast<double>(steps) || axle_v != static_cast<double>(axle)) {
          prep(local, atlas::eng::Class::InvalidInput, "steps and driven_axle must be integers", "");
          store(local);
          return 1;
        }
        const atlas::eng::SimState sim = atlas::eng::simulate_bicycle(mass, iz, wheelbase, ff, has_cg, cg, steer, vx, vy, yaw, dt, steps, mu_x, mu_y, cx, cy, drive, axle, ps[0]);
        prep(local, sim.classification, sim.valid ? "Fixed-step bicycle integration." : sim.error, sim.limitations);
        local.n_out = 9;
        const double outs[9] = {sim.vx, sim.vy, sim.yaw_rate, sim.ax, sim.ay, sim.yaw_acc, static_cast<double>(sim.steps_completed), sim.alpha_front, sim.alpha_rear};
        for (int i = 0; i < 9; ++i) {
          local.present[i] = sim.valid ? 1 : 0;
          local.values_out[i] = outs[i];
        }
        local.present[6] = 1;
        store(local);
        return 1;
      }
      case ATLAS_ENG_DOUBLE_TRACK_SIM: {
        double mass = 0, iz = 0, wheelbase = 0, ff = 0, tf = 0, tr = 0, radius = 0, inertia = 0;
        double steer = 0, vx = 0, vy = 0, yaw = 0, dt = 0, steps_v = 0, mu_x = 0, mu_y = 0, cx = 0, cy = 0;
        double t_front = 0, t_rear = 0, brake = 0;
        Provenance evidence;
        if (!slot(*in, 0, mass, evidence, slot_error, "mass") || !slot(*in, 1, iz, evidence, slot_error, "yaw_inertia") ||
            !slot(*in, 2, wheelbase, evidence, slot_error, "wheelbase") || !slot(*in, 3, ff, evidence, slot_error, "front_weight_fraction") ||
            !slot(*in, 5, tf, evidence, slot_error, "track_front") || !slot(*in, 6, tr, evidence, slot_error, "track_rear") ||
            !slot(*in, 7, radius, evidence, slot_error, "radius") || !slot(*in, 8, inertia, evidence, slot_error, "wheel_inertia") ||
            !slot(*in, 9, steer, evidence, slot_error, "steer") || !slot(*in, 10, vx, evidence, slot_error, "vx") ||
            !slot(*in, 11, vy, evidence, slot_error, "vy") || !slot(*in, 12, yaw, evidence, slot_error, "yaw_rate") ||
            !slot(*in, 13, dt, evidence, slot_error, "dt") || !slot(*in, 14, steps_v, evidence, slot_error, "steps") ||
            !slot(*in, 15, mu_x, evidence, slot_error, "mu_x") || !slot(*in, 16, mu_y, evidence, slot_error, "mu_y") ||
            !slot(*in, 17, cx, evidence, slot_error, "Cx") || !slot(*in, 18, cy, evidence, slot_error, "Cy") ||
            !slot(*in, 19, t_front, evidence, slot_error, "torque_front") || !slot(*in, 20, t_rear, evidence, slot_error, "torque_rear") ||
            !slot(*in, 22, brake, evidence, slot_error, "brake")) {
          return fail(slot_error.c_str());
        }
        bool has_cg = false, has_left = false, has_roll_f = false, has_roll_r = false;
        double cg = 0, left = 0, krf = 0, krr = 0;
        Provenance tmp;
        if (!optional_slot(*in, 4, has_cg, cg, tmp) || !optional_slot(*in, 21, has_left, left, tmp) ||
            !optional_slot(*in, 27, has_roll_f, krf, tmp) || !optional_slot(*in, 28, has_roll_r, krr, tmp)) {
          return fail("invalid optional double-track provenance");
        }
        double omega0[4] = {};
        for (int i = 0; i < 4; ++i) {
          Provenance os;
          if (!slot(*in, 23 + i, omega0[i], os, slot_error, "omega")) return fail(slot_error.c_str());
        }
        const int steps = static_cast<int>(steps_v);
        if (steps_v != static_cast<double>(steps)) {
          prep(local, atlas::eng::Class::InvalidInput, "steps must be an integer", "");
          store(local);
          return 1;
        }
        Provenance ev;
        if (!provenance_of(in->states[0], ev)) return fail("invalid mass provenance");
        const atlas::eng::SimState sim = atlas::eng::simulate_double_track(mass, iz, wheelbase, ff, has_cg, cg, tf, tr, radius, inertia, steer, vx, vy, yaw, dt, steps, mu_x, mu_y, cx, cy, t_front, t_rear, has_left, left, brake, omega0, has_roll_f && has_roll_r, krf, krr, ev);
        prep(local, sim.classification, sim.valid ? "Fixed-step double-track integration." : sim.error, sim.limitations);
        const double outs[10] = {sim.vx, sim.vy, sim.yaw_rate, sim.ax, sim.ay, sim.omega[0], sim.omega[1], sim.omega[2], sim.omega[3], static_cast<double>(sim.steps_completed)};
        local.n_out = 10;
        for (int i = 0; i < 10; ++i) {
          local.present[i] = (sim.valid || i == 9) ? 1 : 0;
          local.values_out[i] = outs[i];
        }
        store(local);
        return 1;
      }
      default:
        return fail("unknown engineering operation");
    }
  } catch (const std::bad_alloc&) {
    return fail("internal error: allocation failure");
  } catch (...) {
    return fail("internal error");
  }
}

extern "C" int atlas_vehicle_migrate_phase2(const atlas_phase2_vehicle_input* in, char* out, std::size_t out_size, std::size_t* needed,
                                            char* error, std::size_t error_size) {
  copy_text(error, error_size, "");
  if (needed) *needed = 0;
  if (in == nullptr) {
    copy_text(error, error_size, "null ABI argument");
    return 0;
  }
  try {
    std::string document, err;
    if (!atlas::eng::migrate_phase2_vehicle(in->mass_kg, in->front_weight_fraction, in->wheelbase_m, in->track_m, in->tire_diameter_m,
                                            in->drivetrain, in->power_kw, in->torque_nm, document, err)) {
      copy_text(error, error_size, err.c_str());
      return 0;
    }
    if (needed) *needed = document.size();
    if (out == nullptr || out_size <= document.size()) {
      copy_text(error, error_size, "output buffer too small");
      return 0;
    }
    std::memcpy(out, document.data(), document.size());
    out[document.size()] = '\0';
    return 1;
  } catch (const std::bad_alloc&) {
    copy_text(error, error_size, "internal error: allocation failure");
    return 0;
  } catch (...) {
    copy_text(error, error_size, "internal error");
    return 0;
  }
}

extern "C" int atlas_vehicle_document_check(const char* text, std::size_t length, char* report, std::size_t report_size, char* error,
                                            std::size_t error_size) {
  copy_text(error, error_size, "");
  if (text == nullptr) {
    copy_text(error, error_size, "null ABI argument");
    return 0;
  }
  try {
    std::string canonical, err;
    if (!atlas::eng::canonical_vehicle_document(std::string(text, length), canonical, err)) {
      copy_text(error, error_size, err.c_str());
      return 0;
    }
    if (report == nullptr || report_size <= canonical.size()) {
      copy_text(error, error_size, "output buffer too small");
      return 0;
    }
    std::memcpy(report, canonical.data(), canonical.size());
    report[canonical.size()] = '\0';
    return 1;
  } catch (const std::bad_alloc&) {
    copy_text(error, error_size, "internal error: allocation failure");
    return 0;
  } catch (...) {
    copy_text(error, error_size, "internal error");
    return 0;
  }
}
