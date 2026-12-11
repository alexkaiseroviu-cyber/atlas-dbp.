#include "catalog.hpp"
#include <algorithm>
#include <cstring>
#include <string_view>
#include <utility>

namespace atlas::m3 { extern const std::uint8_t embedded_data[]; extern const std::size_t embedded_size; }
namespace atlas::m3 {
namespace {
constexpr int kMaxNestingDepth = 64;                 // containers inside a "fields" value, fields object included
constexpr std::size_t kMaxVehicles = 100000;
constexpr std::size_t kMaxSourcesPerVehicle = 100;

// ---- UTF-8 -----------------------------------------------------------------
// Length of the well-formed UTF-8 sequence starting at p (RFC 3629: no overlongs, no surrogates,
// nothing above U+10FFFF), or 0 if the bytes at p are not well formed.
std::size_t utf8_sequence(const unsigned char* p, const unsigned char* e) {
  const unsigned char c = *p;
  const auto cont = [&](std::size_t i, unsigned char lo, unsigned char hi) { return p + i < e && p[i] >= lo && p[i] <= hi; };
  if (c < 0x80) return 1;
  if (c >= 0xC2 && c <= 0xDF) return cont(1, 0x80, 0xBF) ? 2 : 0;
  if (c == 0xE0) return (cont(1, 0xA0, 0xBF) && cont(2, 0x80, 0xBF)) ? 3 : 0;
  if (c == 0xED) return (cont(1, 0x80, 0x9F) && cont(2, 0x80, 0xBF)) ? 3 : 0;
  if (c >= 0xE1 && c <= 0xEF) return (cont(1, 0x80, 0xBF) && cont(2, 0x80, 0xBF)) ? 3 : 0;
  if (c == 0xF0) return (cont(1, 0x90, 0xBF) && cont(2, 0x80, 0xBF) && cont(3, 0x80, 0xBF)) ? 4 : 0;
  if (c >= 0xF1 && c <= 0xF3) return (cont(1, 0x80, 0xBF) && cont(2, 0x80, 0xBF) && cont(3, 0x80, 0xBF)) ? 4 : 0;
  if (c == 0xF4) return (cont(1, 0x80, 0x8F) && cont(2, 0x80, 0xBF) && cont(3, 0x80, 0xBF)) ? 4 : 0;
  return 0;
}
// Well-formed UTF-8 without NUL characters.
bool valid_text(const std::string& s) {
  const auto* p = reinterpret_cast<const unsigned char*>(s.data());
  const auto* e = p + s.size();
  while (p < e) {
    if (*p == 0) return false;
    const std::size_t n = utf8_sequence(p, e);
    if (n == 0) return false;
    p += n;
  }
  return true;
}
void append_utf8(std::string& out, unsigned long cp) {
  if (cp < 0x80) { out += static_cast<char>(cp); }
  else if (cp < 0x800) { out += static_cast<char>(0xC0 | (cp >> 6)); out += static_cast<char>(0x80 | (cp & 0x3F)); }
  else if (cp < 0x10000) { out += static_cast<char>(0xE0 | (cp >> 12)); out += static_cast<char>(0x80 | ((cp >> 6) & 0x3F)); out += static_cast<char>(0x80 | (cp & 0x3F)); }
  else { out += static_cast<char>(0xF0 | (cp >> 18)); out += static_cast<char>(0x80 | ((cp >> 12) & 0x3F)); out += static_cast<char>(0x80 | ((cp >> 6) & 0x3F)); out += static_cast<char>(0x80 | (cp & 0x3F)); }
}

// ---- strict JSON (RFC 8259) ------------------------------------------------
struct Parser {
  const char* p; const char* e; std::string error;

  bool fail(const std::string& message) { if (error.empty()) error = message; return false; }
  void ws() { while (p < e && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) ++p; }
  bool expect(char c) {
    ws();
    if (p >= e || *p != c) return fail(std::string("expected '") + c + "'");
    ++p; return true;
  }
  bool hex4(unsigned long& v) {
    if (e - p < 4) return fail("truncated \\u escape");
    v = 0;
    for (int i = 0; i < 4; ++i) {
      const char c = *p++; unsigned d;
      if (c >= '0' && c <= '9') d = static_cast<unsigned>(c - '0');
      else if (c >= 'a' && c <= 'f') d = static_cast<unsigned>(c - 'a' + 10);
      else if (c >= 'A' && c <= 'F') d = static_cast<unsigned>(c - 'A' + 10);
      else return fail("invalid \\u escape");
      v = (v << 4) | d;
    }
    return true;
  }
  bool string(std::string& out) {
    ws();
    if (p >= e || *p != '"') return fail("expected string");
    ++p; out.clear();
    while (p < e) {
      const unsigned char c = static_cast<unsigned char>(*p);
      if (c == '"') { ++p; return true; }
      if (c < 0x20) return fail("control character in string");
      if (c == '\\') {
        ++p;
        if (p >= e) return fail("unterminated escape");
        const char x = *p++;
        switch (x) {
          case '"': case '\\': case '/': out += x; break;
          case 'b': out += '\b'; break; case 'f': out += '\f'; break; case 'n': out += '\n'; break;
          case 'r': out += '\r'; break; case 't': out += '\t'; break;
          case 'u': {
            unsigned long cp = 0;
            if (!hex4(cp)) return false;
            if (cp >= 0xD800 && cp <= 0xDBFF) {
              if (e - p < 2 || p[0] != '\\' || p[1] != 'u') return fail("unpaired UTF-16 surrogate");
              p += 2;
              unsigned long lo = 0;
              if (!hex4(lo)) return false;
              if (lo < 0xDC00 || lo > 0xDFFF) return fail("unpaired UTF-16 surrogate");
              cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
            } else if (cp >= 0xDC00 && cp <= 0xDFFF) {
              return fail("unpaired UTF-16 surrogate");
            }
            if (cp == 0) return fail("NUL character not permitted");
            append_utf8(out, cp);
            break;
          }
          default: return fail("unsupported escape");
        }
        continue;
      }
      const std::size_t n = utf8_sequence(reinterpret_cast<const unsigned char*>(p), reinterpret_cast<const unsigned char*>(e));
      if (n == 0) return fail("invalid UTF-8 in string");
      out.append(p, n); p += n;
    }
    return fail("unterminated string");
  }
  bool literal(const char* word) {
    const std::size_t n = std::strlen(word);
    if (static_cast<std::size_t>(e - p) < n || std::memcmp(p, word, n) != 0) return fail("invalid literal");
    p += n; return true;
  }
  bool number() {
    if (p < e && *p == '-') ++p;
    if (p >= e) return fail("invalid number");
    if (*p == '0') ++p;
    else if (*p >= '1' && *p <= '9') { while (p < e && *p >= '0' && *p <= '9') ++p; }
    else return fail("invalid number");
    if (p < e && *p == '.') {
      ++p;
      if (p >= e || *p < '0' || *p > '9') return fail("invalid number");
      while (p < e && *p >= '0' && *p <= '9') ++p;
    }
    if (p < e && (*p == 'e' || *p == 'E')) {
      ++p;
      if (p < e && (*p == '+' || *p == '-')) ++p;
      if (p >= e || *p < '0' || *p > '9') return fail("invalid number");
      while (p < e && *p >= '0' && *p <= '9') ++p;
    }
    return true;
  }
  // Validates one JSON value. `depth` is the nesting level of a container starting here.
  bool skip_value(int depth) {
    ws();
    if (p >= e) return fail("missing value");
    const char c = *p;
    if (c == '"') { std::string ignored; return string(ignored); }
    if (c == 't') return literal("true");
    if (c == 'f') return literal("false");
    if (c == 'n') return literal("null");
    if (c == '-' || (c >= '0' && c <= '9')) return number();
    if (c != '{' && c != '[') return fail("invalid value");
    if (depth > kMaxNestingDepth) return fail("JSON nesting too deep");
    const char close = (c == '{') ? '}' : ']';
    ++p; ws();
    if (p < e && *p == close) { ++p; return true; }
    while (true) {
      if (c == '{') { std::string key; if (!string(key) || !expect(':')) return false; }
      if (!skip_value(depth + 1)) return false;
      ws();
      if (p < e && *p == ',') { ++p; continue; }
      if (p < e && *p == close) { ++p; return true; }
      return fail("malformed array or object");
    }
  }
  bool raw_object(std::string& raw) {
    ws();
    if (p >= e || *p != '{') return fail("\"fields\" must be a JSON object");
    const char* begin = p;
    if (!skip_value(1)) return false;
    raw.assign(begin, p); return true;
  }

  bool parse_source(SourceRef& s) {
    if (!expect('{')) return false;
    bool has_name = false, has_url = false;
    while (true) {
      std::string key;
      if (!string(key) || !expect(':')) return false;
      if (key == "name") { if (has_name) return fail("duplicate source key: name"); if (!string(s.name)) return false; has_name = true; }
      else if (key == "url") { if (has_url) return fail("duplicate source key: url"); if (!string(s.url)) return false; has_url = true; }
      else return fail("unknown source key: " + key);
      ws();
      if (p < e && *p == ',') { ++p; continue; }
      break;
    }
    if (!expect('}')) return false;
    if (!has_name || !has_url || s.name.empty() || s.url.empty()) return fail("invalid source reference");
    return true;
  }
  bool parse_sources(std::vector<SourceRef>& out) {
    if (!expect('[')) return false;
    ws();
    if (p < e && *p == ']') { ++p; return true; }
    while (true) {
      SourceRef s;
      if (!parse_source(s)) return false;
      if (out.size() >= kMaxSourcesPerVehicle) return fail("too many source references");
      out.push_back(std::move(s));
      ws();
      if (p < e && *p == ',') { ++p; continue; }
      return expect(']');
    }
  }
  bool parse_vehicle(VehicleRecord& v);
};

// Checks every invariant a production vehicle record must satisfy, whatever its origin
// (JSON compiler input, binary loader, or caller-built catalog handed to write_binary).
bool validate_vehicle_record(const VehicleRecord& v, std::string& error) {
  if (v.id.empty() || v.make.empty() || v.model.empty() || v.category.empty()) { error = "invalid vehicle record"; return false; }
  if (!valid_text(v.id) || !valid_text(v.make) || !valid_text(v.model) || !valid_text(v.category)) { error = "vehicle text is not valid UTF-8"; return false; }
  if (v.sources.size() < 2) { error = "vehicle requires at least two source references"; return false; }
  if (v.sources.size() > kMaxSourcesPerVehicle) { error = "too many source references"; return false; }
  for (std::size_t i = 0; i < v.sources.size(); ++i) {
    const SourceRef& s = v.sources[i];
    if (s.name.empty() || s.url.empty() || !valid_text(s.name) || !valid_text(s.url)) { error = "invalid source reference"; return false; }
    for (std::size_t j = i + 1; j < v.sources.size(); ++j) {
      if (s.name == v.sources[j].name || s.url == v.sources[j].url) { error = "vehicle sources must be independent"; return false; }
    }
  }
  Parser q{v.raw_fields.data(), v.raw_fields.data() + v.raw_fields.size(), {}};
  std::string raw;
  if (!q.raw_object(raw)) { error = "invalid raw fields: " + q.error; return false; }
  q.ws();
  if (q.p != q.e) { error = "invalid raw fields: trailing data"; return false; }
  return true;
}
// Catalog-level rules shared by load_json, load_binary and write_binary: game and catalog_version are
// non-empty text; verified_patch may be empty. All header text must be valid UTF-8 without NUL.
bool validate_header(const std::string& game, const std::string& version, const std::string& patch, std::string& error) {
  if (game.empty() || version.empty()) { error = "invalid catalog: game and catalog_version are required"; return false; }
  if (!valid_text(game) || !valid_text(version) || !valid_text(patch)) { error = "catalog header text is not valid UTF-8"; return false; }
  return true;
}
bool find_duplicate_id(const std::vector<VehicleRecord>& vehicles, std::string& id) {
  std::vector<std::string_view> ids; ids.reserve(vehicles.size());
  for (const auto& v : vehicles) ids.emplace_back(v.id);
  std::sort(ids.begin(), ids.end());
  const auto dup = std::adjacent_find(ids.begin(), ids.end());
  if (dup == ids.end()) return false;
  id.assign(*dup); return true;
}

bool Parser::parse_vehicle(VehicleRecord& v) {
  if (!expect('{')) return false;
  bool has_id = false, has_make = false, has_model = false, has_category = false, has_sources = false, has_fields = false;
  while (true) {
    std::string key;
    if (!string(key) || !expect(':')) return false;
    const auto once = [&](bool& seen) { if (seen) return fail("duplicate vehicle key: " + key); seen = true; return true; };
    if (key == "id") { if (!once(has_id) || !string(v.id)) return false; }
    else if (key == "make") { if (!once(has_make) || !string(v.make)) return false; }
    else if (key == "model") { if (!once(has_model) || !string(v.model)) return false; }
    else if (key == "category") { if (!once(has_category) || !string(v.category)) return false; }
    else if (key == "sources") { if (!once(has_sources) || !parse_sources(v.sources)) return false; }
    else if (key == "fields") { if (!once(has_fields) || !raw_object(v.raw_fields)) return false; }
    else return fail("unknown vehicle key: " + key);
    ws();
    if (p < e && *p == ',') { ++p; continue; }
    break;
  }
  if (!expect('}')) return false;
  if (!has_id || !has_make || !has_model || !has_category) return fail("invalid vehicle record");
  if (v.raw_fields.empty()) v.raw_fields = "{}";
  std::string err;
  if (!validate_vehicle_record(v, err)) return fail(err);
  return true;
}

// ---- ATC2 binary -----------------------------------------------------------
void u32(std::vector<std::uint8_t>& b, std::uint32_t x) { for (int i = 0; i < 4; i++) b.push_back(static_cast<std::uint8_t>((x >> (i * 8)) & 255)); }
bool get32(const std::uint8_t*& p, const std::uint8_t* e, std::uint32_t& x) {
  if (e - p < 4) return false;
  x = static_cast<std::uint32_t>(p[0]) | (static_cast<std::uint32_t>(p[1]) << 8u) | (static_cast<std::uint32_t>(p[2]) << 16u) | (static_cast<std::uint32_t>(p[3]) << 24u);
  p += 4; return true;
}
void blob(std::vector<std::uint8_t>& b, const std::string& s) { u32(b, static_cast<std::uint32_t>(s.size())); b.insert(b.end(), s.begin(), s.end()); }
bool readblob(const std::uint8_t*& p, const std::uint8_t* e, std::string& s) {
  std::uint32_t n;
  if (!get32(p, e, n) || n > static_cast<std::uint32_t>(e - p)) return false;
  s.assign(reinterpret_cast<const char*>(p), n); p += n; return true;
}
// Blob lengths are stored as u32; on targets where size_t is 32 bits every std::string fits.
bool fits_u32(const std::string& s) {
  if constexpr (sizeof(std::size_t) > sizeof(std::uint32_t)) return s.size() <= 0xFFFFFFFFu;
  else { (void)s; return true; }
}
}  // namespace

bool load_json(const std::string& text, Catalog& out, std::string& error) {
  Parser q{text.data(), text.data() + text.size(), {}};
  Catalog c;
  bool has_game = false, has_version = false, has_patch = false, has_vehicles = false;
  const auto fail = [&](const std::string& message) { error = q.error.empty() ? message : q.error; return false; };
  if (!q.expect('{')) return fail("invalid catalog JSON");
  while (true) {
    std::string key;
    if (!q.string(key) || !q.expect(':')) return fail("invalid catalog JSON");
    const auto once = [&](bool& seen) { if (seen) { q.fail("duplicate top-level key: " + key); return false; } seen = true; return true; };
    if (key == "game") { if (!once(has_game) || !q.string(c.game)) return fail("invalid catalog JSON"); }
    else if (key == "catalog_version") { if (!once(has_version) || !q.string(c.version)) return fail("invalid catalog JSON"); }
    else if (key == "verified_patch") { if (!once(has_patch) || !q.string(c.patch)) return fail("invalid catalog JSON"); }
    else if (key == "vehicles") {
      if (!once(has_vehicles) || !q.expect('[')) return fail("invalid catalog JSON");
      q.ws();
      if (q.p < q.e && *q.p == ']') { ++q.p; }
      else {
        while (true) {
          if (c.vehicles.size() >= kMaxVehicles) return fail("too many vehicles");
          VehicleRecord v;
          if (!q.parse_vehicle(v)) return fail("invalid vehicle record");
          c.vehicles.push_back(std::move(v));
          q.ws();
          if (q.p < q.e && *q.p == ',') { ++q.p; continue; }
          if (!q.expect(']')) return fail("invalid catalog JSON");
          break;
        }
      }
    } else { q.fail("unknown top-level key: " + key); return fail("unknown top-level key"); }
    q.ws();
    if (q.p < q.e && *q.p == ',') { ++q.p; continue; }
    break;
  }
  if (!q.expect('}')) return fail("invalid catalog JSON");
  if (!has_game || !has_version || !has_patch || !has_vehicles) return fail("missing required catalog field");
  q.ws();
  if (q.p != q.e) return fail("trailing JSON data");
  if (!validate_header(c.game, c.version, c.patch, error)) return false;
  std::string dup;
  if (find_duplicate_id(c.vehicles, dup)) { error = "duplicate vehicle id: " + dup; return false; }
  out = std::move(c); error.clear(); return true;
}

bool write_binary(const Catalog& c, std::vector<std::uint8_t>& b, std::string& error) {
  if (!validate_header(c.game, c.version, c.patch, error)) return false;
  if (c.vehicles.size() > kMaxVehicles) { error = "too many vehicles"; return false; }
  if (!fits_u32(c.game) || !fits_u32(c.version) || !fits_u32(c.patch)) { error = "catalog metadata too large"; return false; }
  for (const auto& v : c.vehicles) {
    if (!validate_vehicle_record(v, error)) return false;
    if (!fits_u32(v.id) || !fits_u32(v.make) || !fits_u32(v.model) || !fits_u32(v.category) || !fits_u32(v.raw_fields)) { error = "vehicle field too large"; return false; }
    for (const auto& s : v.sources) if (!fits_u32(s.name) || !fits_u32(s.url)) { error = "source field too large"; return false; }
  }
  std::string dup;
  if (find_duplicate_id(c.vehicles, dup)) { error = "duplicate vehicle id: " + dup; return false; }
  std::vector<std::uint8_t> out;
  out.insert(out.end(), {'A', 'T', 'C', '2'});
  u32(out, 1);
  blob(out, c.game); blob(out, c.version); blob(out, c.patch);
  u32(out, static_cast<std::uint32_t>(c.vehicles.size()));
  for (const auto& v : c.vehicles) {
    blob(out, v.id); blob(out, v.make); blob(out, v.model); blob(out, v.category); blob(out, v.raw_fields);
    u32(out, static_cast<std::uint32_t>(v.sources.size()));
    for (const auto& s : v.sources) { blob(out, s.name); blob(out, s.url); }
  }
  b = std::move(out); error.clear(); return true;
}

bool load_binary(const std::uint8_t* d, std::size_t n, Catalog& out, std::string& error) {
  if (!d || n < 8 || std::memcmp(d, "ATC2", 4) != 0) { error = "invalid ATC2 header"; return false; }
  const auto* p = d + 4; const auto* e = d + n;
  std::uint32_t version;
  if (!get32(p, e, version) || version != 1) { error = "unsupported binary version"; return false; }
  Catalog c;
  if (!readblob(p, e, c.game) || !readblob(p, e, c.version) || !readblob(p, e, c.patch)) { error = "truncated metadata"; return false; }
  if (!validate_header(c.game, c.version, c.patch, error)) return false;
  std::uint32_t count;
  if (!get32(p, e, count) || count > kMaxVehicles) { error = "invalid vehicle count"; return false; }
  for (std::uint32_t i = 0; i < count; i++) {
    VehicleRecord v; std::uint32_t ns;
    if (!readblob(p, e, v.id) || !readblob(p, e, v.make) || !readblob(p, e, v.model) || !readblob(p, e, v.category) || !readblob(p, e, v.raw_fields) || !get32(p, e, ns) || ns > kMaxSourcesPerVehicle) { error = "truncated vehicle"; return false; }
    for (std::uint32_t j = 0; j < ns; j++) {
      SourceRef s;
      if (!readblob(p, e, s.name) || !readblob(p, e, s.url)) { error = "truncated source"; return false; }
      v.sources.push_back(std::move(s));
    }
    if (!validate_vehicle_record(v, error)) return false;
    c.vehicles.push_back(std::move(v));
  }
  if (p != e) { error = "trailing binary data"; return false; }
  std::string dup;
  if (find_duplicate_id(c.vehicles, dup)) { error = "duplicate vehicle id: " + dup; return false; }
  out = std::move(c); error.clear(); return true;
}
bool load_embedded(Catalog& out, std::string& error) { return load_binary(embedded_data, embedded_size, out, error); }
}
