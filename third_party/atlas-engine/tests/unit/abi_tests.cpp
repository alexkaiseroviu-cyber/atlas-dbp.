// C ABI robustness: error-buffer handling, input validation, output hygiene.
#include "atlas_engine.h"
#include "test_support.hpp"
#include <climits>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <limits>
#include <string>
#include <vector>

namespace {
atlas_phase2_vehicle_input good_input() {
  return atlas_phase2_vehicle_input{1500.0, 0.52, 2.7, 1.6, 0.65, 1, 0, 220.0, 320.0};
}

// A failing call must always leave a NUL-terminated message inside the caller's
// buffer, whatever its size. Heap buffers of exact size make ASan flag any
// over-read; memchr never reads past `size`.
void error_buffer_is_always_terminated() {
  for (std::size_t size : {1u, 2u, 3u, 8u, 16u, 21u, 22u, 64u}) {
    char* buf = static_cast<char*>(std::malloc(size));
    std::memset(buf, 'X', size);
    auto in = good_input(); in.mass_kg = -1.0;
    atlas_phase2_tune out{};
    const int rc = atlas_phase2_compose_grip_street(&in, &out, buf, size);
    CHECK(rc == 0);
    CHECK(std::memchr(buf, '\0', size) != nullptr);
    std::free(buf);
  }
  // Null-argument path uses the same copy helper.
  for (std::size_t size : {1u, 4u, 8u}) {
    char* buf = static_cast<char*>(std::malloc(size));
    std::memset(buf, 'X', size);
    CHECK(atlas_phase2_compose_grip_street(nullptr, nullptr, buf, size) == 0);
    CHECK(std::memchr(buf, '\0', size) != nullptr);
    std::free(buf);
  }
  // Truncation keeps a prefix of the full message.
  char full[128] = {}; auto in = good_input(); in.mass_kg = -1.0; atlas_phase2_tune out{};
  CHECK(atlas_phase2_compose_grip_street(&in, &out, full, sizeof(full)) == 0);
  char small[8]; std::memset(small, 'X', sizeof(small));
  CHECK(atlas_phase2_compose_grip_street(&in, &out, small, sizeof(small)) == 0);
  CHECK(std::strlen(small) == 7 && std::strncmp(small, full, 7) == 0);
  // No buffer at all must be tolerated.
  CHECK(atlas_phase2_compose_grip_street(&in, &out, nullptr, 0) == 0);
  CHECK(atlas_phase2_compose_grip_street(&in, &out, nullptr, 64) == 0);
}

void non_finite_inputs_are_rejected() {
  const double bad_values[] = {std::numeric_limits<double>::quiet_NaN(),
                               std::numeric_limits<double>::infinity(),
                               -std::numeric_limits<double>::infinity()};
  for (int field = 0; field < 7; ++field) {
    for (double bad : bad_values) {
      auto in = good_input();
      double* slots[] = {&in.mass_kg, &in.front_weight_fraction, &in.wheelbase_m, &in.track_m,
                         &in.tire_diameter_m, &in.power_kw, &in.torque_nm};
      *slots[field] = bad;
      atlas_phase2_tune out{}; char error[96] = {};
      CHECK(atlas_phase2_compose_grip_street(&in, &out, error, sizeof(error)) == 0);
      CHECK(error[0] != '\0');
    }
  }
}

void out_of_domain_inputs_are_rejected() {
  struct Case { double mass, front, wb, track, tire, power, torque; };
  const double denorm = std::numeric_limits<double>::denorm_min();
  const double huge = std::numeric_limits<double>::max();
  const Case cases[] = {
      {0.0, 0.52, 2.7, 1.6, 0.65, 220, 320},  {-5.0, 0.52, 2.7, 1.6, 0.65, 220, 320},
      {1500, 0.0, 2.7, 1.6, 0.65, 220, 320},  {1500, 1.0, 2.7, 1.6, 0.65, 220, 320},
      {1500, 0.52, 0.0, 1.6, 0.65, 220, 320}, {1500, 0.52, 2.7, 0.0, 0.65, 220, 320},
      {1500, 0.52, 2.7, 1.6, 0.0, 220, 320},  {1500, 0.52, 2.7, 1.6, 0.65, -1.0, 320},
      {1500, 0.52, 2.7, 1.6, 0.65, 220, -1.0},
      {huge, 0.52, 2.7, 1.6, 0.65, 220, 320},      // overflows weight computation
      {1500, 0.52, denorm, 1.6, 0.65, 220, 320},   // division by a subnormal
      {1500, 0.52, 2.7, denorm, 0.65, 220, 320},
      {1500, denorm, 2.7, 1.6, 0.65, 220, 320},
  };
  for (const Case& c : cases) {
    atlas_phase2_vehicle_input in{c.mass, c.front, c.wb, c.track, c.tire, 1, 0, c.power, c.torque};
    atlas_phase2_tune out{}; char error[96] = {};
    CHECK(atlas_phase2_compose_grip_street(&in, &out, error, sizeof(error)) == 0);
  }
}

void drivetrain_enum_is_validated() {
  for (int bad : {-1, 3, 77, INT_MIN, INT_MAX}) {
    auto in = good_input(); in.drivetrain = bad;
    atlas_phase2_tune out{}; char error[96] = {};
    CHECK(atlas_phase2_compose_grip_street(&in, &out, error, sizeof(error)) == 0);
    CHECK(error[0] != '\0');
  }
  for (int ok : {0, 1, 2}) {
    auto in = good_input(); in.drivetrain = ok;
    atlas_phase2_tune out{}; char error[96] = {};
    CHECK(atlas_phase2_compose_grip_street(&in, &out, error, sizeof(error)) == 1);
  }
}

void failure_leaves_zeroed_output() {
  auto in = good_input(); in.mass_kg = -1.0;
  atlas_phase2_tune out; std::memset(&out, 0xAB, sizeof(out));
  CHECK(atlas_phase2_compose_grip_street(&in, &out, nullptr, 0) == 0);
  atlas_phase2_tune zero; std::memset(&zero, 0, sizeof(zero));
  CHECK(std::memcmp(&out, &zero, sizeof(out)) == 0);
}

void success_reports_adjustment_count() {
  auto in = good_input(); atlas_phase2_tune out{};
  CHECK(atlas_phase2_compose_grip_street(&in, &out, nullptr, 0) == 1);
  CHECK(out.adjusted_count >= 0);
  CHECK(std::isfinite(out.spring_front) && std::isfinite(out.brake_pressure));
  CHECK(atlas_engine_version() != nullptr && atlas_engine_version()[0] != '\0');
}

void range_evidence_status_is_reported() {
  const char* status = atlas_phase2_range_evidence_status();
  CHECK(status != nullptr && std::strcmp(status, "unconfirmed_fixture_only") == 0);
}
}  // namespace

int main() {
  error_buffer_is_always_terminated();
  non_finite_inputs_are_rejected();
  out_of_domain_inputs_are_rejected();
  drivetrain_enum_is_validated();
  failure_leaves_zeroed_output();
  success_reports_adjustment_count();
  range_evidence_status_is_reported();
  return atlas_test::finish("abi_tests");
}
