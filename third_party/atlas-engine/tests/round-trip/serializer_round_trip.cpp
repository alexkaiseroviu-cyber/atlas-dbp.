#include "serializer.hpp"
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <limits>
#include <string>
#include <vector>

namespace {
std::uint64_t bits(double value) {
  std::uint64_t raw = 0;
  std::memcpy(&raw, &value, sizeof(raw));
  return raw;
}
}

int main() {
  atlas::serializer::ShareTune source{};
  source.game = "FH5";
  source.car_id = "edge-case";
  source.engine_version = "1";
  source.catalog_version = "cat";
  source.tune.spring_front = -0.0;
  source.tune.spring_rear = std::numeric_limits<double>::denorm_min();
  source.tune.ride_front = std::numeric_limits<double>::max();
  source.tune.ride_rear = std::numeric_limits<double>::min();
  source.tune.bump_front = -1.25;
  source.tune.bump_rear = 1.25;
  source.tune.notes = {"", "comma, pipe| newline\n", std::string("\0\xff", 2)};

  std::string encoded, error;
  assert(atlas::serializer::encode(source, encoded, error));
  atlas::serializer::ShareTune restored{};
  assert(atlas::serializer::decode(encoded, restored, error));
  std::string second;
  assert(atlas::serializer::encode(restored, second, error));
  assert(encoded == second);
  assert(bits(source.tune.spring_front) == bits(restored.tune.spring_front));
  assert(bits(source.tune.spring_rear) == bits(restored.tune.spring_rear));
  assert(bits(source.tune.ride_front) == bits(restored.tune.ride_front));
  assert(bits(source.tune.ride_rear) == bits(restored.tune.ride_rear));
  assert(source.tune.notes == restored.tune.notes);

  auto sentinel = restored;
  const std::string malformed = encoded + "|extra";
  assert(!atlas::serializer::decode(malformed, restored, error));
  assert(restored.game == sentinel.game && restored.car_id == sentinel.car_id);
  assert(restored.tune.notes == sentinel.tune.notes);

  auto too_many_notes = source;
  too_many_notes.tune.notes.assign(257, "x");
  assert(!atlas::serializer::encode(too_many_notes, second, error));
  auto too_long_note = source;
  too_long_note.tune.notes = {std::string(4097, 'x')};
  assert(!atlas::serializer::encode(too_long_note, second, error));
  auto too_long_metadata = source;
  too_long_metadata.car_id.assign(257, 'x');
  assert(!atlas::serializer::encode(too_long_metadata, second, error));

  // A delimiter-heavy one-megabyte payload must be rejected without unbounded token allocation.
  std::string delimiter_bomb(1024U * 1024U, '|');
  assert(!atlas::serializer::decode(delimiter_bomb, restored, error));
  return 0;
}
