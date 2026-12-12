#pragma once
#include <string>
#include "../m14_tune_composer/phase2.hpp"
namespace atlas::adapters {

enum class GameId : int { FH5 = 0, FH6 = 1, FM2023 = 2 };
constexpr int kGameCount = 3;
int game_count();
// Canonical game name, or nullptr for an invalid id.
const char* game_name(GameId);

// Evidence behind a data item. Nothing may be treated as production data unless it is Verified.
enum class Evidence : int { Missing = 0, UnconfirmedFixture = 1, Verified = 2 };
const char* evidence_name(Evidence);   // "missing" | "unconfirmed_fixture" | "verified"

// Engine features a game adapter can declare. A feature the engine does not implement, or for which the
// game has no usable data, is declared unsupported and is refused with an explanatory error.
enum class Feature : int { GripStreetTune, Gearing, Aero, ShareString, CatalogLookup, LapAnalytics, TuningIntelligence, Count };
const char* feature_name(Feature);     // snake_case key used in data/adapters/<game>/capabilities.json

// One tuning range per tuning-page item. Keys equal those of data/adapters/<game>/grip-street-ranges.json.
enum class RangeField : int { Spring, RideHeight, Damper, Arb, Camber, Toe, Caster, Pressure, Differential, BrakeBalance, BrakePressure, Count };
constexpr int kRangeFieldCount = static_cast<int>(RangeField::Count);
const char* range_field_name(RangeField);
void range_limits(const atlas::phase2::Fh5Ranges&, RangeField, double& lo, double& hi);

struct RangeEvidence {
  Evidence field[kRangeFieldCount];
  Evidence at(RangeField f) const { return field[static_cast<int>(f)]; }
};
bool all_verified(const RangeEvidence&);

// `ranges_verified` and `evidence_status` summarise `range_evidence` (kept for source compatibility).
// `evidence_status` is "verified", "unconfirmed_fixture_only", "incomplete" or "partially_verified".
struct GameAdapter {
  const char* game;
  atlas::phase2::Fh5Ranges grip_street_ranges;
  bool ranges_verified;
  const char* evidence_status;
  GameId id;
  RangeEvidence range_evidence;
  Evidence catalog_evidence;   // evidence behind the game's vehicle catalog
  unsigned feature_mask;       // bit i set <=> Feature i supported
  bool supports(Feature f) const { return f < Feature::Count && ((feature_mask >> static_cast<int>(f)) & 1u) != 0u; }
};

GameAdapter fh5_fixture();
GameAdapter fm2023_fixture();
GameAdapter fh6_fixture();

// Factory. Names are canonical and case-sensitive ("FH5", "FH6", "FM2023"); errors name the supported games.
bool make_adapter(const std::string& name, GameAdapter& out, std::string& error);
bool make_adapter(GameId id, GameAdapter& out, std::string& error);
// Fails with an explanatory message when the adapter does not support the feature.
bool require_feature(const GameAdapter&, Feature, std::string& error);

struct ComposeOptions {
  // When true, refuse to compose unless every range of the adapter is Verified ("never promote fixtures").
  bool require_verified_ranges = false;
};
// Game-independent solver driven by the adapter's range table. Transactional: `out` changes only on success.
bool compose(const GameAdapter&, const atlas::phase2::VehicleInput&, const ComposeOptions&, atlas::phase2::Tune& out, std::string& error);
}
