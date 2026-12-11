// libFuzzer entry for the AT1 share-string decoder.
// Invariants on every input:
//  1. decode never crashes or invokes undefined behaviour;
//  2. a rejected input leaves the destination untouched (transactional decoding);
//  3. an accepted input re-encodes, and the canonical string decodes to an identical state and
//     re-encodes to itself (decode->encode is a canonicalising, idempotent map).
#include "serializer.hpp"
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <string>

namespace {
std::uint64_t bits(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); return u; }
bool same(const atlas::serializer::ShareTune& a, const atlas::serializer::ShareTune& b) {
  const double* pa[] = {&a.tune.spring_front, &a.tune.spring_rear, &a.tune.ride_front, &a.tune.ride_rear, &a.tune.bump_front, &a.tune.bump_rear, &a.tune.rebound_front, &a.tune.rebound_rear, &a.tune.arb_front, &a.tune.arb_rear, &a.tune.camber_front, &a.tune.camber_rear, &a.tune.toe_front, &a.tune.toe_rear, &a.tune.caster, &a.tune.pressure_front, &a.tune.pressure_rear, &a.tune.diff_accel, &a.tune.diff_decel, &a.tune.brake_balance, &a.tune.brake_pressure};
  const double* pb[] = {&b.tune.spring_front, &b.tune.spring_rear, &b.tune.ride_front, &b.tune.ride_rear, &b.tune.bump_front, &b.tune.bump_rear, &b.tune.rebound_front, &b.tune.rebound_rear, &b.tune.arb_front, &b.tune.arb_rear, &b.tune.camber_front, &b.tune.camber_rear, &b.tune.toe_front, &b.tune.toe_rear, &b.tune.caster, &b.tune.pressure_front, &b.tune.pressure_rear, &b.tune.diff_accel, &b.tune.diff_decel, &b.tune.brake_balance, &b.tune.brake_pressure};
  for (int i = 0; i < 21; ++i) if (bits(*pa[i]) != bits(*pb[i])) return false;
  return a.game == b.game && a.car_id == b.car_id && a.engine_version == b.engine_version && a.catalog_version == b.catalog_version && a.tune.notes == b.tune.notes;
}
}  // namespace

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  if (size > 1024U * 1024U) return 0;
  const std::string payload(reinterpret_cast<const char*>(data), size);
  atlas::serializer::ShareTune output{};
  output.game = "transaction-sentinel";
  std::string error;
  if (!atlas::serializer::decode(payload, output, error)) {
    if (output.game != "transaction-sentinel") __builtin_trap();
    return 0;
  }
  std::string canonical, e2;
  if (!atlas::serializer::encode(output, canonical, e2)) __builtin_trap();
  atlas::serializer::ShareTune again{};
  if (!atlas::serializer::decode(canonical, again, e2) || !same(output, again)) __builtin_trap();
  std::string canonical2;
  if (!atlas::serializer::encode(again, canonical2, e2) || canonical2 != canonical) __builtin_trap();
  return 0;
}
