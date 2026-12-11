#include "serializer.hpp"
#include "fp_env.hpp"
#include <cmath>
#include <cstdint>
#include <cstring>
#include <iomanip>
#include <sstream>
#include <string_view>
#include <array>
#include <utility>
#include <vector>

namespace atlas::serializer {
namespace {
constexpr std::size_t kMaxShareBytes = 1024U * 1024U;
constexpr std::size_t kMaxMetadataBytes = 256U;
constexpr std::size_t kMaxNotes = 256U;
constexpr std::size_t kMaxNoteBytes = 4096U;

std::uint64_t bits(double x) {
  std::uint64_t u = 0;
  static_assert(sizeof(u) == sizeof(x), "64-bit double representation required");
  std::memcpy(&u, &x, sizeof(u));
  return u;
}
double value(std::uint64_t u) {
  double x = 0.0;
  std::memcpy(&x, &u, sizeof(x));
  return x;
}
std::string hex64(std::uint64_t x) {
  std::ostringstream s;
  s << std::hex << std::nouppercase << std::setw(16) << std::setfill('0') << x;
  return s.str();
}
bool is_hex(char c) {
  return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}
int hex_value(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  return c - 'A' + 10;
}
bool parse64(const std::string& s, std::uint64_t& x) {
  if (s.size() != 16) return false;
  x = 0;
  for (char c : s) {
    if (!is_hex(c)) return false;
    x = (x << 4U) | static_cast<std::uint64_t>(hex_value(c));
  }
  return true;
}
std::string text_hex(const std::string& s) {
  static constexpr char digits[] = "0123456789abcdef";
  std::string out;
  out.reserve(s.size() * 2U);
  for (unsigned char c : s) {
    out.push_back(digits[c >> 4U]);
    out.push_back(digits[c & 0x0fU]);
  }
  return out;
}
bool text_unhex(std::string_view s, std::string& out) {
  if ((s.size() % 2U) != 0U || s.size() / 2U > kMaxNoteBytes) return false;
  std::string decoded;
  decoded.reserve(s.size() / 2U);
  for (std::size_t i = 0; i < s.size(); i += 2U) {
    if (!is_hex(s[i]) || !is_hex(s[i + 1U])) return false;
    decoded.push_back(static_cast<char>((hex_value(s[i]) << 4) | hex_value(s[i + 1U])));
  }
  out = std::move(decoded);
  return true;
}
bool split_fields(std::string_view input, std::array<std::string_view, 7>& fields) {
  std::size_t begin = 0;
  for (std::size_t i = 0; i < fields.size(); ++i) {
    const std::size_t pos = input.find('|', begin);
    if (i + 1U == fields.size()) {
      if (pos != std::string_view::npos) return false;
      fields[i] = input.substr(begin);
    } else {
      if (pos == std::string_view::npos) return false;
      fields[i] = input.substr(begin, pos - begin);
      begin = pos + 1U;
    }
  }
  return true;
}
std::vector<double> nums(const atlas::phase2::Tune& t) {
  return {t.spring_front, t.spring_rear, t.ride_front, t.ride_rear,
          t.bump_front, t.bump_rear, t.rebound_front, t.rebound_rear,
          t.arb_front, t.arb_rear, t.camber_front, t.camber_rear,
          t.toe_front, t.toe_rear, t.caster, t.pressure_front,
          t.pressure_rear, t.diff_accel, t.diff_decel, t.brake_balance,
          t.brake_pressure};
}
void assign(atlas::phase2::Tune& t, const std::vector<double>& v) {
  t.spring_front=v[0]; t.spring_rear=v[1]; t.ride_front=v[2]; t.ride_rear=v[3];
  t.bump_front=v[4]; t.bump_rear=v[5]; t.rebound_front=v[6]; t.rebound_rear=v[7];
  t.arb_front=v[8]; t.arb_rear=v[9]; t.camber_front=v[10]; t.camber_rear=v[11];
  t.toe_front=v[12]; t.toe_rear=v[13]; t.caster=v[14]; t.pressure_front=v[15];
  t.pressure_rear=v[16]; t.diff_accel=v[17]; t.diff_decel=v[18];
  t.brake_balance=v[19]; t.brake_pressure=v[20];
}
bool safe_metadata(std::string_view s) {
  if (s.empty() || s.size() > kMaxMetadataBytes) return false;
  for (unsigned char c : s) {
    if (c < 0x20U || c == 0x7fU || c == '|' || c == ',') return false;
  }
  return true;
}
bool valid_tune_values(const std::vector<double>& values) {
  for (double v : values) if (!std::isfinite(v)) return false;
  return true;
}
}

bool encode(const ShareTune& x, std::string& out, std::string& error) {
  if (!safe_metadata(x.game) || !safe_metadata(x.car_id) ||
      !safe_metadata(x.engine_version) || !safe_metadata(x.catalog_version)) {
    error = "unsafe or oversized share metadata";
    return false;
  }
  if (x.tune.notes.size() > kMaxNotes) {
    error = "too many share notes";
    return false;
  }
  const auto values = nums(x.tune);
  if (!valid_tune_values(values)) {
    error = "tune contains a non-finite value";
    return false;
  }
  std::string encoded = "AT1|" + x.game + "|" + x.car_id + "|" +
                        x.engine_version + "|" + x.catalog_version + "|";
  for (std::size_t i = 0; i < values.size(); ++i) {
    if (i != 0U) encoded.push_back(',');
    encoded += hex64(bits(values[i]));
  }
  encoded.push_back('|');
  if (x.tune.notes.empty()) {
    encoded.push_back('-');
  } else {
    for (std::size_t i = 0; i < x.tune.notes.size(); ++i) {
      if (x.tune.notes[i].size() > kMaxNoteBytes) {
        error = "share note exceeds size limit";
        return false;
      }
      if (i != 0U) encoded.push_back(',');
      encoded += text_hex(x.tune.notes[i]);
    }
  }
  if (encoded.size() > kMaxShareBytes) {
    error = "share payload exceeds size limit";
    return false;
  }
  out = std::move(encoded);
  error.clear();
  return true;
}

bool decode(const std::string& s, ShareTune& x, std::string& error) {
  if (s.size() > kMaxShareBytes) {
    error = "share payload exceeds size limit";
    return false;
  }
  std::array<std::string_view, 7> fields{};
  if (!split_fields(s, fields) || fields[0] != "AT1") {
    error = "invalid share version or field count";
    return false;
  }
  if (!safe_metadata(fields[1]) || !safe_metadata(fields[2]) ||
      !safe_metadata(fields[3]) || !safe_metadata(fields[4])) {
    error = "unsafe or oversized share metadata";
    return false;
  }
  std::array<std::string_view, 21> encoded_values{};
  std::size_t value_begin = 0;
  for (std::size_t i = 0; i < encoded_values.size(); ++i) {
    const std::size_t pos = fields[5].find(',', value_begin);
    if (i + 1U == encoded_values.size()) {
      if (pos != std::string_view::npos) {
        error = "invalid tune field count";
        return false;
      }
      encoded_values[i] = fields[5].substr(value_begin);
    } else {
      if (pos == std::string_view::npos) {
        error = "invalid tune field count";
        return false;
      }
      encoded_values[i] = fields[5].substr(value_begin, pos - value_begin);
      value_begin = pos + 1U;
    }
  }
  std::vector<double> values;
  values.reserve(encoded_values.size());
  for (const auto item : encoded_values) {
    std::uint64_t raw = 0;
    if (item.size() != 16U) {
      error = "invalid tune bit pattern";
      return false;
    }
    std::string token(item);
    if (!parse64(token, raw)) {
      error = "invalid tune bit pattern";
      return false;
    }
    const double decoded_value = value(raw);
    if (!std::isfinite(decoded_value)) {
      error = "tune contains a non-finite value";
      return false;
    }
    values.push_back(decoded_value);
  }
  std::vector<std::string> notes;
  if (fields[6] != "-") {
    std::size_t begin = 0;
    while (true) {
      if (notes.size() >= kMaxNotes) {
        error = "too many share notes";
        return false;
      }
      const std::size_t pos = fields[6].find(',', begin);
      const auto item = fields[6].substr(begin, pos == std::string_view::npos ? pos : pos - begin);
      std::string note;
      if (!text_unhex(item, note)) {
        error = "invalid note encoding or note size";
        return false;
      }
      notes.push_back(std::move(note));
      if (pos == std::string_view::npos) break;
      begin = pos + 1U;
    }
  }
  ShareTune decoded;
  decoded.game.assign(fields[1]);
  decoded.car_id.assign(fields[2]);
  decoded.engine_version.assign(fields[3]);
  decoded.catalog_version.assign(fields[4]);
  assign(decoded.tune, values);
  decoded.tune.notes = std::move(notes);
  x = std::move(decoded);
  error.clear();
  return true;
}
}
