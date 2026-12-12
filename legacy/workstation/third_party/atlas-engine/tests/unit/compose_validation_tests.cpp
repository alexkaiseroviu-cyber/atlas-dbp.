// Input validation, manifest consistency and invariants for the tune composer,
// gearing and aero solvers and the game-adapter range contracts.
#include "adapter.hpp"
#include "phase2.hpp"
#include "phase3.hpp"
#include "test_support.hpp"
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <limits>
#include <sstream>
#include <string>

using atlas::phase2::Drivetrain;
using atlas::phase2::Fh5Ranges;
using atlas::phase2::Tune;
using atlas::phase2::VehicleInput;

namespace {
constexpr double kNaN = std::numeric_limits<double>::quiet_NaN();
constexpr double kInf = std::numeric_limits<double>::infinity();

VehicleInput car() { return VehicleInput{1500.0, 0.52, 2.7, 1.6, 0.65, Drivetrain::RWD, false, 220.0, 320.0}; }

std::uint64_t bits(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); return u; }

void compose_rejects_non_finite_and_out_of_domain() {
  const Fh5Ranges r = atlas::phase2::fh5_grip_street_ranges();
  for (int field = 0; field < 7; ++field) {
    for (double bad : {kNaN, kInf, -kInf}) {
      VehicleInput v = car();
      double* slots[] = {&v.mass_kg, &v.front_weight_fraction, &v.wheelbase_m, &v.track_m,
                         &v.tire_diameter_m, &v.power_kw, &v.torque_nm};
      *slots[field] = bad;
      Tune t; std::string e;
      CHECK(!atlas::phase2::compose_grip_street(v, r, t, e));
      CHECK(!e.empty());
    }
  }
  const double denorm = std::numeric_limits<double>::denorm_min();
  const double huge = std::numeric_limits<double>::max();
  for (int variant = 0; variant < 4; ++variant) {
    VehicleInput v = car();
    if (variant == 0) v.mass_kg = huge;
    if (variant == 1) v.wheelbase_m = denorm;
    if (variant == 2) v.track_m = huge;
    if (variant == 3) v.tire_diameter_m = huge;
    Tune t; std::string e;
    CHECK(!atlas::phase2::compose_grip_street(v, r, t, e));
  }
}

void compose_is_transactional_on_failure() {
  Tune sentinel{}; sentinel.spring_front = 123.5; sentinel.notes = {"keep me"};
  Tune t = sentinel; std::string e;
  VehicleInput bad = car(); bad.mass_kg = kNaN;
  CHECK(!atlas::phase2::compose_grip_street(bad, atlas::phase2::fh5_grip_street_ranges(), t, e));
  CHECK(t.spring_front == 123.5 && t.notes.size() == 1 && t.notes[0] == "keep me");
  // A range set that cannot be satisfied must also leave the destination alone.
  Fh5Ranges impossible = atlas::phase2::fh5_grip_street_ranges();
  impossible.spring_min = 500.0; impossible.spring_max = 100.0;  // inverted
  t = sentinel;
  CHECK(!atlas::phase2::compose_grip_street(car(), impossible, t, e));
  CHECK(t.spring_front == 123.5 && t.notes.size() == 1);
}

// ---- manifest <-> code consistency (the JSON files are the documented contract) ----
bool slurp(const std::string& path, std::string& out) {
  std::ifstream f(path, std::ios::binary);
  if (!f) return false;
  std::ostringstream s; s << f.rdbuf(); out = s.str(); return true;
}
bool pair_for(const std::string& text, const char* key, double& lo, double& hi) {
  const std::string pat = std::string("\"") + key + "\"";
  std::size_t p = text.find(pat);
  if (p == std::string::npos) return false;
  p = text.find('[', p);
  if (p == std::string::npos) return false;
  char* end = nullptr;
  lo = std::strtod(text.c_str() + p + 1, &end);
  if (end == nullptr || *end != ',') return false;
  hi = std::strtod(end + 1, &end);
  return end != nullptr && *end == ']';
}
void expect_pair(const std::string& m, const char* key, double lo, double hi, const char* who) {
  double mlo = 0, mhi = 0;
  const bool found = pair_for(m, key, mlo, mhi);
  if (!found || mlo != lo || mhi != hi) std::fprintf(stderr, "manifest mismatch: %s %s code=[%g,%g] manifest=[%g,%g]\n", who, key, lo, hi, mlo, mhi);
  CHECK(found && mlo == lo && mhi == hi);
}
void check_manifest(const char* game_dir, const Fh5Ranges& r) {
  std::string m;
  const std::string path = std::string(ATLAS_SOURCE_DIR) + "/data/adapters/" + game_dir + "/grip-street-ranges.json";
  CHECK(slurp(path, m));
  expect_pair(m, "spring", r.spring_min, r.spring_max, game_dir);
  expect_pair(m, "ride_height", r.ride_min, r.ride_max, game_dir);
  expect_pair(m, "damper", r.damper_min, r.damper_max, game_dir);
  expect_pair(m, "arb", r.arb_min, r.arb_max, game_dir);
  expect_pair(m, "camber", r.camber_min, r.camber_max, game_dir);
  expect_pair(m, "toe", r.toe_min, r.toe_max, game_dir);
  expect_pair(m, "caster", r.caster_min, r.caster_max, game_dir);
  expect_pair(m, "pressure", r.pressure_min, r.pressure_max, game_dir);
  expect_pair(m, "differential", r.diff_min, r.diff_max, game_dir);
  expect_pair(m, "brake_balance", r.brake_balance_min, r.brake_balance_max, game_dir);
  expect_pair(m, "brake_pressure", r.brake_pressure_min, r.brake_pressure_max, game_dir);
  CHECK(m.find("unconfirmed_fixture_only") != std::string::npos);
}
void adapter_ranges_match_manifests() {
  check_manifest("fh5", atlas::phase2::fh5_grip_street_ranges());
  check_manifest("fh5", atlas::adapters::fh5_fixture().grip_street_ranges);
  check_manifest("fh6", atlas::adapters::fh6_fixture().grip_street_ranges);
  check_manifest("fm2023", atlas::adapters::fm2023_fixture().grip_street_ranges);
}
void adapters_are_never_marked_verified_while_fixture_only() {
  CHECK(!atlas::adapters::fh5_fixture().ranges_verified);
  CHECK(!atlas::adapters::fh6_fixture().ranges_verified);
  CHECK(!atlas::adapters::fm2023_fixture().ranges_verified);
}

// Every range must be a proper interval; physically signed ranges must contain 0 where required.
void ranges_are_well_formed() {
  const Fh5Ranges rs[] = {atlas::phase2::fh5_grip_street_ranges(), atlas::adapters::fh6_fixture().grip_street_ranges,
                          atlas::adapters::fm2023_fixture().grip_street_ranges};
  for (const Fh5Ranges& r : rs) {
    CHECK(r.spring_min < r.spring_max && r.ride_min < r.ride_max && r.damper_min < r.damper_max);
    CHECK(r.arb_min < r.arb_max && r.camber_min < r.camber_max && r.toe_min < r.toe_max);
    CHECK(r.caster_min < r.caster_max && r.pressure_min < r.pressure_max && r.diff_min < r.diff_max);
    CHECK(r.brake_balance_min < r.brake_balance_max && r.brake_pressure_min < r.brake_pressure_max);
    CHECK(r.camber_min <= 0.0 && r.camber_max >= 0.0);  // negative camber must be representable
  }
}

// Property test: for any plausible vehicle the composer succeeds, is finite, in range,
// deterministic, and every reported adjustment really sits on a range limit.
std::uint32_t g_state = 0x2545F491u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
double uniform(double lo, double hi) { return lo + (hi - lo) * (static_cast<double>(next() >> 8u) / 16777216.0); }

double field_by_name(const Tune& t, const std::string& n) {
  struct F { const char* name; double Tune::*member; };
  static const F fields[] = {
      {"spring_front", &Tune::spring_front}, {"spring_rear", &Tune::spring_rear},
      {"ride_front", &Tune::ride_front}, {"ride_rear", &Tune::ride_rear},
      {"bump_front", &Tune::bump_front}, {"bump_rear", &Tune::bump_rear},
      {"rebound_front", &Tune::rebound_front}, {"rebound_rear", &Tune::rebound_rear},
      {"arb_front", &Tune::arb_front}, {"arb_rear", &Tune::arb_rear},
      {"camber_front", &Tune::camber_front}, {"camber_rear", &Tune::camber_rear},
      {"toe_front", &Tune::toe_front}, {"toe_rear", &Tune::toe_rear}, {"caster", &Tune::caster},
      {"pressure_front", &Tune::pressure_front}, {"pressure_rear", &Tune::pressure_rear},
      {"diff_accel", &Tune::diff_accel}, {"diff_decel", &Tune::diff_decel},
      {"brake_balance", &Tune::brake_balance}, {"brake_pressure", &Tune::brake_pressure}};
  for (const F& f : fields) {
    if (n == f.name) return t.*(f.member);
  }
  return kNaN;
}
bool on_some_limit(const std::string& n, double v, const Fh5Ranges& r) {
  struct L { const char* n; double lo, hi; };
  const L limits[] = {{"spring_front", r.spring_min, r.spring_max}, {"spring_rear", r.spring_min, r.spring_max},
    {"ride_front", r.ride_min, r.ride_max}, {"ride_rear", r.ride_min, r.ride_max},
    {"bump_front", r.damper_min, r.damper_max}, {"bump_rear", r.damper_min, r.damper_max},
    {"rebound_front", r.damper_min, r.damper_max}, {"rebound_rear", r.damper_min, r.damper_max},
    {"arb_front", r.arb_min, r.arb_max}, {"arb_rear", r.arb_min, r.arb_max},
    {"camber_front", r.camber_min, r.camber_max}, {"camber_rear", r.camber_min, r.camber_max},
    {"toe_front", r.toe_min, r.toe_max}, {"toe_rear", r.toe_min, r.toe_max}, {"caster", r.caster_min, r.caster_max},
    {"pressure_front", r.pressure_min, r.pressure_max}, {"pressure_rear", r.pressure_min, r.pressure_max},
    {"diff_accel", r.diff_min, r.diff_max}, {"diff_decel", r.diff_min, r.diff_max},
    {"brake_balance", r.brake_balance_min, r.brake_balance_max}, {"brake_pressure", r.brake_pressure_min, r.brake_pressure_max}};
  for (const L& l : limits) if (n == l.n) return v == l.lo || v == l.hi;
  return false;
}
void composer_properties() {
  const Fh5Ranges r = atlas::phase2::fh5_grip_street_ranges();
  for (int i = 0; i < 4000; ++i) {
    VehicleInput v{uniform(600, 3500), uniform(0.35, 0.65), uniform(2.2, 3.2), uniform(1.3, 1.9), uniform(0.55, 0.8),
                   static_cast<Drivetrain>(next() % 3u), (next() & 1u) != 0u, uniform(50, 900), uniform(100, 1200)};
    Tune a, b; std::string e;
    CHECK(atlas::phase2::compose_grip_street(v, r, a, e));
    CHECK(atlas::phase2::compose_grip_street(v, r, b, e));
    CHECK(atlas::phase2::validate(a, r, e));
    CHECK(bits(a.spring_front) == bits(b.spring_front) && bits(a.brake_balance) == bits(b.brake_balance) &&
          bits(a.rebound_rear) == bits(b.rebound_rear) && a.notes == b.notes);
    CHECK(a.rebound_front >= a.bump_front && a.rebound_rear >= a.bump_rear);
    for (const std::string& note : a.notes) {
      const std::string name = note.substr(0, note.find(' '));
      CHECK(on_some_limit(name, field_by_name(a, name), r));  // a reported clamp is a real clamp
    }
  }
}

void gearing_and_aero_validation() {
  using atlas::phase3::AeroOutput; using atlas::phase3::GearingInput; using atlas::phase3::GearingOutput;
  const GearingInput ok{7000.0, 0.65, 6, 260.0, 320.0, Drivetrain::RWD};
  { GearingOutput g{}; std::string e; CHECK(atlas::phase3::solve_gearing(ok, g, e)); }
  for (int field = 0; field < 4; ++field) {
    for (double bad : {kNaN, kInf, -kInf}) {
      GearingInput in = ok; double* slots[] = {&in.redline_rpm, &in.tire_diameter_m, &in.target_speed_kph, &in.torque_nm};
      *slots[field] = bad;
      GearingOutput g{}; std::string e;
      CHECK(!atlas::phase3::solve_gearing(in, g, e));
      CHECK(!e.empty());
    }
  }
  for (int gears : {-3, 0, 1, 9, 1000}) { GearingInput in = ok; in.gear_count = gears; GearingOutput g{}; std::string e; CHECK(!atlas::phase3::solve_gearing(in, g, e)); }
  { GearingInput in = ok; in.tire_diameter_m = std::numeric_limits<double>::denorm_min(); GearingOutput g{}; std::string e; CHECK(!atlas::phase3::solve_gearing(in, g, e)); }
  { GearingInput in = ok; in.target_speed_kph = std::numeric_limits<double>::max(); GearingOutput g{}; std::string e; CHECK(!atlas::phase3::solve_gearing(in, g, e)); }
  for (int field = 0; field < 5; ++field) {
    for (double bad : {kNaN, kInf, -kInf}) {
      VehicleInput v = car(); v.adjustable_aero = true; double speed = 200.0;
      double* slots[] = {&v.mass_kg, &v.front_weight_fraction, &v.wheelbase_m, &v.track_m, &speed};
      *slots[field] = bad;
      AeroOutput a{}; std::string e;
      CHECK(!atlas::phase3::solve_aero(v, speed, a, e));
      CHECK(!e.empty());
    }
  }
}
}  // namespace

int main() {
  compose_rejects_non_finite_and_out_of_domain();
  compose_is_transactional_on_failure();
  adapter_ranges_match_manifests();
  adapters_are_never_marked_verified_while_fixture_only();
  ranges_are_well_formed();
  composer_properties();
  gearing_and_aero_validation();
  return atlas_test::finish("compose_validation_tests");
}
