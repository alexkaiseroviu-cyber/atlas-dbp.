// Allocation-failure injection: no C++ exception may cross the extern "C" boundary.
#include "atlas_engine.h"
#include "test_support.hpp"
#include <cstdlib>
#include <cstring>
#include <new>

namespace {
long g_fail_at = -1;   // fail the Nth allocation (0-based); -1 = never
long g_allocs = 0;
}  // namespace

void* operator new(std::size_t n) {
  if (g_fail_at >= 0 && g_allocs++ == g_fail_at) throw std::bad_alloc();
  if (void* p = std::malloc(n ? n : 1)) return p;
  throw std::bad_alloc();
}
void* operator new[](std::size_t n) { return operator new(n); }
void operator delete(void* p) noexcept { std::free(p); }
void operator delete[](void* p) noexcept { std::free(p); }
void operator delete(void* p, std::size_t) noexcept { std::free(p); }
void operator delete[](void* p, std::size_t) noexcept { std::free(p); }

namespace {
// Runs `op` once to count its allocations, then again failing each allocation in turn. No exception may escape
// the C boundary, the result must be 0 or 1, and `release` is called for every successful result (so a leak
// from a half-built object is visible to LeakSanitizer in the ASan configurations).
// `must_allocate`: operations that build strings/vectors must show allocations (so the injection loop is not
// vacuous); allocation-free operations (fixed-size structs only) are still run once and cannot throw.
template <class Op, class Release>
void inject(bool must_allocate, Op op, Release release) {
  g_allocs = 0; g_fail_at = 1000000;
  void* result = nullptr;
  CHECK(op(&result) == 1);
  release(result);
  const long total = g_allocs;
  if (must_allocate) CHECK(total > 0);
  for (long k = 0; k < total; ++k) {
    g_allocs = 0; g_fail_at = k;
    bool escaped = false; int rc = -2; result = nullptr;
    try { rc = op(&result); } catch (...) { escaped = true; }
    g_fail_at = -1;
    CHECK(!escaped);
    CHECK(rc == 0 || rc == 1);
    if (rc == 1) release(result);
    else CHECK(result == nullptr);
  }
}
}  // namespace

int main() {
  inject(true, [](void** r) { char e[64], n[256]; atlas_phase2_tune t; atlas_phase2_vehicle_input in{1500.0, 0.52, 2.7, 1.6, 0.65, 1, 0, 220.0, 320.0};
                        (void)r; return atlas_compose_grip_street(ATLAS_GAME_FH5, 0, &in, &t, n, sizeof n, e, sizeof e); }, [](void*) {});
  inject(false, [](void** r) { char e[64]; atlas_adapter_info info; info.struct_size = sizeof info; (void)r; return atlas_adapter_get_info(ATLAS_GAME_FM2023, &info, e, sizeof e); }, [](void*) {});
  inject(false, [](void** r) { char e[64]; atlas_gearing_input in{}; in.struct_size = sizeof in; in.gear_count = 6; in.drivetrain = 1; in.redline_rpm = 7000; in.tire_diameter_m = 0.65;
                        in.target_speed_kph = 260; in.torque_nm = 320; atlas_gearing_output out{}; out.struct_size = sizeof out; (void)r; return atlas_gearing_solve(0, &in, &out, e, sizeof e); }, [](void*) {});
  inject(false, [](void** r) { char e[64]; atlas_phase2_vehicle_input in{1500.0, 0.52, 2.7, 1.6, 0.65, 1, 1, 220.0, 320.0}; atlas_aero_output out{}; out.struct_size = sizeof out;
                        (void)r; return atlas_aero_solve(0, &in, 200.0, &out, e, sizeof e); }, [](void*) {});
  static atlas_share_header header;
  std::memset(&header, 0, sizeof header); header.struct_size = sizeof header; header.note_count = 2;
  std::strcpy(header.game, "FH5"); std::strcpy(header.car_id, "c"); std::strcpy(header.engine_version, "1"); std::strcpy(header.catalog_version, "v");
  static const char* notes[2] = {"one", "two"}; static const std::size_t lens[2] = {3, 3};
  static char text[4096]; static std::size_t text_len = 0;
  inject(true, [](void** r) { char e[64]; (void)r; const int rc = atlas_share_encode(&header, notes, lens, text, sizeof text, &text_len, e, sizeof e); return rc; }, [](void*) {});
  g_fail_at = -1; CHECK(atlas_share_encode(&header, notes, lens, text, sizeof text, &text_len, nullptr, 0) == 1);
  inject(true, [](void** r) { char e[64]; atlas_share_decoded* h = nullptr; atlas_share_header out; out.struct_size = sizeof out;
                        const int rc = atlas_share_decode(text, text_len, &h, &out, e, sizeof e); *r = h; return rc; },
         [](void* h) { atlas_share_decoded_free(static_cast<atlas_share_decoded*>(h)); });

  // Version-1 functions (kept from the original test).
  const atlas_phase2_vehicle_input in{1500.0, 0.52, 2.7, 1.6, 0.65, 1, 0, 220.0, 320.0};
  g_allocs = 0; g_fail_at = 1000000;
  atlas_phase2_tune out{}; char error[64] = {};
  CHECK(atlas_phase2_compose_grip_street(&in, &out, error, sizeof(error)) == 1);
  const long compose_allocs = g_allocs;
  g_allocs = 0; (void)atlas_engine_catalog_count();
  const long count_allocs = g_allocs;
  CHECK(compose_allocs > 0 && count_allocs > 0);

  for (long k = 0; k < compose_allocs; ++k) {
    g_allocs = 0; g_fail_at = k;
    bool escaped = false; int rc = -2; char e2[64] = {}; atlas_phase2_tune o2{};
    try { rc = atlas_phase2_compose_grip_street(&in, &o2, e2, sizeof(e2)); }
    catch (...) { escaped = true; }
    g_fail_at = -1;
    CHECK(!escaped);
    CHECK(rc == 0 || rc == 1);
    if (rc == 0) CHECK(e2[0] != '\0');
  }
  for (long k = 0; k < count_allocs; ++k) {
    g_allocs = 0; g_fail_at = k;
    bool escaped = false; int rc = -2;
    try { rc = atlas_engine_catalog_count(); } catch (...) { escaped = true; }
    g_fail_at = -1;
    CHECK(!escaped);
    CHECK(rc == -1 || rc == 0);
  }
  return atlas_test::finish("alloc_failure_abi_test");
}
