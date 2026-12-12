#include "domains.hpp"
#include "fp_env.hpp"
#include <cmath>

namespace atlas::tuning {
namespace {

DomainFinding finding(ParameterId id, Availability avail, EvidenceKind ev, Confidence conf,
                      const char* unit, const char* expl, const char* effect, const char* warn) {
  DomainFinding f{};
  f.id = id;
  f.has_current = false;
  f.current = 0.0;
  f.has_proposed = false;
  f.proposed = 0.0;
  f.evidence = ev;
  f.confidence = conf;
  f.availability = avail;
  f.unit = unit ? unit : "";
  f.explanation = expl ? expl : "";
  f.expected_effect = effect ? effect : "";
  f.warning = warn ? warn : "";
  return f;
}

void set_current(DomainFinding& f, const SetupValues& setup, int index) {
  if (index >= 0 && index < 21 && setup.has_value[index] && std::isfinite(setup.values[index])) {
    f.has_current = true;
    f.current = setup.values[index];
  }
}

bool in_closed(double x, double lo, double hi) {
  return std::isfinite(x) && x >= lo && x <= hi;
}

}  // namespace

const char* parameter_id_name(ParameterId id) {
  switch (id) {
    case ParameterId::PressureFront: return "pressure_front";
    case ParameterId::PressureRear: return "pressure_rear";
    case ParameterId::SpringFront: return "spring_front";
    case ParameterId::SpringRear: return "spring_rear";
    case ParameterId::RideFront: return "ride_front";
    case ParameterId::RideRear: return "ride_rear";
    case ParameterId::BumpFront: return "bump_front";
    case ParameterId::BumpRear: return "bump_rear";
    case ParameterId::ReboundFront: return "rebound_front";
    case ParameterId::ReboundRear: return "rebound_rear";
    case ParameterId::ArbFront: return "arb_front";
    case ParameterId::ArbRear: return "arb_rear";
    case ParameterId::CamberFront: return "camber_front";
    case ParameterId::CamberRear: return "camber_rear";
    case ParameterId::ToeFront: return "toe_front";
    case ParameterId::ToeRear: return "toe_rear";
    case ParameterId::Caster: return "caster";
    case ParameterId::DiffAccel: return "diff_accel";
    case ParameterId::DiffDecel: return "diff_decel";
    case ParameterId::DiffCenter: return "diff_center";
    case ParameterId::BrakeBalance: return "brake_balance";
    case ParameterId::BrakePressure: return "brake_pressure";
    case ParameterId::FinalDrive: return "final_drive";
    case ParameterId::AeroFront: return "aero_front";
    case ParameterId::AeroRear: return "aero_rear";
    default: return nullptr;
  }
}

const char* evidence_kind_name(EvidenceKind e) {
  switch (e) {
    case EvidenceKind::Missing: return "missing";
    case EvidenceKind::UnconfirmedFixture: return "unconfirmed_fixture";
    case EvidenceKind::Verified: return "verified";
    case EvidenceKind::UserEntered: return "user_entered";
    case EvidenceKind::Unverified: return "unverified";
    case EvidenceKind::Unsupported: return "unsupported";
    default: return nullptr;
  }
}

const char* confidence_name(Confidence c) {
  switch (c) {
    case Confidence::None: return "none";
    case Confidence::Low: return "low";
    case Confidence::Medium: return "medium";
    case Confidence::High: return "high";
    default: return nullptr;
  }
}

const char* availability_name(Availability a) {
  switch (a) {
    case Availability::Available: return "available";
    case Availability::PhysicalOnly: return "physical_only";
    case Availability::EvidenceInsufficient: return "evidence_insufficient";
    case Availability::Unsupported: return "unsupported";
    case Availability::InvalidInput: return "invalid_input";
    case Availability::NotApplicable: return "not_applicable";
    default: return nullptr;
  }
}

bool analyze_tire_pressure(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  const double wf = ctx.chassis.weights.front_corner_n;
  const double wr = ctx.chassis.weights.rear_corner_n;
  const double track = ctx.chassis.track_m;
  if (!(std::isfinite(wf) && std::isfinite(wr) && std::isfinite(track) && track > 0.0 && wf > 0.0 && wr > 0.0)) {
    error = "invalid tire-pressure load inputs";
    return false;
  }
  // Corner weight divided by track (N/m). This is not a tire load index and not contact pressure.
  const double front_load_index = wf / track;
  const double rear_load_index = wr / track;
  if (!std::isfinite(front_load_index) || !std::isfinite(rear_load_index)) {
    error = "non-finite tire load index";
    return false;
  }
  const double load_sum = front_load_index + rear_load_index;
  if (!(load_sum > 0.0) || !std::isfinite(load_sum)) {
    error = "invalid tire load balance";
    return false;
  }
  const double balance = front_load_index / load_sum;

  // Diagnostic load indices only — never proposed as tire-pressure slider values.
  auto front = finding(ParameterId::PressureFront, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                       "N/m",
                       ("Front corner weight / track = " + std::to_string(front_load_index)
                        + " N/m. Not a tire load index, not contact pressure, and not a Forza pressure slider.").c_str(),
                       "Higher front load relative to rear tends to increase front contact demand; pressure targets need verified ranges.",
                       "No verified game pressure min/max/increment. Load index is not proposed as a pressure setting.");
  if (ctx.has_baseline) set_current(front, ctx.baseline, 15);

  auto rear = finding(ParameterId::PressureRear, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                      "N/m",
                      ("Rear corner weight / track = " + std::to_string(rear_load_index)
                       + " N/m. Not a tire load index, not contact pressure, and not a Forza pressure slider.").c_str(),
                      "Rear load share informs cold-pressure balance once a verified pressure scale exists.",
                      "No verified game pressure min/max/increment. Load index is not proposed as a pressure setting.");
  if (ctx.has_baseline) set_current(rear, ctx.baseline, 16);

  if (ctx.has_tire_temps) {
    if (!in_closed(ctx.tire_temp_front_c, -40.0, 200.0) || !in_closed(ctx.tire_temp_rear_c, -40.0, 200.0)) {
      error = "invalid tire temperature inputs";
      return false;
    }
    const double dT = ctx.tire_temp_front_c - ctx.tire_temp_rear_c;
    if (dT > 15.0) {
      front.warning = "Front tires report substantially hotter than rear; investigate pressure/camber balance with measured data.";
      front.expected_effect = "Reducing relative front thermal load may improve front grip consistency when verified.";
    } else if (dT < -15.0) {
      rear.warning = "Rear tires report substantially hotter than front; investigate pressure/camber balance with measured data.";
    }
  }

  if (balance > 0.58) {
    front.explanation += " Static load is front-biased.";
  } else if (balance < 0.42) {
    rear.explanation += " Static load is rear-biased.";
  }

  if (ctx.profile.tire_pressure < 0.5) {
    front.confidence = Confidence::None;
    rear.confidence = Confidence::None;
  }

  if (!ctx.ranges_verified) {
    front.availability = Availability::PhysicalOnly;
    rear.availability = Availability::PhysicalOnly;
    front.evidence = EvidenceKind::Unverified;
    rear.evidence = EvidenceKind::Unverified;
  }

  out.push_back(front);
  out.push_back(rear);
  return true;
}

bool analyze_gearing_kinematics(const atlas::phase3::GearingInput& in, const atlas::phase3::GearingOutput* solved_or_null,
                                GearingAnalysis& out, std::string& error) {
  out = GearingAnalysis{};
  atlas::phase3::GearingOutput solved{};
  if (solved_or_null == nullptr) {
    if (!atlas::phase3::solve_gearing(in, solved, error)) return false;
  } else {
    solved = *solved_or_null;
  }
  if (solved.gear_count < 2 || solved.gear_count > 8) {
    error = "invalid gear_count in gearing solution";
    return false;
  }
  if (!(std::isfinite(solved.final_drive) && solved.final_drive > 0.0)
      || !(std::isfinite(in.tire_diameter_m) && in.tire_diameter_m > 0.0)
      || !(std::isfinite(in.redline_rpm) && in.redline_rpm > 0.0)
      || !(std::isfinite(in.target_speed_kph) && in.target_speed_kph > 0.0)) {
    error = "non-finite gearing kinematics inputs";
    return false;
  }
  GearingAnalysis a{};
  a.gear_count = solved.gear_count;
  a.final_drive = solved.final_drive;
  a.predicted_top_speed_kph = solved.predicted_top_speed_kph;
  const double circ = atlas::m2::kPi * in.tire_diameter_m;
  const double kph_to_mps = 1000.0 / 3600.0;
  double spacing_sum = 0.0;
  double spacing_min = 0.0;
  double spacing_max = 0.0;
  for (int i = 0; i < solved.gear_count && i < 8; ++i) {
    if (!(std::isfinite(solved.ratios[i]) && solved.ratios[i] > 0.0)) {
      error = "non-finite gear ratio in solution";
      return false;
    }
    a.ratios[i] = solved.ratios[i];
    a.overall[i] = solved.final_drive * solved.ratios[i];
    const double wheel_rpm = in.redline_rpm / a.overall[i];
    a.speed_at_redline_kph[i] = (wheel_rpm / 60.0) * circ / kph_to_mps;
    const double wheel_rpm_at_target = (in.target_speed_kph * kph_to_mps / circ) * 60.0;
    a.rpm_at_target_speed[i] = wheel_rpm_at_target * a.overall[i];
    if (!std::isfinite(a.overall[i]) || !std::isfinite(a.speed_at_redline_kph[i]) || !std::isfinite(a.rpm_at_target_speed[i])) {
      error = "non-finite gearing kinematic outputs";
      return false;
    }
    if (i > 0 && i < 8) {
      a.spacing_ratio[i - 1] = solved.ratios[i - 1] / solved.ratios[i];
      if (!std::isfinite(a.spacing_ratio[i - 1])) {
        error = "non-finite gear spacing";
        return false;
      }
      spacing_sum += a.spacing_ratio[i - 1];
      if (i == 1) {
        spacing_min = spacing_max = a.spacing_ratio[0];
      } else {
        if (a.spacing_ratio[i - 1] < spacing_min) spacing_min = a.spacing_ratio[i - 1];
        if (a.spacing_ratio[i - 1] > spacing_max) spacing_max = a.spacing_ratio[i - 1];
      }
    }
  }
  a.mean_spacing = solved.gear_count > 1 ? spacing_sum / static_cast<double>(solved.gear_count - 1) : 0.0;
  a.spacing_spread = spacing_max - spacing_min;
  // Heuristic flags (documented thresholds): torque>500 N·m with overall[0]>12, or 1st-gear top < 15% of target.
  a.traction_warning = (in.torque_nm > 500.0 && a.overall[0] > 12.0);
  a.power_band_warning = (a.speed_at_redline_kph[0] < in.target_speed_kph * 0.15);
  a.notes = "Kinematic gearing analysis uses tire diameter and redline. Legacy final-drive/ratio solver constants are "
            "unsupported and are not emitted as tune recommendations.";
  out = a;
  error.clear();
  return true;
}

bool analyze_gearing(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  if (!ctx.has_redline || !ctx.has_target_speed) {
    auto f = finding(ParameterId::FinalDrive, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                     "", "Redline RPM and target speed are required for gearing analysis.",
                     "", "Provide redline_rpm and target_speed_kph to enable kinematic gearing analysis.");
    out.push_back(f);
    error.clear();
    return true;
  }
  if (!in_closed(ctx.redline_rpm, 100.0, 100000.0) || !in_closed(ctx.target_speed_kph, 1.0, 2000.0)) {
    auto f = finding(ParameterId::FinalDrive, Availability::InvalidInput, EvidenceKind::Missing, Confidence::None,
                     "", "Redline RPM or target speed is outside the accepted analysis range.",
                     "", "Provide finite redline in (100,100000] and target speed in (1,2000] kph.");
    out.push_back(f);
    error.clear();
    return true;
  }
  if (!(ctx.chassis.torque_nm > 0.0) || !std::isfinite(ctx.chassis.torque_nm)) {
    auto f = finding(ParameterId::FinalDrive, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                     "", "Positive finite torque is required for gearing analysis.",
                     "", "Torque was missing or non-positive; no silent torque substitution is performed.");
    out.push_back(f);
    error.clear();
    return true;
  }
  int gears = 6;
  bool used_v3_gear_default = false;
  if (ctx.requested_gear_count == 0) {
    gears = 6;  // documented ABI v3 compatibility default; labeled on the finding, not silent
    used_v3_gear_default = true;
  } else if (ctx.requested_gear_count >= 2 && ctx.requested_gear_count <= 8) {
    gears = ctx.requested_gear_count;
  } else {
    auto f = finding(ParameterId::FinalDrive, Availability::InvalidInput, EvidenceKind::Missing, Confidence::None,
                     "", "Gear count must be 0 (default 6) or an integer in [2,8].",
                     "", "Invalid gear_count was rejected; it was not silently clamped.");
    out.push_back(f);
    error.clear();
    return true;
  }
  atlas::phase3::GearingInput gin{};
  gin.redline_rpm = ctx.redline_rpm;
  gin.tire_diameter_m = ctx.chassis.tire_radius_m * 2.0;
  gin.gear_count = gears;
  gin.target_speed_kph = ctx.target_speed_kph;
  gin.torque_nm = ctx.chassis.torque_nm;
  gin.drivetrain = ctx.chassis.drivetrain;

  GearingAnalysis analysis{};
  if (!analyze_gearing_kinematics(gin, nullptr, analysis, error)) return false;

  // Do not propose unsupported legacy final-drive constants as tune values.
  std::string expl = analysis.notes;
  if (used_v3_gear_default) {
    expl += " ABI v3 compatibility: gear_count 0 was treated as 6 gears. That default is not a measured transmission. ABI v4 gearing rejects a missing gear count.";
  }
  expl += " Mean spacing=";
  expl += std::to_string(analysis.mean_spacing);
  expl += "; predicted top speed (kinematic/legacy mix)=";
  expl += std::to_string(analysis.predicted_top_speed_kph);
  expl += " kph.";
  auto fd = finding(ParameterId::FinalDrive, Availability::EvidenceInsufficient, EvidenceKind::UnconfirmedFixture, Confidence::None,
                    "ratio",
                    expl.c_str(),
                    ctx.discipline == Discipline::Drag || ctx.discipline == Discipline::Speed
                        ? "Shorter overall gearing favors acceleration; taller favors top speed."
                        : "Balanced spacing targets continuous power delivery for the selected discipline.",
                    "Legacy gearing calibration constants remain unsupported. No final-drive slider value is proposed.");
  if (ctx.has_baseline && ctx.baseline.has_gearing && std::isfinite(ctx.baseline.final_drive)) {
    fd.has_current = true;
    fd.current = ctx.baseline.final_drive;
  }
  if (analysis.traction_warning) {
    fd.warning += " High launch overall ratio with high torque may exceed available traction.";
  }
  if (analysis.power_band_warning) {
    fd.warning += " First-gear speed at redline is a small fraction of the target speed.";
  }
  out.push_back(fd);
  return true;
}

bool analyze_alignment(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  const bool circuitish = ctx.discipline == Discipline::Circuit || ctx.discipline == Discipline::Road;
  const bool drift = ctx.discipline == Discipline::Drift;
  const bool straight = ctx.discipline == Discipline::Drag || ctx.discipline == Discipline::Speed;

  auto add = [&](ParameterId id, int baseline_index, const char* expl, const char* effect) {
    // Text-only handling tendencies — not a numeric physical model and not a slider proposal.
    auto f = finding(id, Availability::EvidenceInsufficient, EvidenceKind::Unverified, Confidence::Low, "deg",
                     expl, effect,
                     "No verified game camber/toe/caster ranges. Directional handling notes only; no optimal setting is claimed.");
    if (ctx.has_baseline) set_current(f, ctx.baseline, baseline_index);
    if (ctx.profile.alignment < 0.4) f.confidence = Confidence::None;
    out.push_back(f);
  };

  add(ParameterId::CamberFront, 10,
      circuitish ? "Negative front camber increases outer-tire contact in cornering; excess harms braking and straight-line wear."
                 : (straight ? "Near-zero front camber favors straight-line contact patch."
                             : "Front camber trades cornering contact for straight-line stability."),
      circuitish ? "More negative front camber → stronger mid-corner front grip (physical tendency)."
                 : "Less negative front camber → more even straight-line contact.");
  add(ParameterId::CamberRear, 11,
      drift ? "Less rear negative camber can ease initiation; more supports rear bite on exit."
            : "Rear camber affects rear contact under lateral load.",
      "Rear camber changes rear lateral capacity and exit stability.");
  add(ParameterId::ToeFront, 12,
      "Front toe-out quickens turn-in; toe-in stabilizes straight-line tracking.",
      straight ? "Prefer near-zero / slight toe-in for stability." : "Small toe-out aids entry response.");
  add(ParameterId::ToeRear, 13,
      "Rear toe-in increases stability; toe-out increases rotation (and instability).",
      drift ? "Reduced rear toe-in aids rotation; increases snap risk." : "Rear toe-in favors stability.");
  add(ParameterId::Caster, 14,
      "Higher caster increases self-aligning torque and camber gain with steer.",
      "Higher caster → heavier/self-centering steering feel and high-speed stability.");
  return true;
}

bool analyze_arb(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  double kf = 0.0, kr = 0.0;
  // Relative spring contribution only. Do not invent game ARB slider values, and do not substitute
  // a unit spring rate when the caller did not supply both spring magnitudes.
  const bool has_sf = ctx.has_baseline && ctx.baseline.has_value[0] && std::isfinite(ctx.baseline.values[0]) && ctx.baseline.values[0] > 0.0;
  const bool has_sr = ctx.has_baseline && ctx.baseline.has_value[1] && std::isfinite(ctx.baseline.values[1]) && ctx.baseline.values[1] > 0.0;
  if (!has_sf || !has_sr) {
    const char* msg = "Front and rear spring magnitudes were not both supplied, so roll-stiffness share was not computed.";
    const char* warn = "A unit spring rate was not substituted, and a game ARB slider was not inferred.";
    out.push_back(finding(ParameterId::ArbFront, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    out.push_back(finding(ParameterId::ArbRear, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    return true;
  }
  const double spring_f = ctx.baseline.values[0];
  const double spring_r = ctx.baseline.values[1];
  // Use values as-entered for relative roll-stiffness share. Absolute N·m/rad requires verified SI rates.
  if (!atlas::m2::spring_roll_stiffness_nm_per_rad(spring_f, ctx.chassis.track_m, kf, error)) return false;
  if (!atlas::m2::spring_roll_stiffness_nm_per_rad(spring_r, ctx.chassis.track_m, kr, error)) return false;
  const double sum = kf + kr;
  if (!(sum > 0.0) || !std::isfinite(sum)) {
    error = "invalid roll-stiffness balance";
    return false;
  }
  const double spring_front_share = kf / sum;

  auto front = finding(ParameterId::ArbFront, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                       "relative",
                       ("Front spring-roll share ≈ " + std::to_string(spring_front_share)
                        + ". Stiffer front ARB increases front roll stiffness share → understeer tendency.").c_str(),
                       "Stiffer front ARB → more understeer / less front grip in transient roll.",
                       "No verified ARB slider ranges. Relative spring-roll share is diagnostic only — not proposed as a game ARB setting.");
  auto rear = finding(ParameterId::ArbRear, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                      "relative",
                      ("Rear spring-roll share ≈ " + std::to_string(1.0 - spring_front_share)
                       + ". Stiffer rear ARB increases rear roll stiffness share → oversteer tendency.").c_str(),
                      "Stiffer rear ARB → more oversteer / less rear grip in transient roll.",
                      "No verified ARB slider ranges. Relative spring-roll share is diagnostic only — not proposed as a game ARB setting.");
  if (ctx.has_baseline) {
    set_current(front, ctx.baseline, 8);
    set_current(rear, ctx.baseline, 9);
  }
  if (ctx.discipline == Discipline::Drift) {
    rear.expected_effect = "For drift objectives, relatively freer rear (or stiffer front) aids rotation — still not a verified game setting.";
  }
  if (ctx.profile.arb < 0.4) {
    front.confidence = Confidence::None;
    rear.confidence = Confidence::None;
  }
  out.push_back(front);
  out.push_back(rear);
  return true;
}

bool analyze_springs_ride(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  const double mf = ctx.chassis.weights.front_corner_n / atlas::m2::kGravity;
  const double mr = ctx.chassis.weights.rear_corner_n / atlas::m2::kGravity;

  // Physical target ride frequencies by discipline (Hz). These are engineering heuristics, not game values.
  double hz_f = 1.4, hz_r = 1.5;
  switch (ctx.discipline) {
    case Discipline::Circuit: hz_f = 2.0; hz_r = 2.15; break;
    case Discipline::Road: hz_f = 1.7; hz_r = 1.85; break;
    case Discipline::Street: hz_f = 1.45; hz_r = 1.55; break;
    case Discipline::Drag: hz_f = 1.3; hz_r = 1.6; break;
    case Discipline::Drift: hz_f = 1.6; hz_r = 1.5; break;
    case Discipline::OffRoad:
    case Discipline::CrossCountry:
    case Discipline::Rally: hz_f = 1.2; hz_r = 1.25; break;
    case Discipline::Speed: hz_f = 1.5; hz_r = 1.6; break;
    default: break;
  }

  if (!(mf > 0.0 && mr > 0.0 && std::isfinite(mf) && std::isfinite(mr))) {
    error = "invalid corner masses for spring analysis";
    return false;
  }
  const double k_f = mf * (2.0 * atlas::m2::kPi * hz_f) * (2.0 * atlas::m2::kPi * hz_f);  // N/m
  const double k_r = mr * (2.0 * atlas::m2::kPi * hz_r) * (2.0 * atlas::m2::kPi * hz_r);
  if (!std::isfinite(k_f) || !std::isfinite(k_r) || !(k_f > 0.0) || !(k_r > 0.0)) {
    error = "non-finite spring rate targets";
    return false;
  }

  auto sf = finding(ParameterId::SpringFront, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                    "N/m",
                    ("Front spring rate k=m(2πf)² with heuristic f=" + std::to_string(hz_f)
                     + " Hz, equal L/R sprung corner mass, and an assumed motion ratio of 1. That motion ratio was not measured.").c_str(),
                    "Higher front rate → less pitch/roll compliance at the front; may increase understeer if rear is softer.",
                    "Target frequencies are engineering heuristics, not verified Forza spring units.");
  sf.has_proposed = true;
  sf.proposed = k_f;
  auto sr = finding(ParameterId::SpringRear, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                    "N/m",
                    ("Rear spring rate k=m(2πf)² with heuristic f=" + std::to_string(hz_r)
                     + " Hz and equal L/R sprung corner mass, motion ratio=1 (no unsprung mass).").c_str(),
                    "Higher rear rate → less rear compliance; may increase oversteer if front is softer.",
                    "Target frequencies are engineering heuristics, not verified Forza spring units.");
  sr.has_proposed = true;
  sr.proposed = k_r;

  auto rf = finding(ParameterId::RideFront, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                    "", "Ride-height game units require verified platform ranges and ground-clearance constraints.",
                    "", "Ride height cannot be recommended without verified game ranges and clearance data.");
  auto rr = finding(ParameterId::RideRear, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                    "", "Ride-height game units require verified platform ranges and ground-clearance constraints.",
                    "", "Ride height cannot be recommended without verified game ranges and clearance data.");

  if (ctx.has_baseline) {
    set_current(sf, ctx.baseline, 0);
    set_current(sr, ctx.baseline, 1);
    set_current(rf, ctx.baseline, 2);
    set_current(rr, ctx.baseline, 3);
  }
  if (ctx.profile.compliance > 0.8) {
    sf.explanation += " Discipline prioritizes compliance.";
    sr.explanation += " Discipline prioritizes compliance.";
  }
  out.push_back(sf);
  out.push_back(sr);
  out.push_back(rf);
  out.push_back(rr);
  return true;
}

bool analyze_damping(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  const double mf = ctx.chassis.weights.front_corner_n / atlas::m2::kGravity;
  const double mr = ctx.chassis.weights.rear_corner_n / atlas::m2::kGravity;

  double k_f = 0.0, k_r = 0.0;
  bool used_physical_spring_targets = false;
  if (ctx.has_baseline && ctx.baseline.has_value[0] && ctx.baseline.has_value[1]
      && std::isfinite(ctx.baseline.values[0]) && std::isfinite(ctx.baseline.values[1])
      && ctx.baseline.values[0] > 1000.0 && ctx.baseline.values[1] > 1000.0) {
    // Accept baseline only when values are already in plausible SI N/m. Do not invent a kN→N conversion
    // from unverified fixture/game slider scales.
    k_f = ctx.baseline.values[0];
    k_r = ctx.baseline.values[1];
  } else {
    // Derive from springs domain targets (same frequency defaults as springs analyzer) — SI N/m.
    std::vector<DomainFinding> springs;
    std::string e;
    if (!analyze_springs_ride(ctx, springs, e)) { error = e; return false; }
    for (const auto& s : springs) {
      if (s.id == ParameterId::SpringFront && s.has_proposed) k_f = s.proposed;
      if (s.id == ParameterId::SpringRear && s.has_proposed) k_r = s.proposed;
    }
    used_physical_spring_targets = true;
  }
  if (!(k_f > 0.0 && k_r > 0.0) || !std::isfinite(k_f) || !std::isfinite(k_r)) {
    const char* msg = "Damping analysis requires SI spring rates (N/m) or valid spring targets.";
    const char* warn = "Fixture/game spring slider values are not silently converted into physical damping coefficients.";
    out.push_back(finding(ParameterId::BumpFront, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    out.push_back(finding(ParameterId::BumpRear, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    out.push_back(finding(ParameterId::ReboundFront, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    out.push_back(finding(ParameterId::ReboundRear, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    return true;
  }
  (void)used_physical_spring_targets;

  double cc_f = 0.0, cc_r = 0.0;
  if (!atlas::m2::critical_damping(k_f, mf, cc_f, error)) return false;
  if (!atlas::m2::critical_damping(k_r, mr, cc_r, error)) return false;

  // ζ_total budget is partitioned: bump gets 0.35, rebound 0.65. ζ targets are engineering heuristics.
  double zeta = 0.3;
  if (ctx.discipline == Discipline::Circuit || ctx.discipline == Discipline::Road) zeta = 0.35;
  if (ctx.discipline == Discipline::OffRoad || ctx.discipline == Discipline::Rally || ctx.discipline == Discipline::CrossCountry) zeta = 0.25;

  const double bump_share = 0.35;
  const double reb_share = 0.65;

  std::vector<DomainFinding> local;
  auto mk = [&](ParameterId id, double value, int baseline_index, const char* expl) {
    if (!std::isfinite(value) || !(value > 0.0)) {
      error = "non-finite damping coefficient";
      return false;
    }
    auto f = finding(id, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low, "N·s/m",
                     expl,
                     "Higher damping slows suspension motion; excess bump feels harsh, excess rebound packs down.",
                     "Damping coefficients are physical SI. ζ_total and bump/rebound splits are engineering heuristics; Forza damper mapping requires verified ranges.");
    f.has_proposed = true;
    f.proposed = value;
    if (ctx.has_baseline) set_current(f, ctx.baseline, baseline_index);
    local.push_back(f);
    return true;
  };

  if (!mk(ParameterId::BumpFront, cc_f * zeta * bump_share, 4, "Front bump damping = ζ_total·0.35·c_c from critical damping.")) return false;
  if (!mk(ParameterId::BumpRear, cc_r * zeta * bump_share, 5, "Rear bump damping = ζ_total·0.35·c_c from critical damping.")) return false;
  if (!mk(ParameterId::ReboundFront, cc_f * zeta * reb_share, 6, "Front rebound damping = ζ_total·0.65·c_c from critical damping.")) return false;
  if (!mk(ParameterId::ReboundRear, cc_r * zeta * reb_share, 7, "Rear rebound damping = ζ_total·0.65·c_c from critical damping.")) return false;
  out.insert(out.end(), local.begin(), local.end());
  return true;
}

bool analyze_aero(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  if (!ctx.chassis.adjustable_aero) {
    auto f = finding(ParameterId::AeroFront, Availability::NotApplicable, EvidenceKind::Unsupported, Confidence::None,
                     "", "Vehicle reports no adjustable aero.", "", "Aero parameters are not applicable for this configuration.");
    out.push_back(f);
    auto r = f;
    r.id = ParameterId::AeroRear;
    out.push_back(r);
    return true;
  }
  if (!ctx.has_target_speed) {
    const char* msg = "Target speed required for speed-dependent aero load analysis.";
    const char* warn = "Provide target_speed_kph. Drag/downforce coefficients are not fabricated.";
    out.push_back(finding(ParameterId::AeroFront, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    out.push_back(finding(ParameterId::AeroRear, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None, "", msg, "", warn));
    return true;
  }

  // Physical dynamic pressure only. Cl/A are NOT invented; dynamic pressure is not proposed as an aero slider.
  if (!std::isfinite(ctx.target_speed_kph) || ctx.target_speed_kph <= 0.0) {
    error = "invalid aero target speed";
    return false;
  }
  const double v = ctx.target_speed_kph * (1000.0 / 3600.0);
  const double q = 0.5 * 1.225 * v * v;  // Pa, standard air density assumption
  if (!std::isfinite(q) || !(q >= 0.0)) {
    error = "non-finite dynamic pressure";
    return false;
  }
  auto front = finding(ParameterId::AeroFront, Availability::PhysicalOnly, EvidenceKind::Unverified, Confidence::Low,
                       "Pa",
                       ("Dynamic pressure q=½ρv² ≈ " + std::to_string(q)
                        + " Pa. Air density 1.225 kg/m³ is the ISO 2533 sea-level reference used only because density was not an input; it is not a measured ambient density. Downforce needs a supplied coefficient and area.").c_str(),
                       "Aero load grows with speed squared. Front/rear aero balance shifts high-speed handling.",
                       "No validated Cl or frontal area. Dynamic pressure is diagnostic only and is not proposed as a wing/aero slider.");
  auto rear = front;
  rear.id = ParameterId::AeroRear;
  rear.explanation = ("Dynamic pressure reference q≈ " + std::to_string(q)
                      + " Pa for rear aero discussion. Validated rear Cl is required for force predictions.").c_str();
  if (ctx.has_baseline && ctx.baseline.has_aero) {
    if (std::isfinite(ctx.baseline.aero_front_n)) { front.has_current = true; front.current = ctx.baseline.aero_front_n; }
    if (std::isfinite(ctx.baseline.aero_rear_n)) { rear.has_current = true; rear.current = ctx.baseline.aero_rear_n; }
  }
  if (ctx.profile.aero < 0.3) {
    front.confidence = Confidence::None;
    rear.confidence = Confidence::None;
  }
  out.push_back(front);
  out.push_back(rear);
  return true;
}

bool analyze_braking(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  auto pressure = finding(ParameterId::BrakePressure, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                          "", "Brake pressure slider scaling is game-specific and unverified.",
                          "", "No verified brake-pressure range. Enter your own value; engine will not invent one.");
  if (ctx.has_baseline) set_current(pressure, ctx.baseline, 20);

  auto balance = finding(ParameterId::BrakeBalance, Availability::EvidenceInsufficient, EvidenceKind::Missing, Confidence::None,
                         "front_axle_share",
                         "Ideal front brake share needs CG height and a modeled deceleration.",
                         "More front bias stabilizes entry but risks front lockup; more rear risks rotation/instability.",
                         "Provide cg_height_m for physical brake-balance analysis. Assumed CG values are not silently substituted.");

  if (ctx.chassis.has_cg_height) {
    atlas::m2::LongitudinalTransfer xfer{};
    // Domain default modeled decelerations (engineering heuristics, not game constants).
    const double decel = (ctx.discipline == Discipline::Circuit || ctx.discipline == Discipline::Road) ? 1.0 : 0.8;
    std::string e;
    if (atlas::m2::brake_front_share(ctx.chassis, decel, xfer, e)) {
      balance.availability = Availability::PhysicalOnly;
      balance.evidence = EvidenceKind::Unverified;
      balance.confidence = Confidence::Low;
      balance.has_proposed = true;
      balance.proposed = xfer.front_axle_share;
      balance.explanation = std::string("Physical front axle brake share = ff + (a/g)(h/L) with modeled a/g=")
                            + std::to_string(decel) + " (discipline default heuristic).";
      balance.warning = "Deceleration is a modeled analysis input, not a verified game constant. Result is not a Forza brake-balance slider recommendation.";
      if (xfer.front_axle_share > 0.85) {
        balance.warning += " Very high front share increases front lockup risk if tire/grip data cannot support it.";
      } else if (xfer.front_axle_share < 0.45) {
        balance.warning += " Low front share increases rear lockup / instability risk under hard braking.";
      }
    } else {
      balance.warning = e;
    }
  }

  if (ctx.has_baseline) set_current(balance, ctx.baseline, 19);
  out.push_back(balance);
  out.push_back(pressure);
  return true;
}

bool analyze_differential(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error) {
  error.clear();
  const auto dt = ctx.chassis.drivetrain;

  auto accel = finding(ParameterId::DiffAccel, Availability::EvidenceInsufficient, EvidenceKind::Unverified, Confidence::Low,
                       "relative",
                       "Acceleration locking resists inside-wheel spin on throttle.",
                       "Higher accel lock → stronger traction, less inside rotation on exit.",
                       "No verified differential slider ranges; no lock percentage is invented.");
  auto decel = finding(ParameterId::DiffDecel, Availability::EvidenceInsufficient, EvidenceKind::Unverified, Confidence::Low,
                       "relative",
                       "Deceleration locking resists unlock on lift / trailing throttle.",
                       "Higher decel lock → more stability on entry; lower aids rotation.",
                       "No verified differential slider ranges; no lock percentage is invented.");

  if (dt == atlas::phase2::Drivetrain::FWD) {
    accel.explanation = "FWD: moderate accel lock helps traction; excess can induce understeer on exit.";
    if (ctx.discipline == Discipline::Drift) {
      accel.availability = Availability::NotApplicable;
      accel.warning = "Drift objectives are generally not applicable to FWD differential strategies in this engine.";
    }
  } else if (dt == atlas::phase2::Drivetrain::RWD) {
    if (ctx.discipline == Discipline::Drift) {
      accel.expected_effect = "Lower accel lock eases initiation; higher aids exit pull — physical tendency only.";
      decel.expected_effect = "Lower decel lock aids entry rotation for drift objectives.";
    } else if (ctx.discipline == Discipline::Drag) {
      accel.expected_effect = "Higher accel lock favors straight-line launch traction.";
    }
  } else {  // AWD
    auto center = finding(ParameterId::DiffCenter, Availability::EvidenceInsufficient, EvidenceKind::Unverified, Confidence::Low,
                          "relative",
                          "Center differential distributes torque front/rear on AWD.",
                          "More rear bias increases rotation potential; more front bias increases stability.",
                          "Center differential applies only to AWD. No verified game center-diff ranges; no lock percentage is invented.");
    if (ctx.has_baseline && ctx.baseline.has_diff_center) {
      center.has_current = true;
      center.current = ctx.baseline.diff_center;
    }
    out.push_back(center);
  }

  // Explicitly do not emit center diff for FWD/RWD.
  if (dt != atlas::phase2::Drivetrain::AWD) {
    auto center = finding(ParameterId::DiffCenter, Availability::NotApplicable, EvidenceKind::Unsupported, Confidence::None,
                          "", "Center differential is not applicable to FWD/RWD.", "",
                          "AWD-only parameter omitted for this drivetrain.");
    out.push_back(center);
  }

  if (ctx.has_baseline) {
    set_current(accel, ctx.baseline, 17);
    set_current(decel, ctx.baseline, 18);
  }
  if (ctx.profile.differential < 0.4) {
    accel.confidence = Confidence::None;
    decel.confidence = Confidence::None;
  }
  out.push_back(accel);
  out.push_back(decel);
  return true;
}

}  // namespace atlas::tuning
