// Reproducible micro-benchmarks. Inputs are generated from a fixed PRNG so every run does identical
// work; only the clock differs. Usage: atlas_bench [repetitions]   (best-of-N wall time per case).
// All catalog data here is SYNTHETIC and exists only to measure loader scaling; it is never shipped.
#include "atlas_engine.h"
#include "catalog.hpp"
#include "phase2.hpp"
#include "phase3.hpp"
#include "serializer.hpp"
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

using namespace atlas;
namespace {
using Clock = std::chrono::steady_clock;
std::uint32_t g_state = 0xB16B00B5u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
double uniform(double lo, double hi) { return lo + (hi - lo) * (static_cast<double>(next() >> 8u) / 16777216.0); }
volatile std::uint64_t g_sink = 0;

template <class F> double best_seconds(int reps, F&& f) {
  double best = 1e300;
  for (int r = 0; r < reps; ++r) {
    const auto t0 = Clock::now(); f();
    const double s = std::chrono::duration<double>(Clock::now() - t0).count();
    if (s < best) best = s;
  }
  return best;
}
void report(const char* name, double seconds, double operations, const char* unit) {
  std::printf("%-34s %10.3f ms  %12.0f %s/s  (%8.1f ns/op)\n", name, seconds * 1e3, operations / seconds, unit, seconds / operations * 1e9);
}

std::vector<std::uint8_t> synthetic_catalog(std::uint32_t n) {
  m3::Catalog c; c.game = "FH5"; c.version = "bench"; c.patch = "synthetic";
  for (std::uint32_t i = 0; i < n; ++i) {
    m3::VehicleRecord v; v.id = "synthetic-" + std::to_string(i); v.make = "Make"; v.model = "Model " + std::to_string(i);
    v.category = "Synthetic"; v.raw_fields = "{\"weight_kg\":\"UNKNOWN\"}"; v.sources = {{"a", "https://a.invalid/" + std::to_string(i)}, {"b", "https://b.invalid/" + std::to_string(i)}};
    c.vehicles.push_back(std::move(v));
  }
  std::vector<std::uint8_t> bytes; std::string e;
  if (!m3::write_binary(c, bytes, e)) { std::fprintf(stderr, "synthetic catalog failed: %s\n", e.c_str()); std::exit(2); }
  return bytes;
}
}  // namespace

int main(int argc, char** argv) {
  const int reps = argc > 1 ? std::atoi(argv[1]) : 5;
  std::printf("ATLAS engine benchmarks, version %s, best of %d\n", atlas_engine_version(), reps);
  {
    const int n = 20000; std::vector<phase2::VehicleInput> in;
    for (int i = 0; i < n; ++i) in.push_back({uniform(600, 3500), uniform(0.35, 0.65), uniform(2.2, 3.2), uniform(1.3, 1.9), uniform(0.55, 0.8), static_cast<phase2::Drivetrain>(next() % 3u), false, 200, 300});
    const auto ranges = phase2::fh5_grip_street_ranges();
    report("compose_grip_street (C++)", best_seconds(reps, [&] { for (auto& v : in) { phase2::Tune t; std::string e; g_sink += phase2::compose_grip_street(v, ranges, t, e) ? t.notes.size() : 0; } }), n, "solves");
    report("atlas_phase2_compose (C ABI)", best_seconds(reps, [&] { for (auto& v : in) { atlas_phase2_vehicle_input a{v.mass_kg, v.front_weight_fraction, v.wheelbase_m, v.track_m, v.tire_diameter_m, static_cast<int>(v.drivetrain), 0, v.power_kw, v.torque_nm}; atlas_phase2_tune o; g_sink += static_cast<std::uint64_t>(atlas_phase2_compose_grip_street(&a, &o, nullptr, 0)); } }), n, "solves");
  }
  {
    const int n = 50000; std::vector<phase3::GearingInput> in;
    for (int i = 0; i < n; ++i) in.push_back({uniform(5000, 10000), uniform(0.55, 0.8), 2 + static_cast<int>(next() % 7u), uniform(150, 400), uniform(150, 900), phase2::Drivetrain::RWD});
    report("solve_gearing", best_seconds(reps, [&] { for (auto& g : in) { phase3::GearingOutput o{}; std::string e; g_sink += phase3::solve_gearing(g, o, e) ? 1u : 0u; } }), n, "solves");
  }
  {
    serializer::ShareTune s{"FH5", "car-bench", "1", "cat", {}}; s.tune.notes = {"adjusted to configured range limit", "note two"};
    std::string enc, e; serializer::encode(s, enc, e);
    const int n = 20000;
    report("serializer::encode", best_seconds(reps, [&] { for (int i = 0; i < n; ++i) { std::string o; serializer::encode(s, o, e); g_sink += o.size(); } }), n, "ops");
    report("serializer::decode", best_seconds(reps, [&] { for (int i = 0; i < n; ++i) { serializer::ShareTune d; g_sink += serializer::decode(enc, d, e) ? 1u : 0u; } }), n, "ops");
    std::printf("%-34s %10zu bytes per share string\n", "share string size", enc.size());
  }
  for (std::uint32_t n : {1000u, 10000u, 100000u}) {
    const auto bytes = synthetic_catalog(n);
    char name[64]; std::snprintf(name, sizeof name, "load_binary (%u synthetic cars)", n);
    report(name, best_seconds(reps, [&] { m3::Catalog c; std::string e; g_sink += m3::load_binary(bytes.data(), bytes.size(), c, e) ? c.vehicles.size() : 0; }), n, "vehicles");
    std::printf("%-34s %10zu bytes\n", "  encoded size", bytes.size());
  }
  {
    m3::Catalog c; std::string e; const double s = best_seconds(reps, [&] { g_sink += m3::load_embedded(c, e) ? 1u : 0u; });
    report("load_embedded (shipped catalog)", s, 1, "loads");
    std::printf("%-34s %10zu vehicles\n", "  embedded catalog size", c.vehicles.size());
  }
  return g_sink == 0xFFFFFFFFFFFFFFFFULL ? 1 : 0;
}
