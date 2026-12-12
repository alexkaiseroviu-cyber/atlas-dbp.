#include "atlas_engine.h"
#include "m3_catalog_store/catalog.hpp"
#include "adapter.hpp"
#include "phase2.hpp"
#include "phase3.hpp"
#include "serializer.hpp"
#include "dynamics.hpp"
#include "disciplines.hpp"
#include "domains.hpp"
#include "recommend.hpp"
#include <algorithm>
#include <cstring>
#include <memory>
#include <new>
#include <string>
#include <vector>

namespace {
constexpr const char* kVersion = "0.8.0-tuning-intelligence-abi3";

namespace ad = atlas::adapters;
namespace p2 = atlas::phase2;
namespace tun = atlas::tuning;

static_assert(ATLAS_GAME_COUNT == ad::kGameCount, "C and C++ game enumerations must agree");
static_assert(ATLAS_FEATURE_COUNT == static_cast<int>(ad::Feature::Count), "C and C++ feature enumerations must agree");
static_assert(ATLAS_RANGE_COUNT == ad::kRangeFieldCount, "C and C++ range enumerations must agree");
static_assert(ATLAS_SHARE_TEXT_FIELD_BYTES == 257, "metadata fields hold 256 bytes plus NUL");

// Always NUL-terminates when size > 0 and never writes outside [dst, dst + size).
void copy_error(char* dst, std::size_t size, const char* message) noexcept {
  if (dst == nullptr || size == 0) return;
  std::size_t i = 0;
  if (message != nullptr) {
    for (; i + 1 < size && message[i] != '\0'; ++i) dst[i] = message[i];
  }
  dst[i] = '\0';
}

bool to_drivetrain(int value, p2::Drivetrain& out) noexcept {
  switch (value) {
    case 0: out = p2::Drivetrain::FWD; return true;
    case 1: out = p2::Drivetrain::RWD; return true;
    case 2: out = p2::Drivetrain::AWD; return true;
    default: return false;
  }
}
bool to_vehicle(const atlas_phase2_vehicle_input& in, p2::VehicleInput& v, std::string& error) {
  p2::Drivetrain drivetrain;
  if (!to_drivetrain(in.drivetrain, drivetrain)) { error = "invalid vehicle input: drivetrain"; return false; }
  v = p2::VehicleInput{in.mass_kg, in.front_weight_fraction, in.wheelbase_m, in.track_m, in.tire_diameter_m, drivetrain, in.adjustable_aero != 0, in.power_kw, in.torque_nm};
  return true;
}
void to_c_tune(const p2::Tune& t, atlas_phase2_tune& r) {
  r = atlas_phase2_tune{};
#define COPY(x) r.x = t.x
  COPY(spring_front);COPY(spring_rear);COPY(ride_front);COPY(ride_rear);COPY(bump_front);COPY(bump_rear);COPY(rebound_front);COPY(rebound_rear);COPY(arb_front);COPY(arb_rear);COPY(camber_front);COPY(camber_rear);COPY(toe_front);COPY(toe_rear);COPY(caster);COPY(pressure_front);COPY(pressure_rear);COPY(diff_accel);COPY(diff_decel);COPY(brake_balance);COPY(brake_pressure);
#undef COPY
  r.adjusted_count = static_cast<int>(t.notes.size());
}
// The 21 tune values in AT1 / atlas_phase2_tune order.
void get_values(const p2::Tune& t, double v[21]) {
  const double all[21] = {t.spring_front, t.spring_rear, t.ride_front, t.ride_rear, t.bump_front, t.bump_rear, t.rebound_front, t.rebound_rear, t.arb_front, t.arb_rear, t.camber_front, t.camber_rear, t.toe_front, t.toe_rear, t.caster, t.pressure_front, t.pressure_rear, t.diff_accel, t.diff_decel, t.brake_balance, t.brake_pressure};
  std::memcpy(v, all, sizeof all);
}
void set_values(p2::Tune& t, const double v[21]) {
  double* all[21] = {&t.spring_front, &t.spring_rear, &t.ride_front, &t.ride_rear, &t.bump_front, &t.bump_rear, &t.rebound_front, &t.rebound_rear, &t.arb_front, &t.arb_rear, &t.camber_front, &t.camber_rear, &t.toe_front, &t.toe_rear, &t.caster, &t.pressure_front, &t.pressure_rear, &t.diff_accel, &t.diff_decel, &t.brake_balance, &t.brake_pressure};
  for (int i = 0; i < 21; ++i) *all[i] = v[i];
}

// ---- version-2 struct_size handling -----------------------------------------------------------------
// Output structs: the caller's struct_size bounds what is written (it must cover at least struct_size and the
// first field). Returns false (with a message) when it is not usable.
template <class T>
bool output_extent(const T* out, std::size_t& n, int& caller_size, char* error, std::size_t error_size) noexcept {
  caller_size = out->struct_size;
  if (caller_size < 8) { copy_error(error, error_size, "invalid struct_size: output struct_size must be set to sizeof the struct"); return false; }
  n = std::min<std::size_t>(static_cast<std::size_t>(caller_size), sizeof(T));
  return true;
}
template <class T>
void store_output(T* out, T& local, std::size_t n, int caller_size) noexcept {
  local.struct_size = caller_size;
  std::memcpy(out, &local, n);
}
template <class T>
void zero_output(T* out, std::size_t n, int caller_size) noexcept {
  std::memset(out, 0, n);
  out->struct_size = caller_size;
}
bool text_field(const char (&field)[ATLAS_SHARE_TEXT_FIELD_BYTES], const char* name, std::string& dst, std::string& error) {
  const void* end = std::memchr(field, '\0', sizeof field);
  if (end == nullptr) { error = std::string(name) + " is not NUL-terminated"; return false; }
  dst.assign(field, static_cast<const char*>(end));
  return true;
}
void put_text(char (&field)[ATLAS_SHARE_TEXT_FIELD_BYTES], const std::string& s) noexcept {
  const std::size_t n = std::min<std::size_t>(s.size(), ATLAS_SHARE_TEXT_FIELD_BYTES - 1);
  std::memcpy(field, s.data(), n); field[n] = '\0';
}
}  // namespace

struct atlas_share_decoded { std::vector<std::string> notes; };

// ======================= version 1 =========================================================================
extern "C" const char* atlas_engine_version(void) { return kVersion; }
extern "C" int atlas_engine_abi_version(void) { return ATLAS_ENGINE_ABI_VERSION; }
extern "C" const char* atlas_phase2_range_evidence_status(void) { return p2::kRangeEvidenceStatus; }

extern "C" int atlas_engine_catalog_count(void) {
  try {
    atlas::m3::Catalog c; std::string e;
    return atlas::m3::load_embedded(c, e) ? static_cast<int>(c.vehicles.size()) : -1;
  } catch (...) {
    return -1;
  }
}

extern "C" int atlas_phase2_compose_grip_street(const atlas_phase2_vehicle_input* in, atlas_phase2_tune* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (out != nullptr) std::memset(out, 0, sizeof(*out));
  if (in == nullptr || out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  try {
    p2::VehicleInput v; std::string e;
    if (!to_vehicle(*in, v, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    p2::Tune t;
    if (!p2::compose_grip_street(v, p2::fh5_grip_street_ranges(), t, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_phase2_tune r; to_c_tune(t, r);
    *out = r;
    return 1;
  } catch (const std::bad_alloc&) {
    std::memset(out, 0, sizeof(*out)); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    std::memset(out, 0, sizeof(*out)); copy_error(error, error_size, "internal error"); return 0;
  }
}

// ======================= version 2 =========================================================================
extern "C" int atlas_game_count(void) { return ad::game_count(); }
extern "C" const char* atlas_game_name(int game) { return ad::game_name(static_cast<ad::GameId>(game)); }
extern "C" const char* atlas_feature_name(int feature) {
  if (feature < 0 || feature >= ATLAS_FEATURE_COUNT) return nullptr;
  return ad::feature_name(static_cast<ad::Feature>(feature));
}
extern "C" const char* atlas_evidence_name(int evidence) {
  if (evidence >= ATLAS_EVIDENCE_MISSING && evidence <= ATLAS_EVIDENCE_VERIFIED) {
    return ad::evidence_name(static_cast<ad::Evidence>(evidence));
  }
  // ABI v3 extensions (additive; v1/v2 callers never request these values).
  if (evidence == ATLAS_EVIDENCE_USER_ENTERED) return "user_entered";
  if (evidence == ATLAS_EVIDENCE_UNVERIFIED) return "unverified";
  if (evidence == ATLAS_EVIDENCE_UNSUPPORTED) return "unsupported";
  return nullptr;
}
extern "C" const char* atlas_range_field_name(int field) {
  if (field < 0 || field >= ATLAS_RANGE_COUNT) return nullptr;
  return ad::range_field_name(static_cast<ad::RangeField>(field));
}

extern "C" int atlas_adapter_get_info(int game, atlas_adapter_info* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (!output_extent(out, n, caller_size, error, error_size)) return 0;
  try {
    ad::GameAdapter a; std::string e;
    if (!ad::make_adapter(static_cast<ad::GameId>(game), a, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_adapter_info r; std::memset(&r, 0, sizeof r);
    r.game = game;
    const char* name = ad::game_name(a.id);
    std::strncpy(r.game_name, name, sizeof r.game_name - 1);
    r.ranges_verified = a.ranges_verified ? 1 : 0;
    r.feature_mask = a.feature_mask;
    for (int i = 0; i < ATLAS_RANGE_COUNT; ++i) {
      r.range_evidence[i] = static_cast<int>(a.range_evidence.field[i]);
      ad::range_limits(a.grip_street_ranges, static_cast<ad::RangeField>(i), r.range_min[i], r.range_max[i]);
    }
    r.catalog_evidence = static_cast<int>(a.catalog_evidence);
    store_output(out, r, n, caller_size);
    return 1;
  } catch (const std::bad_alloc&) {
    copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_compose_grip_street(int game, unsigned int flags, const atlas_phase2_vehicle_input* in, atlas_phase2_tune* out,
                                         char* notes, std::size_t notes_size, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  copy_error(notes, notes_size, "");
  if (out != nullptr) std::memset(out, 0, sizeof(*out));
  if (in == nullptr || out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  try {
    if ((flags & ~static_cast<unsigned int>(ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES)) != 0u) { copy_error(error, error_size, "unsupported flags"); return 0; }
    ad::GameAdapter a; std::string e;
    if (!ad::make_adapter(static_cast<ad::GameId>(game), a, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    p2::VehicleInput v;
    if (!to_vehicle(*in, v, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    ad::ComposeOptions options; options.require_verified_ranges = (flags & ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES) != 0u;
    p2::Tune t;
    if (!ad::compose(a, v, options, t, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_phase2_tune r; to_c_tune(t, r);
    std::string joined;
    for (std::size_t i = 0; i < t.notes.size(); ++i) { if (i != 0) joined += '\n'; joined += t.notes[i]; }
    copy_error(notes, notes_size, joined.c_str());
    *out = r;
    return 1;
  } catch (const std::bad_alloc&) {
    std::memset(out, 0, sizeof(*out)); copy_error(notes, notes_size, ""); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    std::memset(out, 0, sizeof(*out)); copy_error(notes, notes_size, ""); copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_gearing_solve(int game, const atlas_gearing_input* in, atlas_gearing_output* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (in == nullptr || out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (!output_extent(out, n, caller_size, error, error_size)) return 0;
  zero_output(out, n, caller_size);
  try {
    if (in->struct_size < static_cast<int>(sizeof(atlas_gearing_input))) { copy_error(error, error_size, "invalid struct_size: input struct is smaller than atlas_gearing_input"); return 0; }
    if (in->reserved != 0) { copy_error(error, error_size, "reserved field must be zero"); return 0; }
    ad::GameAdapter a; std::string e;
    if (!ad::make_adapter(static_cast<ad::GameId>(game), a, e) || !ad::require_feature(a, ad::Feature::Gearing, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    p2::Drivetrain drivetrain;
    if (!to_drivetrain(in->drivetrain, drivetrain)) { copy_error(error, error_size, "invalid gearing input: drivetrain"); return 0; }
    atlas::phase3::GearingOutput g{};
    if (!atlas::phase3::solve_gearing({in->redline_rpm, in->tire_diameter_m, in->gear_count, in->target_speed_kph, in->torque_nm, drivetrain}, g, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_gearing_output r; std::memset(&r, 0, sizeof r);
    r.gear_count = g.gear_count; r.final_drive = g.final_drive; r.predicted_top_speed_kph = g.predicted_top_speed_kph;
    for (int i = 0; i < g.gear_count && i < 8; ++i) r.ratios[i] = g.ratios[i];
    store_output(out, r, n, caller_size);
    return 1;
  } catch (const std::bad_alloc&) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_aero_solve(int game, const atlas_phase2_vehicle_input* in, double target_speed_kph, atlas_aero_output* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (in == nullptr || out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (!output_extent(out, n, caller_size, error, error_size)) return 0;
  zero_output(out, n, caller_size);
  try {
    ad::GameAdapter a; std::string e;
    if (!ad::make_adapter(static_cast<ad::GameId>(game), a, e) || !ad::require_feature(a, ad::Feature::Aero, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    p2::VehicleInput v;
    if (!to_vehicle(*in, v, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas::phase3::AeroOutput g{};
    if (!atlas::phase3::solve_aero(v, target_speed_kph, g, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_aero_output r; std::memset(&r, 0, sizeof r);
    r.active = g.active ? 1 : 0; r.front_downforce_n = g.front_downforce_n; r.rear_downforce_n = g.rear_downforce_n;
    store_output(out, r, n, caller_size);
    return 1;
  } catch (const std::bad_alloc&) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_share_encode(const atlas_share_header* h, const char* const* notes, const std::size_t* note_lens,
                                  char* out, std::size_t out_size, std::size_t* needed, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (needed != nullptr) *needed = 0;
  if (h == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  try {
    if (h->struct_size < static_cast<int>(sizeof(atlas_share_header))) { copy_error(error, error_size, "invalid struct_size: smaller than atlas_share_header"); return 0; }
    for (char c : h->reserved) if (c != 0) { copy_error(error, error_size, "reserved field must be zero"); return 0; }
    if (h->note_count < 0 || h->note_count > ATLAS_SHARE_MAX_NOTES) { copy_error(error, error_size, "invalid note_count"); return 0; }
    if (h->note_count > 0 && (notes == nullptr || note_lens == nullptr)) { copy_error(error, error_size, "notes and note_lens are required when note_count > 0"); return 0; }
    atlas::serializer::ShareTune s; std::string e;
    if (!text_field(h->game, "game", s.game, e) || !text_field(h->car_id, "car_id", s.car_id, e) ||
        !text_field(h->engine_version, "engine_version", s.engine_version, e) || !text_field(h->catalog_version, "catalog_version", s.catalog_version, e)) {
      copy_error(error, error_size, e.c_str()); return 0;
    }
    set_values(s.tune, h->values);
    for (int i = 0; i < h->note_count; ++i) {
      const std::size_t len = note_lens[i];
      if (len > ATLAS_SHARE_MAX_NOTE_BYTES) { copy_error(error, error_size, "share note exceeds size limit"); return 0; }
      if (len > 0 && notes[i] == nullptr) { copy_error(error, error_size, "note pointer is NULL"); return 0; }
      s.tune.notes.emplace_back(len > 0 ? notes[i] : "", len);
    }
    std::string text;
    if (!atlas::serializer::encode(s, text, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    if (needed != nullptr) *needed = text.size();
    if (out == nullptr || out_size <= text.size()) {
      copy_error(error, error_size, ("output buffer too small: " + std::to_string(text.size()) + " bytes plus NUL required").c_str());
      return 0;
    }
    std::memcpy(out, text.data(), text.size()); out[text.size()] = '\0';
    return 1;
  } catch (const std::bad_alloc&) {
    copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_share_decode(const char* text, std::size_t length, atlas_share_decoded** out_handle, atlas_share_header* header, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (out_handle != nullptr) *out_handle = nullptr;
  if (out_handle == nullptr || text == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (header != nullptr && !output_extent(header, n, caller_size, error, error_size)) return 0;
  try {
    atlas::serializer::ShareTune s; std::string e;
    if (!atlas::serializer::decode(std::string(text, length), s, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    std::unique_ptr<atlas_share_decoded> handle(new atlas_share_decoded());
    handle->notes = std::move(s.tune.notes);
    if (header != nullptr) {
      atlas_share_header r; std::memset(&r, 0, sizeof r);
      r.note_count = static_cast<int>(handle->notes.size());
      put_text(r.game, s.game); put_text(r.car_id, s.car_id); put_text(r.engine_version, s.engine_version); put_text(r.catalog_version, s.catalog_version);
      get_values(s.tune, r.values);
      store_output(header, r, n, caller_size);
    }
    *out_handle = handle.release();
    return 1;
  } catch (const std::bad_alloc&) {
    copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_share_decoded_note(const atlas_share_decoded* handle, int index, char* buf, std::size_t buf_size, std::size_t* length) {
  if (handle == nullptr || index < 0 || static_cast<std::size_t>(index) >= handle->notes.size()) return 0;
  const std::string& note = handle->notes[static_cast<std::size_t>(index)];
  if (length != nullptr) *length = note.size();
  if (buf != nullptr && buf_size > 0) std::memcpy(buf, note.data(), std::min(buf_size, note.size()));
  return 1;
}

extern "C" void atlas_share_decoded_free(atlas_share_decoded* handle) { delete handle; }

// ======================= version 3 =========================================================================
namespace {
void put_text_limited(char* dst, std::size_t n, const std::string& s) noexcept {
  if (dst == nullptr || n == 0) return;
  const std::size_t copy = std::min(s.size(), n - 1);
  std::memcpy(dst, s.data(), copy);
  dst[copy] = '\0';
}

void to_setup_values(const atlas_setup_values& in, tun::SetupValues& out) {
  out = tun::SetupValues{};
  for (int i = 0; i < 21; ++i) {
    out.values[i] = in.values[i];
    out.has_value[i] = in.has_value[i] != 0 ? 1 : 0;
  }
  out.gear_count = in.gear_count;
  for (int i = 0; i < 8; ++i) out.gear_ratios[i] = in.gear_ratios[i];
  out.final_drive = in.final_drive;
  out.has_gearing = in.has_gearing != 0 ? 1 : 0;
  out.aero_front_n = in.aero_front_n;
  out.aero_rear_n = in.aero_rear_n;
  out.has_aero = in.has_aero != 0 ? 1 : 0;
  out.diff_center = in.diff_center;
  out.has_diff_center = in.has_diff_center != 0 ? 1 : 0;
}

void fill_parameter_result(const tun::DomainFinding& f, atlas_parameter_result& r) noexcept {
  std::memset(&r, 0, sizeof r);
  r.parameter_id = static_cast<int>(f.id);
  r.current_value = f.current;
  r.proposed_value = f.proposed;
  r.has_current = f.has_current ? 1 : 0;
  r.has_proposed = f.has_proposed ? 1 : 0;
  r.evidence = static_cast<int>(f.evidence);
  r.confidence = static_cast<int>(f.confidence);
  r.availability = static_cast<int>(f.availability);
  put_text_limited(r.unit, sizeof r.unit, f.unit);
  put_text_limited(r.explanation, sizeof r.explanation, f.explanation);
  put_text_limited(r.expected_effect, sizeof r.expected_effect, f.expected_effect);
  put_text_limited(r.warning, sizeof r.warning, f.warning);
}
}  // namespace

extern "C" int atlas_discipline_count(void) { return ATLAS_DISCIPLINE_COUNT; }
extern "C" const char* atlas_discipline_name(int discipline) {
  tun::Discipline d;
  if (!tun::discipline_from_int(discipline, d)) return nullptr;
  return tun::discipline_name(d);
}
extern "C" const char* atlas_confidence_name(int confidence) {
  if (confidence < ATLAS_CONFIDENCE_NONE || confidence > ATLAS_CONFIDENCE_HIGH) return nullptr;
  return tun::confidence_name(static_cast<tun::Confidence>(confidence));
}
extern "C" const char* atlas_availability_name(int availability) {
  if (availability < ATLAS_AVAIL_AVAILABLE || availability > ATLAS_AVAIL_NOT_APPLICABLE) return nullptr;
  return tun::availability_name(static_cast<tun::Availability>(availability));
}
extern "C" const char* atlas_parameter_name(int parameter_id) {
  if (parameter_id < 0 || parameter_id >= ATLAS_PARAM_COUNT) return nullptr;
  return tun::parameter_id_name(static_cast<tun::ParameterId>(parameter_id));
}

extern "C" int atlas_recommend_tune(const atlas_recommend_input* in, atlas_recommend_result* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (!output_extent(out, n, caller_size, error, error_size)) return 0;
  zero_output(out, n, caller_size);
  if (in == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  try {
    if (in->struct_size < static_cast<int>(sizeof(atlas_recommend_input))) {
      copy_error(error, error_size, "invalid struct_size: input struct is smaller than atlas_recommend_input");
      return 0;
    }
    if (in->reserved != 0) { copy_error(error, error_size, "reserved field must be zero"); return 0; }
    if ((in->flags & ~static_cast<unsigned int>(ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS)) != 0u) {
      copy_error(error, error_size, "unsupported flags");
      return 0;
    }
    tun::Discipline disc;
    if (!tun::discipline_from_int(in->discipline, disc)) {
      copy_error(error, error_size, "invalid discipline");
      return 0;
    }
    p2::VehicleInput vehicle;
    std::string e;
    if (!to_vehicle(in->vehicle, vehicle, e)) { copy_error(error, error_size, e.c_str()); return 0; }

    tun::RecommendRequest req{};
    req.game = in->game;
    req.discipline = disc;
    req.vehicle = vehicle;
    req.has_cg_height = in->has_cg_height != 0;
    req.cg_height_m = in->cg_height_m;
    req.has_tire_temps = in->has_tire_temps != 0;
    req.tire_temp_front_c = in->tire_temp_front_c;
    req.tire_temp_rear_c = in->tire_temp_rear_c;
    req.has_baseline = in->has_baseline != 0;
    if (req.has_baseline) {
      if (in->baseline.struct_size < static_cast<int>(sizeof(atlas_setup_values))) {
        copy_error(error, error_size, "invalid baseline.struct_size");
        return 0;
      }
      to_setup_values(in->baseline, req.baseline);
    }
    req.has_target_speed = in->has_target_speed != 0;
    req.target_speed_kph = in->target_speed_kph;
    req.has_redline = in->has_redline != 0;
    req.redline_rpm = in->redline_rpm;
    req.gear_count = in->gear_count;
    req.require_verified_game_sliders = (in->flags & ATLAS_RECOMMEND_REQUIRE_VERIFIED_SLIDERS) != 0u;
    req.upgrade_compatibility = in->upgrade_compatibility;

    tun::RecommendResponse resp{};
    const bool ok = tun::recommend(req, resp, e);
    atlas_recommend_result r; std::memset(&r, 0, sizeof r);
    if (!ok) {
      // Preserve Unavailable (soft rejection) vs hard Error.
      r.status = (resp.status == tun::RecommendStatus::Unavailable) ? ATLAS_RECOMMEND_UNAVAILABLE : ATLAS_RECOMMEND_ERROR;
      put_text_limited(r.rejection_reason, sizeof r.rejection_reason, resp.rejection_reason.empty() ? e : resp.rejection_reason);
      put_text_limited(r.summary, sizeof r.summary, "Recommendation rejected.");
      store_output(out, r, n, caller_size);
      copy_error(error, error_size, e.c_str());
      return resp.status == tun::RecommendStatus::Unavailable ? 1 : 0;
    }
    r.status = static_cast<int>(resp.status);
    r.ranges_verified = resp.ranges_verified ? 1 : 0;
    r.physical_analysis_complete = resp.physical_analysis_complete ? 1 : 0;
    r.parameter_count = static_cast<int>(std::min<std::size_t>(resp.parameters.size(), ATLAS_RECOMMEND_MAX_PARAMS));
    for (int i = 0; i < r.parameter_count; ++i) fill_parameter_result(resp.parameters[static_cast<std::size_t>(i)], r.parameters[i]);
    r.warning_count = static_cast<int>(std::min<std::size_t>(resp.warnings.size(), ATLAS_RECOMMEND_MAX_WARNINGS));
    for (int i = 0; i < r.warning_count; ++i) put_text_limited(r.warnings[i], ATLAS_RECOMMEND_TEXT, resp.warnings[static_cast<std::size_t>(i)]);
    put_text_limited(r.summary, sizeof r.summary, resp.summary);
    put_text_limited(r.rejection_reason, sizeof r.rejection_reason, resp.rejection_reason);
    store_output(out, r, n, caller_size);
    return 1;
  } catch (const std::bad_alloc&) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error"); return 0;
  }
}

extern "C" int atlas_gearing_analyze(int game, const atlas_gearing_input* in, atlas_gearing_analysis* out, char* error, std::size_t error_size) {
  copy_error(error, error_size, "");
  if (in == nullptr || out == nullptr) { copy_error(error, error_size, "null ABI argument"); return 0; }
  std::size_t n = 0; int caller_size = 0;
  if (!output_extent(out, n, caller_size, error, error_size)) return 0;
  zero_output(out, n, caller_size);
  try {
    if (in->struct_size < static_cast<int>(sizeof(atlas_gearing_input))) {
      copy_error(error, error_size, "invalid struct_size: input struct is smaller than atlas_gearing_input");
      return 0;
    }
    if (in->reserved != 0) { copy_error(error, error_size, "reserved field must be zero"); return 0; }
    ad::GameAdapter a; std::string e;
    if (!ad::make_adapter(static_cast<ad::GameId>(game), a, e) || !ad::require_feature(a, ad::Feature::Gearing, e)) {
      copy_error(error, error_size, e.c_str()); return 0;
    }
    p2::Drivetrain drivetrain;
    if (!to_drivetrain(in->drivetrain, drivetrain)) { copy_error(error, error_size, "invalid gearing input: drivetrain"); return 0; }
    atlas::phase3::GearingInput gin{in->redline_rpm, in->tire_diameter_m, in->gear_count, in->target_speed_kph, in->torque_nm, drivetrain};
    tun::GearingAnalysis analysis{};
    if (!tun::analyze_gearing_kinematics(gin, nullptr, analysis, e)) { copy_error(error, error_size, e.c_str()); return 0; }
    atlas_gearing_analysis r; std::memset(&r, 0, sizeof r);
    r.gear_count = analysis.gear_count;
    r.final_drive = analysis.final_drive;
    r.predicted_top_speed_kph = analysis.predicted_top_speed_kph;
    r.mean_spacing = analysis.mean_spacing;
    r.spacing_spread = analysis.spacing_spread;
    r.traction_warning = analysis.traction_warning ? 1 : 0;
    r.power_band_warning = analysis.power_band_warning ? 1 : 0;
    for (int i = 0; i < analysis.gear_count && i < 8; ++i) {
      r.ratios[i] = analysis.ratios[i];
      r.overall[i] = analysis.overall[i];
      r.speed_at_redline_kph[i] = analysis.speed_at_redline_kph[i];
      r.rpm_at_target_speed[i] = analysis.rpm_at_target_speed[i];
    }
    for (int i = 0; i < analysis.gear_count - 1 && i < 7; ++i) r.spacing_ratio[i] = analysis.spacing_ratio[i];
    put_text_limited(r.notes, sizeof r.notes, analysis.notes);
    store_output(out, r, n, caller_size);
    return 1;
  } catch (const std::bad_alloc&) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error: allocation failure"); return 0;
  } catch (...) {
    zero_output(out, n, caller_size); copy_error(error, error_size, "internal error"); return 0;
  }
}
