// Deterministic replay of tests/fuzz/catalog-corpus plus seeded mutations, with the same invariants as
// the libFuzzer target. Runs in ordinary CI (no libFuzzer needed) so fuzzer findings stay fixed.
#include "catalog_invariants.hpp"
#include "test_support.hpp"
#include <algorithm>
#include <filesystem>
#include <fstream>
#include <iterator>

namespace {
std::uint32_t g_state = 0x5EED1234u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
std::vector<std::uint8_t> slurp(const std::filesystem::path& p) {
  std::ifstream f(p, std::ios::binary);
  return std::vector<std::uint8_t>((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
}
void mutate(std::vector<std::uint8_t>& b) {
  static const char tokens[] = "{}[]\",:0123456789-+.eEtrufalsn\\u \n\xc3\xa9\xff\x80";
  for (unsigned k = 1U + next() % 4U; k > 0; --k) {
    const std::size_t at = b.empty() ? 0U : next() % b.size();
    switch (next() % 5U) {
      case 0: if (!b.empty()) b[at] = static_cast<std::uint8_t>(tokens[next() % (sizeof tokens - 1)]); break;
      case 1: if (!b.empty()) b[at] = static_cast<std::uint8_t>(next()); break;
      case 2: b.insert(b.begin() + static_cast<std::ptrdiff_t>(at), static_cast<std::uint8_t>(tokens[next() % (sizeof tokens - 1)])); break;
      case 3: if (!b.empty()) b.erase(b.begin() + static_cast<std::ptrdiff_t>(at)); break;
      default: if (b.size() > 8U && b.size() < 30000U) { const std::size_t len = 1U + next() % 8U; const std::size_t from = next() % (b.size() - len); std::vector<std::uint8_t> chunk(b.begin() + static_cast<std::ptrdiff_t>(from), b.begin() + static_cast<std::ptrdiff_t>(from + len)); b.insert(b.begin() + static_cast<std::ptrdiff_t>(at), chunk.begin(), chunk.end()); } break;
    }
  }
}
}  // namespace

int main() {
  const std::filesystem::path dir = std::filesystem::path(ATLAS_SOURCE_DIR) / "tests" / "fuzz" / "catalog-corpus";
  std::vector<std::filesystem::path> files;
  for (const auto& entry : std::filesystem::directory_iterator(dir)) if (entry.is_regular_file()) files.push_back(entry.path());
  std::sort(files.begin(), files.end());   // directory order is unspecified; sort for reproducibility
  CHECK(files.size() >= 4);
  std::size_t executed = 0;
  for (const auto& file : files) {
    const auto seed = slurp(file);
    atlas_fuzz::check_catalog_input(seed.data(), seed.size()); ++executed; CHECK(true);
    for (int i = 0; i < 2500; ++i) {
      auto m = seed; mutate(m);
      atlas_fuzz::check_catalog_input(m.data(), m.size()); ++executed;
    }
  }
  std::printf("catalog_replay: %zu corpus files, %zu inputs executed\n", files.size(), executed);
  return atlas_test::finish("catalog_replay");
}
