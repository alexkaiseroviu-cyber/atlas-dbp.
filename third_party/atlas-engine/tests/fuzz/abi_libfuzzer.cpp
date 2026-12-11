// libFuzzer entry that drives the version-2 C ABI with fuzz-chosen arguments. Output buffers are heap blocks of
// exactly the size the caller declares in struct_size, so ASan flags any write past what the library was told.
// Callers here are honest about sizes (as a correct host would be); the library must never write beyond them,
// leak a handle, or crash on any value of the other arguments.
#include "atlas_engine.h"
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <vector>

namespace {
struct Reader {
  const std::uint8_t* p; std::size_t n;
  std::uint8_t u8() { if (n == 0) return 0; --n; return *p++; }
  std::uint32_t u32() { std::uint32_t v = 0; for (int i = 0; i < 4; ++i) v = (v << 8) | u8(); return v; }
  double f64() { std::uint64_t u = 0; for (int i = 0; i < 8; ++i) u = (u << 8) | u8(); double d; std::memcpy(&d, &u, 8); return d; }
};
// Honest output struct: `size` bytes on the heap, struct_size = size, everything else 0xA5.
template <class T> T* make_out(std::size_t size) {
  T* t = static_cast<T*>(std::malloc(size));
  std::memset(t, 0xA5, size);
  if (size >= sizeof(int)) t->struct_size = static_cast<int>(size);
  return t;
}
}  // namespace

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  Reader r{data, size};
  const int op = r.u8() % 6;
  const int game = static_cast<int>(r.u8() % 6) - 1;          // includes invalid games -1..4
  char err[32];
  switch (op) {
    case 0: {  // share decode into an exactly-sized header
      const std::size_t hs = 4 + r.u8() * 6;                 // 4..1534 bytes
      atlas_share_header* h = make_out<atlas_share_header>(hs);
      atlas_share_decoded* handle = nullptr;
      const std::size_t take = r.n;
      const int rc = atlas_share_decode(reinterpret_cast<const char*>(r.p), take, &handle, (r.u8() & 1) ? h : nullptr, err, sizeof err);
      if (rc == 1) {
        char buf[8]; std::size_t len = 0;
        for (int i = -1; i < 300; i += 37) (void)atlas_share_decoded_note(handle, i, buf, sizeof buf, &len);
        atlas_share_decoded_free(handle);
      } else if (handle != nullptr) { __builtin_trap(); }
      std::free(h);
      break;
    }
    case 1: {  // share encode from a fuzz-built header (strings may be unterminated)
      atlas_share_header h; std::memset(&h, 0, sizeof h);
      h.struct_size = (r.u8() & 7) == 0 ? static_cast<int>(r.u8()) : static_cast<int>(sizeof h);
      h.note_count = static_cast<int>(r.u8() % 8) - 1;
      for (char* f : {h.game, h.car_id, h.engine_version, h.catalog_version}) { const std::size_t len = r.u8(); for (std::size_t i = 0; i < len && i < ATLAS_SHARE_TEXT_FIELD_BYTES; ++i) f[i] = static_cast<char>(r.u8()); }
      for (double& v : h.values) v = (r.u8() & 3) == 0 ? r.f64() : static_cast<double>(r.u8());
      std::vector<std::vector<char>> store; std::vector<const char*> ptr; std::vector<std::size_t> len;
      for (int i = 0; i < h.note_count; ++i) { store.emplace_back(r.u8()); for (char& c : store.back()) c = static_cast<char>(r.u8()); ptr.push_back(store.back().data()); len.push_back(store.back().size()); }
      const std::size_t out_size = r.u8() * 8;
      std::vector<char> out(out_size ? out_size : 1); std::size_t needed = 0;
      (void)atlas_share_encode(&h, ptr.empty() ? nullptr : ptr.data(), len.empty() ? nullptr : len.data(), out_size ? out.data() : nullptr, out_size, &needed, err, sizeof err);
      break;
    }
    case 2: {  // compose
      atlas_phase2_vehicle_input in; in.mass_kg = r.f64(); in.front_weight_fraction = r.f64(); in.wheelbase_m = r.f64(); in.track_m = r.f64();
      in.tire_diameter_m = r.f64(); in.drivetrain = static_cast<int>(r.u8() % 5) - 1; in.adjustable_aero = r.u8(); in.power_kw = r.f64(); in.torque_nm = r.f64();
      atlas_phase2_tune out; char notes[24];
      (void)atlas_compose_grip_street(game, r.u32() & 3u, &in, &out, notes, r.u8() % 25u, err, r.u8() % 33u);
      break;
    }
    case 3: {  // gearing with an exactly-sized output
      atlas_gearing_input in; std::memset(&in, 0, sizeof in); in.struct_size = (r.u8() & 7) == 0 ? static_cast<int>(r.u8()) : static_cast<int>(sizeof in);
      in.gear_count = static_cast<int>(r.u8() % 12) - 2; in.drivetrain = static_cast<int>(r.u8() % 5) - 1; in.reserved = (r.u8() & 15) == 0;
      in.redline_rpm = r.f64(); in.tire_diameter_m = r.f64(); in.target_speed_kph = r.f64(); in.torque_nm = r.f64();
      const std::size_t os = 4 + r.u8() % 100;
      atlas_gearing_output* out = make_out<atlas_gearing_output>(os);
      (void)atlas_gearing_solve(game, &in, out, err, sizeof err);
      std::free(out);
      break;
    }
    case 4: {  // aero with an exactly-sized output
      atlas_phase2_vehicle_input in; in.mass_kg = r.f64(); in.front_weight_fraction = r.f64(); in.wheelbase_m = r.f64(); in.track_m = r.f64();
      in.tire_diameter_m = 0.65; in.drivetrain = static_cast<int>(r.u8() % 4); in.adjustable_aero = r.u8(); in.power_kw = 100; in.torque_nm = 100;
      const std::size_t os = 4 + r.u8() % 40;
      atlas_aero_output* out = make_out<atlas_aero_output>(os);
      (void)atlas_aero_solve(game, &in, r.f64(), out, err, sizeof err);
      std::free(out);
      break;
    }
    default: {  // adapter info with an exactly-sized output
      const std::size_t os = 4 + r.u8() % 300;
      atlas_adapter_info* out = make_out<atlas_adapter_info>(os);
      (void)atlas_adapter_get_info(game, out, err, sizeof err);
      std::free(out);
      break;
    }
  }
  return 0;
}
