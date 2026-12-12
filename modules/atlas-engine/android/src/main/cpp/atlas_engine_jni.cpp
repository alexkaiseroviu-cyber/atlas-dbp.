#include <jni.h>
#include "atlas_engine.h"
#include <array>
#include <exception>
#include <iomanip>
#include <locale>
#include <sstream>
#include <string>

namespace {
std::string quote(const char* raw) {
  std::string out = "\"";
  if (raw) for (const unsigned char c : std::string(raw)) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default: if (c < 0x20) { std::ostringstream hex; hex << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c); out += hex.str(); }
               else out += static_cast<char>(c);
    }
  }
  out += '"';
  return out;
}
std::string number(double value) {
  std::ostringstream out;
  out.imbue(std::locale::classic());
  out << std::setprecision(17) << value;
  return out.str();
}
jstring jstr(JNIEnv* env, const std::string& value) {
  return env->NewStringUTF(value.c_str());
}
jstring failure(JNIEnv* env, const char* message) {
  return jstr(env, std::string("{\"available\":false,\"error\":") + quote(message) + "}");
}
jstring JNICALL capabilities(JNIEnv* env, jclass, jint game) {
  try {
    if (atlas_engine_abi_version() < ATLAS_ENGINE_ABI_VERSION) return failure(env, "Engine ABI v2 is required.");
    atlas_adapter_info info{};
    info.struct_size = static_cast<int>(sizeof(info));
    info.game = game;
    char error[512] = {};
    if (!atlas_adapter_get_info(game, &info, error, sizeof(error))) return failure(env, error);
    std::ostringstream features;
    features << '{';
    bool firstFeature = true;
    for (int i = 0; i < ATLAS_FEATURE_COUNT; ++i) {
      const char* name = atlas_feature_name(i);
      if (!name) continue;
      if (!firstFeature) features << ',';
      firstFeature = false;
      features << quote(name) << ':' << ((info.feature_mask & (1u << static_cast<unsigned int>(i))) ? "true" : "false");
    }
    features << '}';
    std::ostringstream rangeEvidence, rangeMinimum, rangeMaximum;
    rangeEvidence << '['; rangeMinimum << '['; rangeMaximum << '[';
    for (int i = 0; i < ATLAS_RANGE_COUNT; ++i) {
      if (i) { rangeEvidence << ','; rangeMinimum << ','; rangeMaximum << ','; }
      rangeEvidence << info.range_evidence[i];
      rangeMinimum << number(info.range_min[i]);
      rangeMaximum << number(info.range_max[i]);
    }
    rangeEvidence << ']'; rangeMinimum << ']'; rangeMaximum << ']';
    std::ostringstream json;
    json << "{\"available\":true,\"engineVersion\":" << quote(atlas_engine_version())
         << ",\"abiVersion\":" << atlas_engine_abi_version() << ",\"game\":" << quote(atlas_game_name(game))
         << ",\"featureMask\":" << info.feature_mask << ",\"features\":" << features.str()
         << ",\"rangesVerified\":" << (info.ranges_verified ? "true" : "false")
         << ",\"catalogEvidence\":" << info.catalog_evidence << ",\"catalogCount\":" << atlas_engine_catalog_count()
         << ",\"rangeEvidence\":" << rangeEvidence.str() << ",\"rangeMinimum\":" << rangeMinimum.str()
         << ",\"rangeMaximum\":" << rangeMaximum.str() << '}';
    return jstr(env, json.str());
  } catch (const std::exception& e) { return failure(env, e.what()); }
  catch (...) { return failure(env, "Unexpected native engine bridge failure."); }
}
jstring JNICALL compose(JNIEnv* env, jclass, jint game, jdoubleArray values, jint flags) {
  try {
    if (atlas_engine_abi_version() < ATLAS_ENGINE_ABI_VERSION) return failure(env, "Engine ABI v2 is required.");
    if (!values || env->GetArrayLength(values) != 9) return failure(env, "Expected exactly nine physical vehicle inputs.");
    std::array<jdouble, 9> v{};
    env->GetDoubleArrayRegion(values, 0, 9, v.data());
    if (env->ExceptionCheck()) { env->ExceptionClear(); return failure(env, "Could not read physical inputs."); }
    atlas_phase2_vehicle_input input{};
    input.mass_kg = v[0]; input.front_weight_fraction = v[1]; input.wheelbase_m = v[2];
    input.track_m = v[3]; input.tire_diameter_m = v[4]; input.drivetrain = static_cast<int>(v[5]);
    input.adjustable_aero = static_cast<int>(v[6]); input.power_kw = v[7]; input.torque_nm = v[8];
    atlas_phase2_tune tune{};
    char notes[4096] = {}; char error[512] = {};
    const unsigned int composeFlags = flags == 1 ? static_cast<unsigned int>(ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES) : 0u;
    const int ok = atlas_compose_grip_street(game, composeFlags, &input, &tune, notes, sizeof(notes), error, sizeof(error));
    if (!ok) return jstr(env, std::string("{\"success\":false,\"error\":") + quote(error) + "}");
    std::ostringstream out;
    out << "{\"success\":true,\"engineVersion\":" << quote(atlas_engine_version())
        << ",\"rangeEvidenceStatus\":" << quote(atlas_phase2_range_evidence_status())
        << ",\"notes\":" << quote(notes) << ",\"values\":{";
    const std::array<const char*, 21> names = {"spring_front","spring_rear","ride_front","ride_rear","bump_front","bump_rear","rebound_front","rebound_rear","arb_front","arb_rear","camber_front","camber_rear","toe_front","toe_rear","caster","pressure_front","pressure_rear","diff_accel","diff_decel","brake_balance","brake_pressure"};
    const std::array<double, 21> data = {tune.spring_front,tune.spring_rear,tune.ride_front,tune.ride_rear,tune.bump_front,tune.bump_rear,tune.rebound_front,tune.rebound_rear,tune.arb_front,tune.arb_rear,tune.camber_front,tune.camber_rear,tune.toe_front,tune.toe_rear,tune.caster,tune.pressure_front,tune.pressure_rear,tune.diff_accel,tune.diff_decel,tune.brake_balance,tune.brake_pressure};
    for (std::size_t i = 0; i < names.size(); ++i) { if (i) out << ','; out << quote(names[i]) << ':' << number(data[i]); }
    out << ",\"adjusted_count\":" << tune.adjusted_count << "}}";
    return jstr(env, out.str());
  } catch (const std::exception& e) { return failure(env, e.what()); }
  catch (...) { return failure(env, "Unexpected native engine bridge failure."); }
}
jstring JNICALL recommend(JNIEnv* env, jclass, jint game, jint discipline, jdoubleArray vehicle,
                          jint hasCg, jdouble cgHeight, jint hasTemps, jdouble tempFront, jdouble tempRear,
                          jint hasSpeed, jdouble targetSpeed, jint hasRedline, jdouble redline,
                          jint gearCount, jint upgradeCompatibility, jint flags,
                          jint hasBaseline, jdoubleArray baselineValues, jintArray baselineHasValue) {
  try {
    if (atlas_engine_abi_version() < 3) return jstr(env, "{\"success\":false,\"error\":\"Engine ABI v3 is required for tuning intelligence.\"}");
    if (!vehicle || env->GetArrayLength(vehicle) != 9) return jstr(env, "{\"success\":false,\"error\":\"Expected exactly nine physical vehicle inputs.\"}");
    std::array<jdouble, 9> v{};
    env->GetDoubleArrayRegion(vehicle, 0, 9, v.data());
    if (env->ExceptionCheck()) { env->ExceptionClear(); return jstr(env, "{\"success\":false,\"error\":\"Could not read physical inputs.\"}"); }
    atlas_recommend_input in{};
    in.struct_size = static_cast<int>(sizeof(in));
    in.game = game;
    in.discipline = discipline;
    in.vehicle.mass_kg = v[0]; in.vehicle.front_weight_fraction = v[1]; in.vehicle.wheelbase_m = v[2];
    in.vehicle.track_m = v[3]; in.vehicle.tire_diameter_m = v[4]; in.vehicle.drivetrain = static_cast<int>(v[5]);
    in.vehicle.adjustable_aero = static_cast<int>(v[6]); in.vehicle.power_kw = v[7]; in.vehicle.torque_nm = v[8];
    in.has_cg_height = hasCg ? 1 : 0; in.cg_height_m = cgHeight;
    in.has_tire_temps = hasTemps ? 1 : 0; in.tire_temp_front_c = tempFront; in.tire_temp_rear_c = tempRear;
    in.has_target_speed = hasSpeed ? 1 : 0; in.target_speed_kph = targetSpeed;
    in.has_redline = hasRedline ? 1 : 0; in.redline_rpm = redline;
    in.gear_count = gearCount;
    in.upgrade_compatibility = upgradeCompatibility;
    in.flags = flags ? static_cast<unsigned int>(ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS) : 0u;
    if (hasBaseline) {
      if (!baselineValues || !baselineHasValue || env->GetArrayLength(baselineValues) != 21 || env->GetArrayLength(baselineHasValue) != 21) {
        return jstr(env, "{\"success\":false,\"error\":\"Baseline must provide 21 values and flags.\"}");
      }
      in.has_baseline = 1;
      in.baseline.struct_size = static_cast<int>(sizeof(in.baseline));
      std::array<jdouble, 21> bv{};
      env->GetDoubleArrayRegion(baselineValues, 0, 21, bv.data());
      jint hv[21] = {};
      env->GetIntArrayRegion(baselineHasValue, 0, 21, hv);
      for (int i = 0; i < 21; ++i) { in.baseline.values[i] = bv[static_cast<std::size_t>(i)]; in.baseline.has_value[i] = hv[i]; }
    }
    atlas_recommend_result out{};
    out.struct_size = static_cast<int>(sizeof(out));
    char error[512] = {};
    const int filled = atlas_recommend_tune(&in, &out, error, sizeof(error));
    if (!filled && out.status != ATLAS_RECOMMEND_UNAVAILABLE) {
      const int status = out.status == 0 ? ATLAS_RECOMMEND_ERROR : out.status;
      return jstr(env, std::string("{\"success\":false,\"status\":") + std::to_string(status)
                        + ",\"error\":" + quote(error) + "}");
    }
    const bool usable = (out.status == ATLAS_RECOMMEND_SUCCESS || out.status == ATLAS_RECOMMEND_PARTIAL);
    std::ostringstream json;
    json << "{\"success\":" << (usable ? "true" : "false")
         << ",\"engineVersion\":" << quote(atlas_engine_version())
         << ",\"status\":" << out.status
         << ",\"rangesVerified\":" << (out.ranges_verified ? "true" : "false")
         << ",\"physicalAnalysisComplete\":" << (out.physical_analysis_complete ? "true" : "false")
         << ",\"summary\":" << quote(out.summary)
         << ",\"rejectionReason\":" << quote(out.rejection_reason)
         << ",\"warnings\":[";
    for (int i = 0; i < out.warning_count; ++i) { if (i) json << ','; json << quote(out.warnings[i]); }
    json << "],\"parameters\":[";
    for (int i = 0; i < out.parameter_count; ++i) {
      const atlas_parameter_result& p = out.parameters[i];
      if (i) json << ',';
      json << "{\"parameterId\":" << p.parameter_id
           << ",\"currentValue\":" << number(p.current_value)
           << ",\"proposedValue\":" << number(p.proposed_value)
           << ",\"hasCurrent\":" << p.has_current
           << ",\"hasProposed\":" << p.has_proposed
           << ",\"evidence\":" << p.evidence
           << ",\"confidence\":" << p.confidence
           << ",\"availability\":" << p.availability
           << ",\"unit\":" << quote(p.unit)
           << ",\"explanation\":" << quote(p.explanation)
           << ",\"expectedEffect\":" << quote(p.expected_effect)
           << ",\"warning\":" << quote(p.warning) << '}';
    }
    json << "]";
    if (!usable) {
      const char* message = error[0] ? error : (out.rejection_reason[0] ? out.rejection_reason : "Recommendation unavailable.");
      json << ",\"error\":" << quote(message);
    }
    json << "}";
    return jstr(env, json.str());
  } catch (const std::exception& e) { return jstr(env, std::string("{\"success\":false,\"error\":") + quote(e.what()) + "}"); }
  catch (...) { return jstr(env, "{\"success\":false,\"error\":\"Unexpected native recommendation failure.\"}"); }
}

jstring JNICALL analyze_gearing(JNIEnv* env, jclass, jint game, jdoubleArray values) {
  try {
    if (atlas_engine_abi_version() < 3) return jstr(env, "{\"success\":false,\"error\":\"Engine ABI v3 is required for gearing analysis.\"}");
    if (!values || env->GetArrayLength(values) != 6) return jstr(env, "{\"success\":false,\"error\":\"Expected six gearing inputs.\"}");
    std::array<jdouble, 6> v{};
    env->GetDoubleArrayRegion(values, 0, 6, v.data());
    if (env->ExceptionCheck()) { env->ExceptionClear(); return jstr(env, "{\"success\":false,\"error\":\"Could not read gearing inputs.\"}"); }
    atlas_gearing_input in{};
    in.struct_size = static_cast<int>(sizeof(in));
    in.gear_count = static_cast<int>(v[0]);
    in.drivetrain = static_cast<int>(v[1]);
    in.reserved = 0;
    in.redline_rpm = v[2];
    in.tire_diameter_m = v[3];
    in.target_speed_kph = v[4];
    in.torque_nm = v[5];
    atlas_gearing_analysis out{};
    out.struct_size = static_cast<int>(sizeof(out));
    char error[512] = {};
    if (!atlas_gearing_analyze(game, &in, &out, error, sizeof(error))) {
      return jstr(env, std::string("{\"success\":false,\"error\":") + quote(error) + "}");
    }
    std::ostringstream json;
    json << "{\"success\":true,\"gearCount\":" << out.gear_count
         << ",\"finalDrive\":" << number(out.final_drive)
         << ",\"predictedTopSpeedKph\":" << number(out.predicted_top_speed_kph)
         << ",\"meanSpacing\":" << number(out.mean_spacing)
         << ",\"spacingSpread\":" << number(out.spacing_spread)
         << ",\"tractionWarning\":" << (out.traction_warning ? "true" : "false")
         << ",\"powerBandWarning\":" << (out.power_band_warning ? "true" : "false")
         << ",\"notes\":" << quote(out.notes)
         << ",\"ratios\":[";
    for (int i = 0; i < out.gear_count; ++i) { if (i) json << ','; json << number(out.ratios[i]); }
    json << "],\"overall\":[";
    for (int i = 0; i < out.gear_count; ++i) { if (i) json << ','; json << number(out.overall[i]); }
    json << "],\"speedAtRedlineKph\":[";
    for (int i = 0; i < out.gear_count; ++i) { if (i) json << ','; json << number(out.speed_at_redline_kph[i]); }
    json << "],\"rpmAtTargetSpeed\":[";
    for (int i = 0; i < out.gear_count; ++i) { if (i) json << ','; json << number(out.rpm_at_target_speed[i]); }
    json << "],\"spacingRatio\":[";
    for (int i = 0; i < out.gear_count - 1; ++i) { if (i) json << ','; json << number(out.spacing_ratio[i]); }
    json << "]}";
    return jstr(env, json.str());
  } catch (const std::exception& e) { return jstr(env, std::string("{\"success\":false,\"error\":") + quote(e.what()) + "}"); }
  catch (...) { return jstr(env, "{\"success\":false,\"error\":\"Unexpected native gearing analysis failure.\"}"); }
}

jstring JNICALL engineering_eval(JNIEnv* env, jclass, jint op, jdoubleArray values, jintArray states) {
  try {
    if (atlas_engine_abi_version() < 4) return jstr(env, "{\"ok\":false,\"error\":\"Engine ABI v4 is required for engineering evaluation.\"}");
    if (!values || !states || env->GetArrayLength(values) != env->GetArrayLength(states) || env->GetArrayLength(values) > ATLAS_ENG_VALUE_CAP) {
      return jstr(env, "{\"ok\":false,\"error\":\"Engineering values and provenance states must be the same length.\"}");
    }
    const jsize n = env->GetArrayLength(values);
    atlas_eng_request in{};
    in.struct_size = static_cast<int>(sizeof(in));
    in.op = op;
    in.n_values = n;
    if (n > 0) {
      env->GetDoubleArrayRegion(values, 0, n, in.values);
      env->GetIntArrayRegion(states, 0, n, in.states);
    }
    if (env->ExceptionCheck()) { env->ExceptionClear(); return jstr(env, "{\"ok\":false,\"error\":\"Could not read engineering inputs.\"}"); }
    atlas_eng_result out{};
    out.struct_size = static_cast<int>(sizeof(out));
    char error[192] = {};
    if (!atlas_engineering_eval(&in, &out, error, sizeof(error))) {
      return jstr(env, std::string("{\"ok\":false,\"error\":") + quote(error[0] ? error : out.error) + "}");
    }
    std::ostringstream json;
    json << "{\"ok\":" << (out.ok ? "true" : "false")
         << ",\"classification\":" << out.classification
         << ",\"modelVersion\":" << quote(out.model_version)
         << ",\"explanation\":" << quote(out.explanation)
         << ",\"limitations\":" << quote(out.limitations)
         << ",\"error\":" << quote(out.error)
         << ",\"values\":[";
    const int count = out.n_out > ATLAS_ENG_OUT_CAP ? ATLAS_ENG_OUT_CAP : out.n_out;
    for (int i = 0; i < count; ++i) { if (i) json << ','; json << number(out.values_out[i]); }
    json << "],\"present\":[";
    for (int i = 0; i < count; ++i) { if (i) json << ','; json << out.present[i]; }
    json << "],\"evidence\":[";
    for (int i = 0; i < count; ++i) { if (i) json << ','; json << out.evidence[i]; }
    json << "]}";
    return jstr(env, json.str());
  } catch (const std::exception& e) { return jstr(env, std::string("{\"ok\":false,\"error\":") + quote(e.what()) + "}"); }
  catch (...) { return jstr(env, "{\"ok\":false,\"error\":\"Unexpected native engineering evaluation failure.\"}"); }
}

const JNINativeMethod methods[] = {
  {const_cast<char*>("nativeCapabilities"), const_cast<char*>("(I)Ljava/lang/String;"), reinterpret_cast<void*>(capabilities)},
  {const_cast<char*>("nativeComposeGripStreet"), const_cast<char*>("(I[DI)Ljava/lang/String;"), reinterpret_cast<void*>(compose)},
  {const_cast<char*>("nativeRecommendTune"), const_cast<char*>("(II[DIDIDDIDIDIIII[D[I)Ljava/lang/String;"), reinterpret_cast<void*>(recommend)},
  {const_cast<char*>("nativeAnalyzeGearing"), const_cast<char*>("(I[D)Ljava/lang/String;"), reinterpret_cast<void*>(analyze_gearing)},
  {const_cast<char*>("nativeEngineeringEval"), const_cast<char*>("(I[D[I)Ljava/lang/String;"), reinterpret_cast<void*>(engineering_eval)}
};
} // namespace

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  JNIEnv* env = nullptr;
  if (vm->GetEnv(reinterpret_cast<void**>(&env), JNI_VERSION_1_6) != JNI_OK || !env) return JNI_ERR;
  jclass cls = env->FindClass("com/bespokeperformance/atlasdbp/engine/AtlasEngineNative");
  if (!cls) return JNI_ERR;
  if (env->RegisterNatives(cls, methods, static_cast<jint>(sizeof(methods) / sizeof(methods[0]))) != JNI_OK) return JNI_ERR;
  return JNI_VERSION_1_6;
}
