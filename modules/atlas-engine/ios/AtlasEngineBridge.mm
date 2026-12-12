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

+ (NSDictionary<NSString *, id> *)recommendTune:(NSDictionary<NSString *, id> *)args {
  if (atlas_engine_abi_version() < 3) {
    return @{ @"success": @NO, @"error": @"Engine ABI v3 is required for tuning intelligence." };
  }
  NSDictionary *vehicleIn = [args[@"vehicle"] isKindOfClass:[NSDictionary class]] ? args[@"vehicle"] : nil;
  if (!vehicleIn) return @{ @"success": @NO, @"error": @"Missing vehicle input." };
  NSArray<NSString *> *keys = @[@"mass_kg", @"front_weight_fraction", @"wheelbase_m", @"track_m",
                                 @"tire_diameter_m", @"drivetrain", @"adjustable_aero", @"power_kw", @"torque_nm"];
  for (NSString *key in keys) {
    id candidate = vehicleIn[key];
    if (![candidate isKindOfClass:[NSNumber class]] || !isfinite([candidate doubleValue])) {
      return @{ @"success": @NO, @"error": [NSString stringWithFormat:@"Missing or non-finite physical input: %@", key] };
    }
  }
  if (args[@"game"] == nil || args[@"game"] == [NSNull null] || ![args[@"game"] isKindOfClass:[NSNumber class]]) {
    return @{ @"success": @NO, @"status": @(ATLAS_RECOMMEND_ERROR), @"error": @"Missing game identifier." };
  }
  if (args[@"discipline"] == nil || args[@"discipline"] == [NSNull null] || ![args[@"discipline"] isKindOfClass:[NSNumber class]]) {
    return @{ @"success": @NO, @"status": @(ATLAS_RECOMMEND_ERROR), @"error": @"Missing discipline identifier." };
  }
  const int game = [args[@"game"] intValue];
  const int discipline = [args[@"discipline"] intValue];
  if (game < 0 || game >= ATLAS_GAME_COUNT) {
    return @{ @"success": @NO, @"status": @(ATLAS_RECOMMEND_ERROR), @"error": @"Unsupported game identifier." };
  }
  if (discipline < 0 || discipline >= ATLAS_DISCIPLINE_COUNT) {
    return @{ @"success": @NO, @"status": @(ATLAS_RECOMMEND_ERROR), @"error": @"Unsupported discipline identifier." };
  }
  atlas_recommend_input in = {};
  in.struct_size = (int)sizeof(in);
  in.game = game;
  in.discipline = discipline;
  in.vehicle.mass_kg = [vehicleIn[@"mass_kg"] doubleValue];
  in.vehicle.front_weight_fraction = [vehicleIn[@"front_weight_fraction"] doubleValue];
  in.vehicle.wheelbase_m = [vehicleIn[@"wheelbase_m"] doubleValue];
  in.vehicle.track_m = [vehicleIn[@"track_m"] doubleValue];
  in.vehicle.tire_diameter_m = [vehicleIn[@"tire_diameter_m"] doubleValue];
  in.vehicle.drivetrain = [vehicleIn[@"drivetrain"] intValue];
  in.vehicle.adjustable_aero = [vehicleIn[@"adjustable_aero"] intValue];
  in.vehicle.power_kw = [vehicleIn[@"power_kw"] doubleValue];
  in.vehicle.torque_nm = [vehicleIn[@"torque_nm"] doubleValue];
  if (args[@"cgHeightM"] != nil && args[@"cgHeightM"] != [NSNull null]) {
    in.has_cg_height = 1;
    in.cg_height_m = [args[@"cgHeightM"] doubleValue];
  }
  if (args[@"tireTempFrontC"] != nil && args[@"tireTempFrontC"] != [NSNull null] &&
      args[@"tireTempRearC"] != nil && args[@"tireTempRearC"] != [NSNull null]) {
    in.has_tire_temps = 1;
    in.tire_temp_front_c = [args[@"tireTempFrontC"] doubleValue];
    in.tire_temp_rear_c = [args[@"tireTempRearC"] doubleValue];
  }
  if (args[@"targetSpeedKph"] != nil && args[@"targetSpeedKph"] != [NSNull null]) {
    in.has_target_speed = 1;
    in.target_speed_kph = [args[@"targetSpeedKph"] doubleValue];
  }
  if (args[@"redlineRpm"] != nil && args[@"redlineRpm"] != [NSNull null]) {
    in.has_redline = 1;
    in.redline_rpm = [args[@"redlineRpm"] doubleValue];
  }
  in.gear_count = args[@"gearCount"] != nil && args[@"gearCount"] != [NSNull null] ? [args[@"gearCount"] intValue] : 0;
  in.upgrade_compatibility = args[@"upgradeCompatibility"] != nil ? [args[@"upgradeCompatibility"] intValue] : 0;
  in.flags = [args[@"requireVerifiedSliders"] boolValue] ? (unsigned int)ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS : 0u;
  NSArray *baselineValues = [args[@"baselineValues"] isKindOfClass:[NSArray class]] ? args[@"baselineValues"] : nil;
  NSArray *baselineHas = [args[@"baselineHasValue"] isKindOfClass:[NSArray class]] ? args[@"baselineHasValue"] : nil;
  if (baselineValues.count == 21 && baselineHas.count == 21) {
    in.has_baseline = 1;
    in.baseline.struct_size = (int)sizeof(in.baseline);
    for (NSUInteger i = 0; i < 21; ++i) {
      in.baseline.values[i] = [baselineValues[i] doubleValue];
      in.baseline.has_value[i] = [baselineHas[i] intValue];
    }
  }
  atlas_recommend_result out = {};
  out.struct_size = (int)sizeof(out);
  char error[512] = {0};
  const int filled = atlas_recommend_tune(&in, &out, error, sizeof(error));
  if (!filled && out.status != ATLAS_RECOMMEND_UNAVAILABLE) {
    return @{
      @"success": @NO,
      @"status": @(out.status == 0 ? ATLAS_RECOMMEND_ERROR : out.status),
      @"error": AtlasCString(error)
    };
  }
  const BOOL usable = (out.status == ATLAS_RECOMMEND_SUCCESS || out.status == ATLAS_RECOMMEND_PARTIAL);
  NSMutableArray *parameters = [NSMutableArray arrayWithCapacity:(NSUInteger)out.parameter_count];
  for (int i = 0; i < out.parameter_count; ++i) {
    const atlas_parameter_result *p = &out.parameters[i];
    [parameters addObject:@{
      @"parameterId": @(p->parameter_id),
      @"currentValue": @(p->current_value),
      @"proposedValue": @(p->proposed_value),
      @"hasCurrent": @(p->has_current),
      @"hasProposed": @(p->has_proposed),
      @"evidence": @(p->evidence),
      @"confidence": @(p->confidence),
      @"availability": @(p->availability),
      @"unit": AtlasCString(p->unit),
      @"explanation": AtlasCString(p->explanation),
      @"expectedEffect": AtlasCString(p->expected_effect),
      @"warning": AtlasCString(p->warning)
    }];
  }
  NSMutableArray *warnings = [NSMutableArray arrayWithCapacity:(NSUInteger)out.warning_count];
  for (int i = 0; i < out.warning_count; ++i) [warnings addObject:AtlasCString(out.warnings[i])];
  NSMutableDictionary *result = [@{
    @"success": @(usable),
    @"engineVersion": AtlasCString(atlas_engine_version()),
    @"status": @(out.status),
    @"rangesVerified": @(out.ranges_verified != 0),
    @"physicalAnalysisComplete": @(out.physical_analysis_complete != 0),
    @"summary": AtlasCString(out.summary),
    @"rejectionReason": AtlasCString(out.rejection_reason),
    @"warnings": warnings,
    @"parameters": parameters
  } mutableCopy];
  if (!usable) {
    const char *message = error[0] ? error : out.rejection_reason;
    result[@"error"] = AtlasCString(message[0] ? message : "Recommendation unavailable.");
  }
  return result;
}

+ (NSDictionary<NSString *, id> *)analyzeGearingForGame:(NSInteger)game
                                                  input:(NSDictionary<NSString *, NSNumber *> *)input {
  if (atlas_engine_abi_version() < 3) {
    return @{ @"success": @NO, @"error": @"Engine ABI v3 is required for gearing analysis." };
  }
  atlas_gearing_input in = {};
  in.struct_size = (int)sizeof(in);
  in.gear_count = [input[@"gear_count"] intValue];
  in.drivetrain = [input[@"drivetrain"] intValue];
  in.reserved = 0;
  in.redline_rpm = [input[@"redline_rpm"] doubleValue];
  in.tire_diameter_m = [input[@"tire_diameter_m"] doubleValue];
  in.target_speed_kph = [input[@"target_speed_kph"] doubleValue];
  in.torque_nm = [input[@"torque_nm"] doubleValue];
  atlas_gearing_analysis out = {};
  out.struct_size = (int)sizeof(out);
  char error[512] = {0};
  if (!atlas_gearing_analyze((int)game, &in, &out, error, sizeof(error))) {
    return @{ @"success": @NO, @"error": AtlasCString(error) };
  }
  NSMutableArray *ratios = [NSMutableArray array];
  NSMutableArray *overall = [NSMutableArray array];
  NSMutableArray *speeds = [NSMutableArray array];
  NSMutableArray *rpms = [NSMutableArray array];
  NSMutableArray *spacing = [NSMutableArray array];
  for (int i = 0; i < out.gear_count; ++i) {
    [ratios addObject:@(out.ratios[i])];
    [overall addObject:@(out.overall[i])];
    [speeds addObject:@(out.speed_at_redline_kph[i])];
    [rpms addObject:@(out.rpm_at_target_speed[i])];
  }
  for (int i = 0; i < out.gear_count - 1; ++i) [spacing addObject:@(out.spacing_ratio[i])];
  return @{
    @"success": @YES,
    @"gearCount": @(out.gear_count),
    @"finalDrive": @(out.final_drive),
    @"predictedTopSpeedKph": @(out.predicted_top_speed_kph),
    @"ratios": ratios,
    @"overall": overall,
    @"speedAtRedlineKph": speeds,
    @"rpmAtTargetSpeed": rpms,
    @"spacingRatio": spacing,
    @"meanSpacing": @(out.mean_spacing),
    @"spacingSpread": @(out.spacing_spread),
    @"tractionWarning": @(out.traction_warning != 0),
    @"powerBandWarning": @(out.power_band_warning != 0),
    @"notes": AtlasCString(out.notes)
  };
}

+ (NSDictionary<NSString *, id> *)engineeringEvalOp:(NSInteger)op
                                             values:(NSArray<NSNumber *> *)values
                                             states:(NSArray<NSNumber *> *)states {
  if (atlas_engine_abi_version() < 4) {
    return @{ @"ok": @NO, @"error": @"Engine ABI v4 is required for engineering evaluation." };
  }
  if (values.count != states.count || values.count > ATLAS_ENG_VALUE_CAP) {
    return @{ @"ok": @NO, @"error": @"Engineering values and provenance states must be the same length." };
  }
  atlas_eng_request in = {};
  in.struct_size = (int)sizeof(in);
  in.op = (int)op;
  in.n_values = (int)values.count;
  for (NSUInteger i = 0; i < values.count; ++i) {
    in.values[i] = values[i].doubleValue;
    in.states[i] = states[i].intValue;
  }
  atlas_eng_result out = {};
  out.struct_size = (int)sizeof(out);
  char error[192] = {0};
  if (!atlas_engineering_eval(&in, &out, error, sizeof(error))) {
    return @{ @"ok": @NO, @"error": AtlasCString(error[0] ? error : out.error) };
  }
  NSMutableArray *numbers = [NSMutableArray array];
  NSMutableArray *present = [NSMutableArray array];
  NSMutableArray *evidence = [NSMutableArray array];
  const int count = out.n_out > ATLAS_ENG_OUT_CAP ? ATLAS_ENG_OUT_CAP : out.n_out;
  for (int i = 0; i < count; ++i) {
    [numbers addObject:@(out.values_out[i])];
    [present addObject:@(out.present[i])];
    [evidence addObject:@(out.evidence[i])];
  }
  return @{
    @"ok": @(out.ok != 0),
    @"classification": @(out.classification),
    @"modelVersion": AtlasCString(out.model_version),
    @"explanation": AtlasCString(out.explanation),
    @"limitations": AtlasCString(out.limitations),
    @"error": AtlasCString(out.error),
    @"values": numbers,
    @"present": present,
    @"evidence": evidence
  };
}

@end
