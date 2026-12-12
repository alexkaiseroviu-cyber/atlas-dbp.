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
const JNINativeMethod methods[] = {
  {const_cast<char*>("nativeCapabilities"), const_cast<char*>("(I)Ljava/lang/String;"), reinterpret_cast<void*>(capabilities)},
  {const_cast<char*>("nativeComposeGripStreet"), const_cast<char*>("(I[DI)Ljava/lang/String;"), reinterpret_cast<void*>(compose)}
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
