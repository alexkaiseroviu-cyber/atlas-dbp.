// AT1 share-format tests: independently derived reference vector, boundaries, version handling,
// canonical-form behaviour and deterministic property tests.
#include "serializer.hpp"
#include "test_support.hpp"
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <limits>
#include <string>
#include <vector>

using atlas::serializer::ShareTune;
using atlas::serializer::decode;
using atlas::serializer::encode;

namespace {
std::uint64_t bits(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); return u; }
double from_bits(std::uint64_t u) { double x; std::memcpy(&x, &u, sizeof x); return x; }

double* slot(atlas::phase2::Tune& t, int i) {
  double* all[] = {&t.spring_front, &t.spring_rear, &t.ride_front, &t.ride_rear, &t.bump_front, &t.bump_rear,
                   &t.rebound_front, &t.rebound_rear, &t.arb_front, &t.arb_rear, &t.camber_front, &t.camber_rear,
                   &t.toe_front, &t.toe_rear, &t.caster, &t.pressure_front, &t.pressure_rear, &t.diff_accel,
                   &t.diff_decel, &t.brake_balance, &t.brake_pressure};
  return all[i];
}
bool same_tune(const atlas::phase2::Tune& a, const atlas::phase2::Tune& b) {
  atlas::phase2::Tune x = a, y = b;
  for (int i = 0; i < 21; ++i) if (bits(*slot(x, i)) != bits(*slot(y, i))) return false;
  return a.notes == b.notes;
}
bool slurp_line(const std::string& path, std::string& line) {
  std::ifstream f(path, std::ios::binary);
  return static_cast<bool>(std::getline(f, line));
}

// The reference vector was produced by tools/gen_golden_vectors.py from IEEE-754 bit patterns
// without using any engine code. Encoding the same logical content must match it byte for byte.
void reference_vector_matches_independent_derivation() {
  ShareTune s{};
  s.game = "FH5"; s.car_id = "car-ref"; s.engine_version = "1"; s.catalog_version = "cat-ref";
  const double v[21] = {1.0, -0.0, 5e-324, 1.7976931348623157e308, 2.2250738585072014e-308, 0.1, 100.0, -3.5, 255.5,
                        1e-9, -1e-300, 123456789.125, 0.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0};
  for (int i = 0; i < 21; ++i) *slot(s.tune, i) = v[i];
  s.tune.notes = {"adjusted to configured range limit", "", "\xc3\xa9", "a,b|c", std::string("\0\xff\n", 3)};
  std::string encoded, error;
  CHECK(encode(s, encoded, error));
  std::string expected;
  CHECK(slurp_line(std::string(ATLAS_SOURCE_DIR) + "/tests/golden/at1-reference-tune.txt", expected));
  CHECK(encoded == expected);
  ShareTune d{};
  CHECK(decode(expected, d, error));
  CHECK(same_tune(d.tune, s.tune) && d.game == "FH5" && d.car_id == "car-ref");
  CHECK(bits(d.tune.spring_rear) == 0x8000000000000000ULL && bits(d.tune.ride_front) == 1ULL);
}

ShareTune base() {
  ShareTune s{}; s.game = "FH5"; s.car_id = "c"; s.engine_version = "1"; s.catalog_version = "v"; return s;
}

void metadata_and_note_limits_are_exact() {
  std::string out, error;
  for (std::size_t n : {1u, 255u, 256u}) { auto s = base(); s.car_id.assign(n, 'x'); CHECK(encode(s, out, error)); ShareTune d{}; CHECK(decode(out, d, error) && d.car_id == s.car_id); }
  for (std::size_t n : {0u, 257u, 1000u}) { auto s = base(); s.car_id.assign(n, 'x'); CHECK(!encode(s, out, error)); }
  { auto s = base(); s.tune.notes.assign(256, "n"); CHECK(encode(s, out, error)); ShareTune d{}; CHECK(decode(out, d, error) && d.tune.notes.size() == 256); }
  { auto s = base(); s.tune.notes.assign(257, "n"); CHECK(!encode(s, out, error)); }
  { auto s = base(); s.tune.notes = {std::string(4096, 'z')}; CHECK(encode(s, out, error)); ShareTune d{}; CHECK(decode(out, d, error) && d.tune.notes[0].size() == 4096); }
  { auto s = base(); s.tune.notes = {std::string(4097, 'z')}; CHECK(!encode(s, out, error)); }
  for (char bad : {'|', ',', '\n', '\r', '\t', '\0', '\x7f', '\x1f'}) {
    auto s = base(); s.car_id = std::string("a") + bad + "b"; CHECK(!encode(s, out, error));
    s = base(); s.game = std::string(1, bad); CHECK(!encode(s, out, error));
    s = base(); s.engine_version = std::string("1") + bad; CHECK(!encode(s, out, error));
    s = base(); s.catalog_version = std::string(1, bad) + "v"; CHECK(!encode(s, out, error));
  }
  { auto s = base(); s.game.clear(); CHECK(!encode(s, out, error)); }
}

// Payload cap: exactly 1 MiB is accepted, one byte more is rejected by encode and decode.
void payload_cap_is_exact() {
  const std::size_t cap = 1024U * 1024U;
  auto s = base();
  s.tune.notes.assign(256, std::string(2000, 'a'));
  std::string out, error;
  CHECK(encode(s, out, error));
  std::size_t len = out.size();
  if ((cap - len) % 2U != 0U) { s.car_id += "y"; CHECK(encode(s, out, error)); len = out.size(); }
  std::size_t extra_bytes = (cap - len) / 2U;
  for (auto& note : s.tune.notes) {
    const std::size_t add = std::min<std::size_t>(extra_bytes, 4096U - note.size());
    note.append(add, 'b'); extra_bytes -= add;
  }
  CHECK(extra_bytes == 0);
  CHECK(encode(s, out, error));
  CHECK(out.size() == cap);
  ShareTune d{};
  CHECK(decode(out, d, error) && same_tune(d.tune, s.tune));
  auto over = s; over.car_id += "z";
  std::string rejected;
  CHECK(!encode(over, rejected, error));
  std::string longer = out; longer.insert(longer.find('|', 4), "z");  // grow the car_id field by one byte
  CHECK(longer.size() == cap + 1U);
  CHECK(!decode(longer, d, error));
}

void version_and_structure_are_enforced() {
  auto s = base(); std::string good, error, mutated; ShareTune d{};
  CHECK(encode(s, good, error));
  mutated = good; mutated.replace(0, 3, "AT2"); CHECK(!decode(mutated, d, error));
  mutated = good; mutated.replace(0, 3, "at1"); CHECK(!decode(mutated, d, error));
  mutated = good; mutated.replace(0, 3, "AT0"); CHECK(!decode(mutated, d, error));
  mutated = good; mutated.insert(0, " "); CHECK(!decode(mutated, d, error));
  CHECK(!decode(good + "\n", d, error));
  CHECK(!decode(good + " ", d, error));
  CHECK(!decode(good + "|", d, error));
  CHECK(!decode("", d, error));
  CHECK(!decode("AT1", d, error));
  CHECK(!decode("AT1||||||", d, error));
  std::string no_values = good; no_values.erase(no_values.find('|', no_values.find('|', no_values.find('|', no_values.find('|', 4) + 1) + 1) + 1) + 1, std::string::npos);
  CHECK(!decode(no_values, d, error));
  // 20 and 22 tune values instead of 21
  const std::size_t v0 = good.find('|', good.find('|', good.find('|', good.find('|', 4) + 1) + 1) + 1) + 1;
  const std::size_t v1 = good.find('|', v0);
  std::string twenty = good; twenty.erase(v1 - 17, 17); CHECK(!decode(twenty, d, error));
  std::string twenty_two = good; twenty_two.insert(v1, ",0000000000000000"); CHECK(!decode(twenty_two, d, error));
  // wrong token widths
  std::string short_token = good; short_token.erase(v0, 1); CHECK(!decode(short_token, d, error));
  std::string long_token = good; long_token.insert(v0, "0"); CHECK(!decode(long_token, d, error));
  // every non-finite class is rejected at the first and last value position
  for (std::uint64_t pattern : {0x7ff0000000000000ULL, 0xfff0000000000000ULL, 0x7ff8000000000000ULL, 0xfff8000000000001ULL, 0x7ff0000000000001ULL}) {
    char hex[17]; std::snprintf(hex, sizeof hex, "%016llx", static_cast<unsigned long long>(pattern));
    std::string first = good; first.replace(v0, 16, hex); CHECK(!decode(first, d, error));
    std::string last = good; last.replace(v1 - 16, 16, hex); CHECK(!decode(last, d, error));
  }
  // a failed decode never modifies the destination
  ShareTune sentinel = base(); sentinel.game = "SENTINEL"; sentinel.tune.notes = {"keep"};
  ShareTune dest = sentinel;
  CHECK(!decode(twenty, dest, error));
  CHECK(dest.game == "SENTINEL" && dest.tune.notes.size() == 1 && dest.tune.notes[0] == "keep");
}

// Decoding is case-insensitive for hexadecimal digits, while encoding always emits lowercase.
// Consequently decode->encode canonicalises, but is byte-identical only for canonical input.
void hex_case_is_normalised_by_reencoding() {
  auto s = base(); s.tune.spring_front = 255.5; s.tune.notes = {"\xff\xee"};
  std::string lower, error; CHECK(encode(s, lower, error));
  std::string upper = lower;
  std::size_t hex_begin = 0;  // hex digits start after the fifth '|' (metadata is case-sensitive text)
  for (int pipes = 0; pipes < 5; ++pipes) hex_begin = lower.find('|', hex_begin) + 1;
  for (std::size_t i = hex_begin; i < upper.size(); ++i) if (upper[i] >= 'a' && upper[i] <= 'f') upper[i] = static_cast<char>(upper[i] - 'a' + 'A');
  CHECK(upper != lower);
  ShareTune d{}; CHECK(decode(upper, d, error));
  CHECK(same_tune(d.tune, s.tune));
  std::string again; CHECK(encode(d, again, error));
  CHECK(again == lower);
}

std::uint32_t g_state = 0x9E3779B9u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
std::uint64_t next64() { return (static_cast<std::uint64_t>(next()) << 32u) | next(); }

// Any finite bit pattern, any note bytes: encode->decode is lossless and decode->encode is idempotent.
void round_trip_property() {
  for (int iter = 0; iter < 3000; ++iter) {
    auto s = base();
    for (int i = 0; i < 21; ++i) {
      double v;
      do { v = from_bits(next64()); } while (!std::isfinite(v));
      *slot(s.tune, i) = v;
    }
    const unsigned note_count = next() % 6u;
    for (unsigned n = 0; n < note_count; ++n) {
      std::string note(next() % 40u, '\0');
      for (char& c : note) c = static_cast<char>(next() & 0xffU);
      s.tune.notes.push_back(note);
    }
    std::string a, b, error; ShareTune d{};
    CHECK(encode(s, a, error));
    CHECK(decode(a, d, error));
    CHECK(same_tune(d.tune, s.tune));
    CHECK(encode(d, b, error) && a == b);
  }
}

// Mutated payloads are either rejected or accepted into a state that re-encodes canonically and
// stably (accepted(x) => decode(encode(decode(x))) == decode(x)).
void mutation_property() {
  auto seed = base(); seed.tune.spring_front = 12.5; seed.tune.notes = {"one", "two"};
  std::string valid, error; CHECK(encode(seed, valid, error));
  for (int iter = 0; iter < 20000; ++iter) {
    std::string cand = valid;
    for (unsigned k = 1U + next() % 4U; k > 0; --k) cand[next() % cand.size()] = "0123456789abcdefABCDEF|,-xg \n"[next() % 29U];
    ShareTune first{}; std::string e1;
    if (!decode(cand, first, e1)) continue;
    std::string canon, e2; ShareTune second{};
    CHECK(encode(first, canon, e2));
    CHECK(decode(canon, second, e2));
    CHECK(same_tune(first.tune, second.tune) && first.game == second.game && first.car_id == second.car_id);
    std::string canon2; CHECK(encode(second, canon2, e2) && canon2 == canon);
  }
}
}  // namespace

int main() {
  static_assert(sizeof(double) == 8 && std::numeric_limits<double>::is_iec559, "AT1 needs IEEE-754 binary64");
  reference_vector_matches_independent_derivation();
  metadata_and_note_limits_are_exact();
  payload_cap_is_exact();
  version_and_structure_are_enforced();
  hex_case_is_normalised_by_reencoding();
  round_trip_property();
  mutation_property();
  return atlas_test::finish("serializer_tests");
}
