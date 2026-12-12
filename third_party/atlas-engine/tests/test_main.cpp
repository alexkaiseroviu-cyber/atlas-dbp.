#include "catalog.hpp"
#include "phase2.hpp"
#include "atlas_engine.h"
#include "phase3.hpp"
#include "adapter.hpp"
#include "serializer.hpp"
#include <cassert>
#include <iostream>
#include <fstream>
#include <limits>
#include <vector>

int main() {
  using namespace atlas::m3;
  std::string e;
  Catalog c;
  const std::string json = R"({"game":"FH5","catalog_version":"fixture","verified_patch":"UNKNOWN","vehicles":[{"id":"fixture-001","make":"Fixture","model":"Reference","category":"Test","sources":[{"name":"a","url":"https://a.invalid"},{"name":"b","url":"https://b.invalid"}],"fields":{"weight_kg":"UNKNOWN"}}]})";
  assert(load_json(json,c,e));
  assert(c.vehicles.size()==1 && c.vehicles[0].sources.size()==2);
  assert(c.vehicles[0].raw_fields=="{\"weight_kg\":\"UNKNOWN\"}");
  std::vector<std::uint8_t> b; assert(write_binary(c,b,e));
  Catalog d; assert(load_binary(b.data(),b.size(),d,e));
  assert(d.vehicles.size()==1 && d.vehicles[0].raw_fields==c.vehicles[0].raw_fields);
  std::vector<std::uint8_t> same; assert(write_binary(d,same,e)); assert(b==same);
  std::vector<std::uint8_t> truncated=b; truncated.pop_back(); assert(!load_binary(truncated.data(),truncated.size(),d,e));
  assert(!load_json(R"({"game":"FH5","catalog_version":"x","verified_patch":"x","vehicles":[{"id":"x","make":"a","model":"b","category":"c","sources":[],"fields":{}},{"id":"x","make":"a","model":"b","category":"c","sources":[],"fields":{}}]})",d,e));
  assert(!load_json(R"({"game":"FH5","catalog_version":"x","verified_patch":"x","vehicles":[{"id":"x","make":"a","model":"b","category":"c","sources":[{"name":"a"}],"fields":{}}]})",d,e));
  assert(!load_json(R"({"game":"FH5","catalog_version":"x","verified_patch":"x","vehicles":[{"id":"x","make":"a","model":"b","category":"c","sources":[{"name":"a","url":"https://same.invalid"},{"name":"a","url":"https://other.invalid"}],"fields":{}}]})",d,e));
  Catalog embedded; assert(load_embedded(embedded,e)); assert(embedded.game=="FH5" && embedded.vehicles.empty());
  auto ranges=atlas::phase2::fh5_grip_street_ranges();
  atlas::phase2::VehicleInput car{1500.0,0.52,2.7,1.6,0.65,atlas::phase2::Drivetrain::RWD,false,220.0,320.0};
  atlas::phase2::Tune tune; assert(atlas::phase2::compose_grip_street(car,ranges,tune,e));
  assert(atlas::phase2::validate(tune,ranges,e)); assert(tune.rebound_front>=tune.bump_front);
  auto fwd=car; fwd.drivetrain=atlas::phase2::Drivetrain::FWD; atlas::phase2::Tune fwd_tune;
  assert(atlas::phase2::compose_grip_street(fwd,ranges,fwd_tune,e)); assert(fwd_tune.diff_accel<tune.diff_accel);
  auto invalid=tune; invalid.pressure_front=ranges.pressure_max+1.0; assert(!atlas::phase2::validate(invalid,ranges,e));
  invalid=tune; invalid.rebound_front=invalid.bump_front-1.0; assert(!atlas::phase2::validate(invalid,ranges,e));
  invalid=tune; invalid.diff_accel=invalid.diff_decel-1.0; assert(!atlas::phase2::validate(invalid,ranges,e));
  atlas_phase2_vehicle_input abi_in{1500.0,0.52,2.7,1.6,0.65,1,0,220.0,320.0};
  atlas_phase2_tune abi_out{}; char abi_error[128]{};
  assert(atlas_phase2_compose_grip_street(&abi_in,&abi_out,abi_error,sizeof(abi_error))==1);
  assert(abi_out.diff_accel==tune.diff_accel && abi_out.brake_balance==tune.brake_balance);
  assert(atlas_engine_catalog_count()==0);
  atlas::phase3::GearingOutput gears{}; atlas::phase3::GearingInput gi{7000.0,0.65,6,260.0,320.0,atlas::phase2::Drivetrain::RWD};
  assert(atlas::phase3::solve_gearing(gi,gears,e)); assert(gears.gear_count==6); assert(gears.predicted_top_speed_kph>0.0);
  for(int i=1;i<gears.gear_count;i++) assert(gears.ratios[i]<gears.ratios[i-1]);
  atlas::phase3::AeroOutput aero{}; assert(atlas::phase3::solve_aero(car,200.0,aero,e)); assert(!aero.active&&aero.front_downforce_n==0.0);
  car.adjustable_aero=true; assert(atlas::phase3::solve_aero(car,200.0,aero,e)); assert(aero.active&&aero.front_downforce_n>0.0&&aero.rear_downforce_n>0.0);
  auto fm=atlas::adapters::fm2023_fixture(); assert(std::string(fm.game)=="FM2023"&&!fm.ranges_verified); atlas::phase2::Tune fm_tune; assert(atlas::phase2::compose_grip_street(car,fm.grip_street_ranges,fm_tune,e)); assert(fm_tune.spring_front==tune.spring_front);
  auto fh6=atlas::adapters::fh6_fixture(); assert(std::string(fh6.game)=="FH6"&&!fh6.ranges_verified);
  atlas::serializer::ShareTune golden{};
  golden.game = "FH5"; golden.car_id = "car-001"; golden.engine_version = "1"; golden.catalog_version = "cat";
  std::string golden_encoded;
  atlas::phase2::Tune zero_tune{};
  golden.tune = zero_tune;
  assert(atlas::serializer::encode(golden, golden_encoded, e));
  const std::string golden_values = "0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000,0000000000000000";
  assert(golden_encoded == "AT1|FH5|car-001|1|cat|" + golden_values + "|-");
  std::ifstream golden_file(std::string(ATLAS_SOURCE_DIR) + "/tests/golden/at1-zero-tune.txt");
  assert(golden_file.good());
  std::string golden_fixture;
  std::getline(golden_file, golden_fixture);
  assert(golden_fixture == golden_encoded);
  atlas::serializer::ShareTune golden_decoded{};
  assert(atlas::serializer::decode(golden_encoded, golden_decoded, e));
  std::string golden_again;
  assert(atlas::serializer::encode(golden_decoded, golden_again, e) && golden_again == golden_encoded);
  atlas::serializer::ShareTune share{"FH5","fixture-001","0.3.0-phase2","fixture",tune};
  share.tune.notes={"adjusted to game limits","deterministic", ""};
  std::string encoded; assert(atlas::serializer::encode(share,encoded,e));
  atlas::serializer::ShareTune decoded; assert(atlas::serializer::decode(encoded,decoded,e));
  std::string reencoded; assert(atlas::serializer::encode(decoded,reencoded,e));
  assert(encoded==reencoded&&decoded.tune.notes==share.tune.notes&&decoded.game==share.game&&decoded.car_id==share.car_id);
  auto invalid_share=share; invalid_share.tune.spring_front=std::numeric_limits<double>::quiet_NaN();
  assert(!atlas::serializer::encode(invalid_share,reencoded,e));
  auto malformed=encoded; const auto value_start=malformed.find('|', malformed.find('|', malformed.find('|', malformed.find('|', malformed.find('|')+1)+1)+1)+1)+1;
  assert(value_start!=std::string::npos); malformed[value_start]='g';
  assert(!atlas::serializer::decode(malformed,decoded,e));
  auto non_finite=encoded; const auto first_value=non_finite.find('|', non_finite.find('|', non_finite.find('|', non_finite.find('|', non_finite.find('|')+1)+1)+1)+1)+1;
  non_finite.replace(first_value,16,"7ff0000000000000");
  assert(!atlas::serializer::decode(non_finite,decoded,e));
  auto unchanged=decoded; assert(!atlas::serializer::decode("AT1|bad",decoded,e));
  assert(decoded.game==unchanged.game&&decoded.car_id==unchanged.car_id);
  auto unsafe=share; unsafe.game="FH5\nINJECT"; assert(!atlas::serializer::encode(unsafe,reencoded,e));
  std::cout << "phase1, phase2, and C ABI tests passed\n";
}
