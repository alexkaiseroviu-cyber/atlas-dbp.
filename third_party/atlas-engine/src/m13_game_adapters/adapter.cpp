#include "adapter.hpp"
namespace atlas::adapters {
namespace {
constexpr unsigned bit(Feature f) { return 1u << static_cast<int>(f); }
// Engine support declared for every game today. CatalogLookup is off because no verified catalog exists,
// LapAnalytics because the engine has no lap-analytics code.
constexpr unsigned kEngineFeatures = bit(Feature::GripStreetTune) | bit(Feature::Gearing) | bit(Feature::Aero) | bit(Feature::ShareString)
                                   | bit(Feature::TuningIntelligence);

// Shared construction helper so each game's table is assigned by field name (never positionally).
// The values mirror data/adapters/<game>/grip-street-ranges.json and are UNCONFIRMED fixtures.
// Each game keeps its own factory so verified, game-specific tables can replace them independently.
atlas::phase2::Fh5Ranges fixture_ranges(){
  atlas::phase2::Fh5Ranges r{};
  r.spring_min=100.0; r.spring_max=1000.0; r.ride_min=0.0; r.ride_max=20.0;
  r.damper_min=1.0; r.damper_max=20.0; r.arb_min=1.0; r.arb_max=20.0;
  r.camber_min=-5.0; r.camber_max=5.0; r.toe_min=-2.0; r.toe_max=2.0;
  r.caster_min=1.0; r.caster_max=10.0; r.pressure_min=1.0; r.pressure_max=10.0;
  r.diff_min=0.0; r.diff_max=100.0; r.brake_balance_min=0.0; r.brake_balance_max=100.0;
  r.brake_pressure_min=0.0; r.brake_pressure_max=100.0;
  return r;
}
const char* summarise(const RangeEvidence& e){
  int verified=0, fixture=0, missing=0;
  for(int i=0;i<kRangeFieldCount;++i){
    if(e.field[i]==Evidence::Verified) ++verified;
    else if(e.field[i]==Evidence::UnconfirmedFixture) ++fixture;
    else ++missing;
  }
  if(verified==kRangeFieldCount) return "verified";
  if(missing>0) return "incomplete";
  if(fixture==kRangeFieldCount) return "unconfirmed_fixture_only";
  return "partially_verified";
}
GameAdapter build(const char* name, GameId id, const atlas::phase2::Fh5Ranges& ranges){
  GameAdapter a{};
  a.game=name; a.id=id; a.grip_street_ranges=ranges;
  for(int i=0;i<kRangeFieldCount;++i) a.range_evidence.field[i]=Evidence::UnconfirmedFixture;   // no range was captured from a game
  a.catalog_evidence=Evidence::Missing;                                                        // no verified vehicle data exists
  a.feature_mask=kEngineFeatures;
  a.ranges_verified=all_verified(a.range_evidence);
  a.evidence_status=summarise(a.range_evidence);
  return a;
}
}

int game_count(){return kGameCount;}
const char* game_name(GameId id){
  switch(id){case GameId::FH5:return "FH5";case GameId::FH6:return "FH6";case GameId::FM2023:return "FM2023";}
  return nullptr;
}
const char* evidence_name(Evidence e){
  switch(e){case Evidence::Missing:return "missing";case Evidence::UnconfirmedFixture:return "unconfirmed_fixture";case Evidence::Verified:return "verified";}
  return "invalid";
}
const char* feature_name(Feature f){
  switch(f){
    case Feature::GripStreetTune:return "grip_street_tune";case Feature::Gearing:return "gearing";case Feature::Aero:return "aero";
    case Feature::ShareString:return "share_string";case Feature::CatalogLookup:return "catalog_lookup";case Feature::LapAnalytics:return "lap_analytics";
    case Feature::TuningIntelligence:return "tuning_intelligence";
    case Feature::Count:break;
  }
  return "invalid";
}
const char* range_field_name(RangeField f){
  switch(f){
    case RangeField::Spring:return "spring";case RangeField::RideHeight:return "ride_height";case RangeField::Damper:return "damper";
    case RangeField::Arb:return "arb";case RangeField::Camber:return "camber";case RangeField::Toe:return "toe";case RangeField::Caster:return "caster";
    case RangeField::Pressure:return "pressure";case RangeField::Differential:return "differential";case RangeField::BrakeBalance:return "brake_balance";
    case RangeField::BrakePressure:return "brake_pressure";case RangeField::Count:break;
  }
  return "invalid";
}
void range_limits(const atlas::phase2::Fh5Ranges& r,RangeField f,double& lo,double& hi){
  switch(f){
    case RangeField::Spring:lo=r.spring_min;hi=r.spring_max;return;case RangeField::RideHeight:lo=r.ride_min;hi=r.ride_max;return;
    case RangeField::Damper:lo=r.damper_min;hi=r.damper_max;return;case RangeField::Arb:lo=r.arb_min;hi=r.arb_max;return;
    case RangeField::Camber:lo=r.camber_min;hi=r.camber_max;return;case RangeField::Toe:lo=r.toe_min;hi=r.toe_max;return;
    case RangeField::Caster:lo=r.caster_min;hi=r.caster_max;return;case RangeField::Pressure:lo=r.pressure_min;hi=r.pressure_max;return;
    case RangeField::Differential:lo=r.diff_min;hi=r.diff_max;return;case RangeField::BrakeBalance:lo=r.brake_balance_min;hi=r.brake_balance_max;return;
    case RangeField::BrakePressure:lo=r.brake_pressure_min;hi=r.brake_pressure_max;return;case RangeField::Count:break;
  }
  lo=0.0;hi=0.0;
}
bool all_verified(const RangeEvidence& e){
  for(int i=0;i<kRangeFieldCount;++i) if(e.field[i]!=Evidence::Verified) return false;
  return true;
}

GameAdapter fh5_fixture(){return build("FH5",GameId::FH5,atlas::phase2::fh5_grip_street_ranges());}
GameAdapter fm2023_fixture(){
  // Fixture only: replace with verified FM 2023 tuning-page ranges before production use.
  return build("FM2023",GameId::FM2023,fixture_ranges());
}
GameAdapter fh6_fixture(){
  // Fixture only: no FH6 snapshot or tuning-page evidence exists yet.
  return build("FH6",GameId::FH6,fixture_ranges());
}

bool make_adapter(GameId id,GameAdapter& out,std::string& error){
  switch(id){
    case GameId::FH5:out=fh5_fixture();error.clear();return true;
    case GameId::FH6:out=fh6_fixture();error.clear();return true;
    case GameId::FM2023:out=fm2023_fixture();error.clear();return true;
  }
  error="unknown game id (supported: FH5, FH6, FM2023)";
  return false;
}
bool make_adapter(const std::string& name,GameAdapter& out,std::string& error){
  for(int i=0;i<kGameCount;++i){
    if(name==game_name(static_cast<GameId>(i))) return make_adapter(static_cast<GameId>(i),out,error);
  }
  error="unknown game (supported: FH5, FH6, FM2023)";
  return false;
}
bool require_feature(const GameAdapter& a,Feature f,std::string& error){
  if(f>=Feature::Count||static_cast<int>(f)<0){error="unknown feature";return false;}
  if(a.supports(f)){error.clear();return true;}
  error=std::string(a.game?a.game:"adapter")+" does not support "+feature_name(f);
  return false;
}
bool compose(const GameAdapter& a,const atlas::phase2::VehicleInput& v,const ComposeOptions& o,atlas::phase2::Tune& out,std::string& error){
  if(!require_feature(a,Feature::GripStreetTune,error)) return false;
  if(o.require_verified_ranges){
    for(int i=0;i<kRangeFieldCount;++i){
      if(a.range_evidence.field[i]!=Evidence::Verified){
        error=std::string("tuning ranges for ")+a.game+" are not verified: "+range_field_name(static_cast<RangeField>(i))+" is "+evidence_name(a.range_evidence.field[i])+"; refusing production use";
        return false;
      }
    }
  }
  return atlas::phase2::compose_grip_street(v,a.grip_street_ranges,out,error);
}
}
