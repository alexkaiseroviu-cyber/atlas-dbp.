// Game-adapter architecture: factory, capability declarations, per-field evidence, unsupported-feature
// handling, cross-adapter consistency and generic-solver independence from game identity.
#include "adapter.hpp"
#include "test_support.hpp"
#include <cstdint>
#include <cstring>
#include <fstream>
#include <set>
#include <sstream>
#include <string>

using namespace atlas::adapters;
using atlas::phase2::Drivetrain;
using atlas::phase2::Tune;
using atlas::phase2::VehicleInput;

namespace {
VehicleInput car() { return VehicleInput{1500.0, 0.52, 2.7, 1.6, 0.65, Drivetrain::RWD, false, 220.0, 320.0}; }
std::uint64_t bits(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); return u; }
bool contains(const std::string& s, const char* part) { return s.find(part) != std::string::npos; }

void factory_resolves_exactly_the_supported_games() {
  const char* names[] = {"FH5", "FH6", "FM2023"};
  std::set<std::string> seen;
  for (int i = 0; i < 3; ++i) {
    GameAdapter a{}; std::string e;
    CHECK(make_adapter(names[i], a, e));
    CHECK(std::string(a.game) == names[i]);
    CHECK(static_cast<int>(a.id) == i);
    GameAdapter b{}; CHECK(make_adapter(static_cast<GameId>(i), b, e));
    CHECK(std::string(b.game) == names[i]);
    CHECK(std::string(game_name(static_cast<GameId>(i))) == names[i]);
    seen.insert(a.game);
  }
  CHECK(seen.size() == 3 && game_count() == 3);
  for (const char* bad : {"", "fh5", "Fh5", "FH5 ", " FH5", "FH7", "FM7", "FM2024", "FORGE", "DRIVE", "PRIME"}) {
    GameAdapter a{}; std::string e = "stale";
    CHECK(!make_adapter(bad, a, e));
    CHECK(contains(e, "FH5") && contains(e, "FH6") && contains(e, "FM2023"));  // error names the supported games
  }
  { GameAdapter a{}; std::string e; CHECK(!make_adapter(std::string("FH5\0x", 5), a, e)); }   // embedded NUL is not "FH5"
  for (int bad : {-1, 3, 4, 99, 1 << 20}) { GameAdapter a{}; std::string e; CHECK(!make_adapter(static_cast<GameId>(bad), a, e)); CHECK(!e.empty()); }
  CHECK(game_name(static_cast<GameId>(7)) == nullptr);
  const std::string huge(100000, 'x'); GameAdapter a{}; std::string e; CHECK(!make_adapter(huge, a, e)); CHECK(e.size() < 400);
}

void factory_results_match_the_fixture_functions() {
  GameAdapter a{}; std::string e;
  CHECK(make_adapter("FH5", a, e) && bits(a.grip_street_ranges.camber_min) == bits(fh5_fixture().grip_street_ranges.camber_min));
  CHECK(make_adapter("FH6", a, e) && bits(a.grip_street_ranges.caster_max) == bits(fh6_fixture().grip_street_ranges.caster_max));
  CHECK(make_adapter("FM2023", a, e) && bits(a.grip_street_ranges.spring_min) == bits(fm2023_fixture().grip_street_ranges.spring_min));
}

void evidence_is_explicit_per_field() {
  CHECK(std::string(evidence_name(Evidence::Missing)) == "missing");
  CHECK(std::string(evidence_name(Evidence::UnconfirmedFixture)) == "unconfirmed_fixture");
  CHECK(std::string(evidence_name(Evidence::Verified)) == "verified");
  for (int g = 0; g < 3; ++g) {
    GameAdapter a{}; std::string e; CHECK(make_adapter(static_cast<GameId>(g), a, e));
    for (int f = 0; f < kRangeFieldCount; ++f) CHECK(a.range_evidence.at(static_cast<RangeField>(f)) == Evidence::UnconfirmedFixture);
    CHECK(!a.ranges_verified && !all_verified(a.range_evidence));
    CHECK(std::string(a.evidence_status) == "unconfirmed_fixture_only");
    CHECK(a.catalog_evidence == Evidence::Missing);   // no verified vehicle data exists for any game
  }
  std::set<std::string> names;
  for (int f = 0; f < kRangeFieldCount; ++f) names.insert(range_field_name(static_cast<RangeField>(f)));
  CHECK(names.size() == static_cast<std::size_t>(kRangeFieldCount));
}

void capabilities_declare_what_the_engine_supports() {
  for (int g = 0; g < 3; ++g) {
    GameAdapter a{}; std::string e; CHECK(make_adapter(static_cast<GameId>(g), a, e));
    CHECK(a.supports(Feature::GripStreetTune) && a.supports(Feature::Gearing) && a.supports(Feature::Aero) && a.supports(Feature::ShareString));
    CHECK(a.supports(Feature::TuningIntelligence));
    CHECK(!a.supports(Feature::CatalogLookup));   // empty catalogs
    CHECK(!a.supports(Feature::LapAnalytics));    // not implemented
    CHECK(require_feature(a, Feature::Gearing, e));
    CHECK(!require_feature(a, Feature::LapAnalytics, e));
    CHECK(contains(e, "lap_analytics") && contains(e, a.game));
    CHECK(!require_feature(a, Feature::CatalogLookup, e) && contains(e, "catalog_lookup"));
  }
  std::set<std::string> names;
  for (int f = 0; f < static_cast<int>(Feature::Count); ++f) names.insert(feature_name(static_cast<Feature>(f)));
  CHECK(names.size() == static_cast<std::size_t>(Feature::Count));
  GameAdapter a{}; std::string e; CHECK(make_adapter("FH5", a, e));
  CHECK(!require_feature(a, static_cast<Feature>(99), e) && !e.empty());
}

void compose_enforces_features_and_evidence() {
  GameAdapter a{}; std::string e; Tune t;
  CHECK(make_adapter("FH5", a, e));
  CHECK(compose(a, car(), ComposeOptions{}, t, e));                       // development use of fixtures is allowed
  ComposeOptions strict; strict.require_verified_ranges = true;
  Tune before = t; before.spring_front = 4242.0;
  Tune untouched = before;
  CHECK(!compose(a, car(), strict, untouched, e));                        // production use of fixtures is refused
  CHECK(contains(e, "FH5") && contains(e, "spring") && contains(e, "unconfirmed_fixture"));
  CHECK(untouched.spring_front == 4242.0);                                // transactional
  // One verified field is not enough; every field must be verified.
  GameAdapter partial = a;
  for (int f = 0; f < kRangeFieldCount - 1; ++f) partial.range_evidence.field[f] = Evidence::Verified;
  CHECK(!compose(partial, car(), strict, t, e) && contains(e, "brake_pressure"));
  partial.range_evidence.field[kRangeFieldCount - 1] = Evidence::Verified;
  CHECK(compose(partial, car(), strict, t, e));                           // all fields verified
  // A missing capability is refused before any computation.
  GameAdapter no_tune = a; no_tune.feature_mask &= ~(1u << static_cast<int>(Feature::GripStreetTune));
  CHECK(!compose(no_tune, car(), ComposeOptions{}, t, e) && contains(e, "grip_street_tune"));
  // Invalid vehicles are reported by the generic solver.
  VehicleInput bad = car(); bad.mass_kg = -1.0;
  CHECK(!compose(a, bad, ComposeOptions{}, t, e) && !e.empty());
}

// The generic solver must depend only on the range table, never on the game identity.
void solver_is_independent_of_game_identity() {
  GameAdapter fh5{}, renamed{}; std::string e;
  CHECK(make_adapter("FH5", fh5, e)); CHECK(make_adapter("FM2023", renamed, e));
  renamed.grip_street_ranges = fh5.grip_street_ranges;   // same table, different game
  Tune a, b;
  CHECK(compose(fh5, car(), ComposeOptions{}, a, e) && compose(renamed, car(), ComposeOptions{}, b, e));
  CHECK(bits(a.spring_front) == bits(b.spring_front) && bits(a.camber_front) == bits(b.camber_front) && bits(a.brake_balance) == bits(b.brake_balance));
  CHECK(a.notes == b.notes);
  // A different table changes only what that table limits.
  GameAdapter tight = fh5; tight.grip_street_ranges.camber_min = -1.3;  // front camber is -1.6, rear is -1.1
  Tune c; CHECK(compose(tight, car(), ComposeOptions{}, c, e));
  CHECK(c.camber_front == -1.3 && bits(c.camber_rear) == bits(a.camber_rear) && bits(c.spring_front) == bits(a.spring_front));
  CHECK(c.notes.size() == a.notes.size() + 1);
}

void cross_adapter_consistency() {
  GameAdapter all[3]; std::string e;
  for (int g = 0; g < 3; ++g) CHECK(make_adapter(static_cast<GameId>(g), all[g], e));
  for (int g = 0; g < 3; ++g) {
    for (int f = 0; f < kRangeFieldCount; ++f) {
      double lo = 0, hi = 0; range_limits(all[g].grip_street_ranges, static_cast<RangeField>(f), lo, hi);
      CHECK(lo < hi);
    }
    CHECK(all[g].feature_mask == all[0].feature_mask);          // same declared engine support today
    Tune t; CHECK(compose(all[g], car(), ComposeOptions{}, t, e));
  }
  double lo = 0, hi = 0; range_limits(all[0].grip_street_ranges, RangeField::Camber, lo, hi);
  CHECK(lo == -5.0 && hi == 5.0);
}

// Manifests are the documented contract: evidence and capabilities in code must equal them.
bool slurp(const std::string& path, std::string& out) { std::ifstream f(path, std::ios::binary); if (!f) return false; std::ostringstream s; s << f.rdbuf(); out = s.str(); return true; }
std::string string_value(const std::string& text, const std::string& block, const char* key) {
  std::size_t p = text.find("\"" + block + "\"");
  if (p == std::string::npos) return "<no block>";
  p = text.find("\"" + std::string(key) + "\"", p);
  if (p == std::string::npos) return "<no key>";
  p = text.find(':', p); const std::size_t a = text.find_first_not_of(" \t\n", p + 1);
  if (a == std::string::npos) return "<no value>";
  if (text[a] == '"') return text.substr(a + 1, text.find('"', a + 1) - a - 1);
  return text.substr(a, text.find_first_of(",}\n", a) - a);
}
void manifests_match_code() {
  const char* dirs[] = {"fh5", "fh6", "fm2023"};
  for (int g = 0; g < 3; ++g) {
    GameAdapter a{}; std::string e; CHECK(make_adapter(static_cast<GameId>(g), a, e));
    std::string ranges, caps;
    const std::string base = std::string(ATLAS_SOURCE_DIR) + "/data/adapters/" + dirs[g];
    CHECK(slurp(base + "/grip-street-ranges.json", ranges));
    CHECK(slurp(base + "/capabilities.json", caps));
    for (int f = 0; f < kRangeFieldCount; ++f) {
      const char* key = range_field_name(static_cast<RangeField>(f));
      const std::string status = string_value(ranges, "field_evidence", key);
      if (status != evidence_name(a.range_evidence.at(static_cast<RangeField>(f)))) std::fprintf(stderr, "evidence mismatch %s/%s: manifest '%s'\n", dirs[g], key, status.c_str());
      CHECK(status == evidence_name(a.range_evidence.at(static_cast<RangeField>(f))));
    }
    CHECK(string_value(caps, "engine_features", "grip_street_tune") == "true");
    for (int f = 0; f < static_cast<int>(Feature::Count); ++f) {
      const char* key = feature_name(static_cast<Feature>(f));
      const std::string value = string_value(caps, "engine_features", key);
      if (value != (a.supports(static_cast<Feature>(f)) ? "true" : "false")) std::fprintf(stderr, "capability mismatch %s/%s: manifest '%s'\n", dirs[g], key, value.c_str());
      CHECK(value == (a.supports(static_cast<Feature>(f)) ? "true" : "false"));
    }
    CHECK(string_value(caps, "evidence", "catalog") == evidence_name(a.catalog_evidence));
  }
}
}  // namespace

int main() {
  factory_resolves_exactly_the_supported_games();
  factory_results_match_the_fixture_functions();
  evidence_is_explicit_per_field();
  capabilities_declare_what_the_engine_supports();
  compose_enforces_features_and_evidence();
  solver_is_independent_of_game_identity();
  cross_adapter_consistency();
  manifests_match_code();
  return atlas_test::finish("adapter_tests");
}
