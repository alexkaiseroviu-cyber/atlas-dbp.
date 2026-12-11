#include "serializer.hpp"
#include <cassert>
#include <cstdint>
#include <string>
#include <vector>

// Deterministic mutation harness; also useful under ASan/UBSan on every platform.
int main() {
  atlas::serializer::ShareTune seed{};
  seed.game = "FH5";
  seed.car_id = "fuzz-seed";
  seed.engine_version = "1";
  seed.catalog_version = "fixture";
  seed.tune.spring_front = 1.0;
  seed.tune.spring_rear = 2.0;
  seed.tune.notes = {"seed", "notes"};
  std::string valid, error;
  assert(atlas::serializer::encode(seed, valid, error));

  std::uint32_t state = 0x6d2b79f5U;
  auto next = [&state]() mutable {
    state ^= state << 13U;
    state ^= state >> 17U;
    state ^= state << 5U;
    return state;
  };
  for (unsigned iteration = 0; iteration < 25000U; ++iteration) {
    std::string candidate = valid;
    const unsigned edits = 1U + (next() % 8U);
    for (unsigned edit = 0; edit < edits; ++edit) {
      if (candidate.empty() || (next() & 3U) == 0U) {
        candidate.push_back(static_cast<char>(next() & 0xffU));
      } else {
        const std::size_t at = next() % candidate.size();
        candidate[at] = static_cast<char>(next() & 0xffU);
      }
    }
    if (candidate.size() > 1024U * 1024U) candidate.resize(1024U * 1024U);
    atlas::serializer::ShareTune output{};
    output.game = "unchanged-on-failure";
    const bool accepted = atlas::serializer::decode(candidate, output, error);
    if (!accepted) assert(output.game == "unchanged-on-failure");
  }

  for (unsigned iteration = 0; iteration < 5000U; ++iteration) {
    std::string arbitrary(next() % 2048U, '\0');
    for (char& byte : arbitrary) byte = static_cast<char>(next() & 0xffU);
    atlas::serializer::ShareTune output{};
    (void)atlas::serializer::decode(arbitrary, output, error);
  }
  return 0;
}
