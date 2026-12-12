#import "AtlasEngineBridge.h"
#include <atlas_engine.h>
#import <math.h>

static NSString *AtlasCString(const char *value) {
  return value ? [NSString stringWithUTF8String:value] : @"";
}

static NSArray<NSNumber *> *AtlasIntArray(const int *values, int count) {
  NSMutableArray<NSNumber *> *result = [NSMutableArray arrayWithCapacity:(NSUInteger)count];
  for (int i = 0; i < count; ++i) [result addObject:@(values[i])];
  return result;
}

static NSArray<NSNumber *> *AtlasDoubleArray(const double *values, int count) {
  NSMutableArray<NSNumber *> *result = [NSMutableArray arrayWithCapacity:(NSUInteger)count];
  for (int i = 0; i < count; ++i) [result addObject:@(values[i])];
  return result;
}

@implementation AtlasEngineBridge

+ (NSDictionary<NSString *, id> *)capabilitiesForGame:(NSInteger)game {
  atlas_adapter_info info = {};
  info.struct_size = (int)sizeof(info);
  info.game = (int)game;
  char error[512] = {0};
  if (atlas_engine_abi_version() < ATLAS_ENGINE_ABI_VERSION) {
    return @{ @"available": @NO, @"error": @"Engine ABI v2 is required." };
  }
  if (!atlas_adapter_get_info((int)game, &info, error, sizeof(error))) {
    return @{ @"available": @NO, @"error": AtlasCString(error) };
  }
  NSMutableDictionary<NSString *, NSNumber *> *features = [NSMutableDictionary dictionary];
  for (int feature = 0; feature < ATLAS_FEATURE_COUNT; ++feature) {
    const char *name = atlas_feature_name(feature);
    if (name) features[AtlasCString(name)] = @((info.feature_mask & (1u << (unsigned int)feature)) != 0);
  }
  return @{
    @"available": @YES,
    @"engineVersion": AtlasCString(atlas_engine_version()),
    @"abiVersion": @(atlas_engine_abi_version()),
    @"game": AtlasCString(atlas_game_name((int)game)),
    @"featureMask": @(info.feature_mask),
    @"features": features,
    @"rangesVerified": @(info.ranges_verified != 0),
    @"catalogEvidence": @(info.catalog_evidence),
    @"rangeEvidence": AtlasIntArray(info.range_evidence, ATLAS_RANGE_COUNT),
    @"rangeMinimum": AtlasDoubleArray(info.range_min, ATLAS_RANGE_COUNT),
    @"rangeMaximum": AtlasDoubleArray(info.range_max, ATLAS_RANGE_COUNT),
    @"catalogCount": @(atlas_engine_catalog_count())
  };
}

+ (NSDictionary<NSString *, id> *)composeGripStreetForGame:(NSInteger)game
                                                    input:(NSDictionary<NSString *, NSNumber *> *)input
                                    requireVerifiedRanges:(BOOL)requireVerifiedRanges {
  if (atlas_engine_abi_version() < ATLAS_ENGINE_ABI_VERSION) {
    return @{ @"success": @NO, @"error": @"Engine ABI v2 is required." };
  }
  NSArray<NSString *> *keys = @[@"mass_kg", @"front_weight_fraction", @"wheelbase_m", @"track_m",
                                 @"tire_diameter_m", @"drivetrain", @"adjustable_aero", @"power_kw", @"torque_nm"];
  NSMutableDictionary<NSString *, NSNumber *> *checked = [NSMutableDictionary dictionaryWithCapacity:keys.count];
  for (NSString *key in keys) {
    id candidate = input[key];
    if (![candidate isKindOfClass:[NSNumber class]] || !isfinite([candidate doubleValue])) {
      return @{ @"success": @NO, @"error": [NSString stringWithFormat:@"Missing or non-finite physical input: %@", key] };
    }
    checked[key] = candidate;
  }
  atlas_phase2_vehicle_input vehicle = {};
  vehicle.mass_kg = checked[@"mass_kg"].doubleValue;
  vehicle.front_weight_fraction = checked[@"front_weight_fraction"].doubleValue;
  vehicle.wheelbase_m = checked[@"wheelbase_m"].doubleValue;
  vehicle.track_m = checked[@"track_m"].doubleValue;
  vehicle.tire_diameter_m = checked[@"tire_diameter_m"].doubleValue;
  vehicle.drivetrain = checked[@"drivetrain"].intValue;
  vehicle.adjustable_aero = checked[@"adjustable_aero"].intValue;
  vehicle.power_kw = checked[@"power_kw"].doubleValue;
  vehicle.torque_nm = checked[@"torque_nm"].doubleValue;

  atlas_phase2_tune tune = {};
  char notes[4096] = {0};
  char error[512] = {0};
  const unsigned int flags = requireVerifiedRanges ? (unsigned int)ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES : 0u;
  const int success = atlas_compose_grip_street((int)game, flags, &vehicle, &tune,
                                                notes, sizeof(notes), error, sizeof(error));
  if (!success) return @{ @"success": @NO, @"error": AtlasCString(error) };
  return @{
    @"success": @YES,
    @"engineVersion": AtlasCString(atlas_engine_version()),
    @"rangeEvidenceStatus": AtlasCString(atlas_phase2_range_evidence_status()),
    @"values": @{
      @"spring_front": @(tune.spring_front), @"spring_rear": @(tune.spring_rear),
      @"ride_front": @(tune.ride_front), @"ride_rear": @(tune.ride_rear),
      @"bump_front": @(tune.bump_front), @"bump_rear": @(tune.bump_rear),
      @"rebound_front": @(tune.rebound_front), @"rebound_rear": @(tune.rebound_rear),
      @"arb_front": @(tune.arb_front), @"arb_rear": @(tune.arb_rear),
      @"camber_front": @(tune.camber_front), @"camber_rear": @(tune.camber_rear),
      @"toe_front": @(tune.toe_front), @"toe_rear": @(tune.toe_rear),
      @"caster": @(tune.caster), @"pressure_front": @(tune.pressure_front),
      @"pressure_rear": @(tune.pressure_rear), @"diff_accel": @(tune.diff_accel),
      @"diff_decel": @(tune.diff_decel), @"brake_balance": @(tune.brake_balance),
      @"brake_pressure": @(tune.brake_pressure), @"adjusted_count": @(tune.adjusted_count)
    },
    @"notes": AtlasCString(notes)
  };
}

@end
