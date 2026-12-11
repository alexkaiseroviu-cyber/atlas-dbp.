// Deterministic-replay and cross-platform reproducibility test.
// A fixed pseudo-random grid is pushed through every solver and the share serializer; all output bit
// patterns are folded into an FNV-1a 64-bit digest that must equal tests/golden/determinism-digest.txt
// on EVERY compiler, optimisation level, standard library and CPU architecture.
//   ./atlas_determinism_tests --print   prints the digest for the current build (to refresh the golden file
//                                       only after an intentional, documented numerical change).
#include "fp_env.hpp"
#include "phase2.hpp"
#include "phase3.hpp"
#include "serializer.hpp"
#include "test_support.hpp"
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <string>

using namespace atlas;

namespace {
struct Digest {
  std::uint64_t h = 1469598103934665603ULL; std::uint64_t count = 0;
  void byte(std::uint8_t b) { h ^= b; h *= 1099511628211ULL; }
  void u64(std::uint64_t v) { for (int i = 0; i < 8; ++i) byte(static_cast<std::uint8_t>((v >> (8 * i)) & 0xffU)); ++count; }
  void f64(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); u64(u); }
  void str(const std::string& s) { u64(s.size()); for (unsigned char c : s) byte(c); }
};
std::uint32_t g_state = 0x13572468u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
double uniform(double lo, double hi) { return lo + (hi - lo) * (static_cast<double>(next() >> 8u) / 16777216.0); }

Digest run() {
  g_state = 0x13572468u;
  Digest d;
  const phase2::Fh5Ranges ranges = phase2::fh5_grip_street_ranges();
  for (int i = 0; i < 5000; ++i) {
    phase2::VehicleInput v{uniform(600, 3500), uniform(0.35, 0.65), uniform(2.2, 3.2), uniform(1.3, 1.9), uniform(0.55, 0.8),
                           static_cast<phase2::Drivetrain>(next() % 3u), (next() & 1u) != 0u, uniform(50, 900), uniform(100, 1200)};
    phase2::Tune t; std::string e;
    if (!phase2::compose_grip_street(v, ranges, t, e)) { d.str(e); continue; }
    for (double x : {t.spring_front, t.spring_rear, t.ride_front, t.ride_rear, t.bump_front, t.bump_rear, t.rebound_front, t.rebound_rear,
                     t.arb_front, t.arb_rear, t.camber_front, t.camber_rear, t.toe_front, t.toe_rear, t.caster, t.pressure_front,
                     t.pressure_rear, t.diff_accel, t.diff_decel, t.brake_balance, t.brake_pressure}) d.f64(x);
    for (const auto& n : t.notes) d.str(n);
    if (i % 5 == 0) {
      serializer::ShareTune s{"FH5", "car", "1", "cat", t}; std::string enc;
      if (serializer::encode(s, enc, e)) d.str(enc); else d.str(e);
    }
    phase3::AeroOutput a{};
    if (phase3::solve_aero(v, uniform(80, 400), a, e)) { d.u64(a.active); d.f64(a.front_downforce_n); d.f64(a.rear_downforce_n); }
  }
  for (int i = 0; i < 20000; ++i) {
    phase3::GearingInput in{uniform(3000, 12000), uniform(0.4, 0.9), 2 + static_cast<int>(next() % 7u), uniform(50, 500), uniform(80, 1500), phase2::Drivetrain::RWD};
    phase3::GearingOutput g{}; std::string e;
    if (!phase3::solve_gearing(in, g, e)) { d.str(e); continue; }
    d.f64(g.final_drive); d.f64(g.predicted_top_speed_kph); d.u64(static_cast<std::uint64_t>(g.gear_count));
    for (int k = 0; k < g.gear_count; ++k) d.f64(g.ratios[k]);
  }
  return d;
}
}  // namespace

int main(int argc, char** argv) {
  const Digest first = run();
  char line[96];
  std::snprintf(line, sizeof line, "fnv1a64:%016llx values:%llu", static_cast<unsigned long long>(first.h), static_cast<unsigned long long>(first.count));
  if (argc > 1 && std::strcmp(argv[1], "--print") == 0) { std::printf("%s\n", line); return 0; }
  std::printf("%s\n", line);
  CHECK(atlas::m1::fp_contraction_disabled());
  const Digest second = run();                       // replay: same process, same inputs, same bits
  CHECK(second.h == first.h && second.count == first.count);
  std::string golden;
  std::ifstream f(std::string(ATLAS_SOURCE_DIR) + "/tests/golden/determinism-digest.txt");
  CHECK(static_cast<bool>(std::getline(f, golden)));
  if (golden != line) std::fprintf(stderr, "digest mismatch: expected '%s' got '%s'\n", golden.c_str(), line);
  CHECK(golden == line);
  return atlas_test::finish("determinism_tests");
}
