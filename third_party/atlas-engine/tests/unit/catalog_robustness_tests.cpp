// Catalog JSON parser and ATC2 binary loader robustness + format specification tests.
#include "catalog.hpp"
#include "test_support.hpp"
#include <chrono>
#include <ctime>
#include <cstdint>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

using namespace atlas::m3;

namespace {
const char* kHead = R"({"game":"FH5","catalog_version":"v1","verified_patch":"p1","vehicles":[)";
const char* kSources = R"("sources":[{"name":"a","url":"https://a.invalid"},{"name":"b","url":"https://b.invalid"}])";

std::string vehicle_json(const std::string& extra_fields_value = "{}") {
  return std::string(R"({"id":"v1","make":"M","model":"X","category":"C",)") + kSources + R"(,"fields":)" + extra_fields_value + "}";
}
std::string catalog_json(const std::string& vehicle) { return std::string(kHead) + vehicle + "]}"; }
bool accepts(const std::string& json) { Catalog c; std::string e; return load_json(json, c, e); }

void error_text_is_never_stale() {
  Catalog c; std::string e = "STALE";
  CHECK(!load_json(R"({"game":"FH5","catalog_version":"x","vehicles":[]})", c, e));
  CHECK(!e.empty() && e != "STALE");
  e = "STALE";
  CHECK(load_json(catalog_json(vehicle_json()), c, e));
  CHECK(e.empty());
  e = "STALE";
  CHECK(!load_json("", c, e));
  CHECK(e != "STALE");
}

void json_scalars_and_structure_are_strict() {
  const char* rejected[] = {"abc def", "tru", "01", "1.", ".5", "+1", "NaN", "Infinity", "-Infinity", "1 2", "0x10",
      "[1 2]", "[1,]", "[,1]", R"({"a": abc})", R"({"a":1,})", R"({"a" 1})", R"({a:1})", "'x'", "nul", "TRUE", "1e", "1e+", "--1", "-"};
  for (const char* v : rejected) {
    const bool ok = accepts(catalog_json(vehicle_json(std::string("{\"k\":") + v + "}")));
    if (ok) std::fprintf(stderr, "accepted malformed value: %s\n", v);
    CHECK(!ok);
  }
  CHECK(!accepts(catalog_json(vehicle_json("abc def"))));
  const char* accepted[] = {"{}", R"({"a":1})", R"({"a":-0.5e+3,"b":[true,false,null],"c":"x","d":{"e":[]}})",
      R"({ "a" : [ 1 , 2 , 3 ] })", R"({"a":0,"b":-0,"c":1E5,"d":2.50e-3})", "{\n\t\"a\" :\r\n 1\n}"};
  for (const char* v : accepted) CHECK(accepts(catalog_json(vehicle_json(v))));
  // fields must be a JSON object.
  for (const char* v : {"5", "\"x\"", "[]", "true", "null"}) CHECK(!accepts(catalog_json(vehicle_json(v))));
  // Raw field text is preserved byte-for-byte.
  Catalog c; std::string e;
  CHECK(load_json(catalog_json(vehicle_json(R"({ "a" : [1, 2] })")), c, e));
  CHECK(c.vehicles.size() == 1);
  if (!c.vehicles.empty()) CHECK(c.vehicles[0].raw_fields == R"({ "a" : [1, 2] })");
}

void duplicate_keys_are_rejected() {
  const std::string src = std::string(",") + kSources;
  CHECK(!accepts(catalog_json(R"({"id":"a","id":"b","make":"M","model":"X","category":"C")" + src + "}")));
  CHECK(!accepts(catalog_json(R"({"id":"a","make":"M","make":"N","model":"X","category":"C")" + src + "}")));
  CHECK(!accepts(std::string(R"({"game":"FH5","game":"FH6","catalog_version":"v","verified_patch":"p","vehicles":[]})")));
  CHECK(!accepts(std::string(R"({"game":"FH5","catalog_version":"v","verified_patch":"p","vehicles":[],"vehicles":[]})")));
  CHECK(!accepts(catalog_json(vehicle_json("{}").substr(0, vehicle_json("{}").size() - 1) + R"(,"fields":{}})")));
  CHECK(!accepts(catalog_json(R"({"id":"a","make":"M","model":"X","category":"C","sources":[{"name":"a","name":"c","url":"u"},{"name":"b","url":"u2"}]})")));
}

std::string first_make(const Catalog& c) { return c.vehicles.empty() ? std::string("<no vehicle>") : c.vehicles[0].make; }

void unicode_handling() {
  Catalog c; std::string e;
  CHECK(load_json(catalog_json(R"({"id":"v1","make":"Gm\u00fcnd","model":"X","category":"C",)" + std::string(kSources) + "}"), c, e));
  CHECK(first_make(c) == "Gm\xc3\xbcnd");
  CHECK(load_json(catalog_json(R"({"id":"v1","make":"\ud83d\ude80","model":"X","category":"C",)" + std::string(kSources) + "}"), c, e));
  CHECK(first_make(c) == "\xf0\x9f\x9a\x80");
  CHECK(load_json(catalog_json(R"({"id":"v1","make":"Gm\u00FCnd","model":"X","category":"C",)" + std::string(kSources) + "}"), c, e));
  CHECK(first_make(c) == "Gm\xc3\xbcnd");
  // raw UTF-8 passes through
  CHECK(load_json(catalog_json("{\"id\":\"v1\",\"make\":\"Gm\xc3\xbcnd\",\"model\":\"X\",\"category\":\"C\"," + std::string(kSources) + "}"), c, e));
  CHECK(first_make(c) == "Gm\xc3\xbcnd");
  const char* bad_escapes[] = {R"(\ud800)", R"(\udc00)", R"(\ud800\u0041)", R"(\ud800x)", R"(\u12)", R"(\u12G4)", R"(\x41)", R"(\u0000)"};
  for (const char* esc : bad_escapes)
    CHECK(!accepts(catalog_json(std::string(R"({"id":"v1","make":")") + esc + R"(","model":"X","category":"C",)" + kSources + "}")));
  const char* bad_utf8[] = {"\xff", "\xc0\x80", "\xc1\xbf", "\xe0\x80\x80", "\xed\xa0\x80", "\xf4\x90\x80\x80", "\xf8\x88\x80\x80\x80", "\x80", "\xc3", "\xe2\x82"};
  for (const char* raw : bad_utf8)
    CHECK(!accepts(catalog_json(std::string(R"({"id":"v1","make":")") + raw + R"(","model":"X","category":"C",)" + kSources + "}")));
}

// ---- ATC2 binary format, specified by an independent writer ----
struct Bin {
  std::vector<std::uint8_t> b;
  void raw(const char* s, std::size_t n) { b.insert(b.end(), s, s + n); }
  void u32(std::uint32_t x) { for (int i = 0; i < 4; ++i) b.push_back(static_cast<std::uint8_t>((x >> (8 * i)) & 255u)); }
  void blob(const std::string& s) { u32(static_cast<std::uint32_t>(s.size())); raw(s.data(), s.size()); }
};
struct Veh { std::string id = "v1", make = "M", model = "X", cat = "C", fields = "{}"; std::vector<std::pair<std::string, std::string>> src{{"a", "u1"}, {"b", "u2"}}; };
std::vector<std::uint8_t> craft(const std::vector<Veh>& vs, std::uint32_t version = 1, std::uint32_t declared_count = 0xFFFFFFFFu, const std::string& tail = "") {
  Bin w; w.raw("ATC2", 4); w.u32(version); w.blob("FH5"); w.blob("v1"); w.blob("p1");
  w.u32(declared_count == 0xFFFFFFFFu ? static_cast<std::uint32_t>(vs.size()) : declared_count);
  for (const Veh& v : vs) {
    w.blob(v.id); w.blob(v.make); w.blob(v.model); w.blob(v.cat); w.blob(v.fields);
    w.u32(static_cast<std::uint32_t>(v.src.size()));
    for (const auto& s : v.src) { w.blob(s.first); w.blob(s.second); }
  }
  w.raw(tail.data(), tail.size());
  return w.b;
}
bool loads(const std::vector<std::uint8_t>& bytes) { Catalog c; std::string e; return load_binary(bytes.data(), bytes.size(), c, e); }

void binary_loader_enforces_the_evidence_gate() {
  CHECK(loads(craft({Veh{}})));  // control: the independent writer matches the format
  Catalog parsed; std::string e;
  CHECK(load_json(catalog_json(vehicle_json()), parsed, e));
  std::vector<std::uint8_t> ours; CHECK(write_binary(parsed, ours, e));
  Veh from_json; from_json.src = {{"a", "https://a.invalid"}, {"b", "https://b.invalid"}};
  CHECK(ours == craft({from_json}));  // byte-for-byte format specification
  Veh zero; zero.src.clear(); CHECK(!loads(craft({zero})));
  Veh one; one.src = {{"a", "u1"}}; CHECK(!loads(craft({one})));
  Veh same_name; same_name.src = {{"a", "u1"}, {"a", "u2"}}; CHECK(!loads(craft({same_name})));
  Veh same_url; same_url.src = {{"a", "u1"}, {"b", "u1"}}; CHECK(!loads(craft({same_url})));
  Veh empty_src; empty_src.src = {{"", "u1"}, {"b", "u2"}}; CHECK(!loads(craft({empty_src})));
  Veh empty_id; empty_id.id = ""; CHECK(!loads(craft({empty_id})));
  Veh empty_make; empty_make.make = ""; CHECK(!loads(craft({empty_make})));
  Veh dup2 = Veh{}; CHECK(!loads(craft({Veh{}, dup2})));
  for (const char* f : {"5", "\"x\"", "[]", "", "{", "{\"a\":abc}", "{} x", "null"}) { Veh v; v.fields = f; CHECK(!loads(craft({v}))); }
  CHECK(!loads(craft({Veh{}}, 2)));            // unsupported version
  CHECK(!loads(craft({Veh{}}, 1, 2)));         // declared count exceeds data
  CHECK(!loads(craft({Veh{}}, 1, 0xFFFFFFFFu - 1u)));
  CHECK(!loads(craft({Veh{}}, 1, 100001u)));
  CHECK(!loads(craft({Veh{}}, 1, 0xFFFFFFFFu, "x")));  // trailing bytes
  Veh many; many.src.clear(); for (int i = 0; i < 101; ++i) many.src.push_back({"n" + std::to_string(i), "u" + std::to_string(i)});
  CHECK(!loads(craft({many})));
  Veh hundred = many; hundred.src.resize(100); CHECK(loads(craft({hundred})));
  // Every strict prefix of a valid file must be rejected (truncation), none may crash.
  const auto good = craft({Veh{}});
  for (std::size_t n = 0; n < good.size(); ++n) { Catalog c; std::string err; CHECK(!load_binary(good.data(), n, c, err)); }
  Catalog c; CHECK(!load_binary(nullptr, 0, c, e)); CHECK(!load_binary(nullptr, 100, c, e));
}


// Found by the catalog libFuzzer target: load_json accepted an empty catalog_version that write_binary
// then refused, and load_binary checked neither. All three entry points must agree on the header rules:
// game and catalog_version are non-empty text; verified_patch may be empty (the key must still exist).
void loader_and_writer_agree_on_catalog_header() {
  const std::string v = vehicle_json();
  const auto json_with = [&](const char* game, const char* version, const char* patch) {
    return std::string("{\"game\":\"") + game + "\",\"catalog_version\":\"" + version + "\",\"verified_patch\":\"" + patch + "\",\"vehicles\":[" + v + "]}";
  };
  CHECK(accepts(json_with("FH5", "v1", "p1")));
  CHECK(accepts(json_with("FH5", "v1", "")));        // empty patch stays valid
  CHECK(!accepts(json_with("", "v1", "p1")));
  CHECK(!accepts(json_with("FH5", "", "p1")));
  CHECK(!accepts(json_with("", "", "")));
  // Whatever load_json accepts, write_binary must accept, and load_binary must read back.
  Catalog c; std::string e; std::vector<std::uint8_t> bin;
  CHECK(load_json(json_with("FH5", "v1", ""), c, e));
  CHECK(write_binary(c, bin, e));
  Catalog back; CHECK(load_binary(bin.data(), bin.size(), back, e));
  CHECK(back.game == "FH5" && back.version == "v1" && back.patch.empty());
  // Binary headers with empty game/version, or non-UTF-8 header text, are rejected.
  const auto bin_with = [&](const std::string& game, const std::string& version, const std::string& patch) {
    Bin w; w.raw("ATC2", 4); w.u32(1); w.blob(game); w.blob(version); w.blob(patch); w.u32(1);
    Veh veh; w.blob(veh.id); w.blob(veh.make); w.blob(veh.model); w.blob(veh.cat); w.blob(veh.fields); w.u32(2);
    for (const auto& s : veh.src) { w.blob(s.first); w.blob(s.second); }
    return w.b;
  };
  CHECK(loads(bin_with("FH5", "v1", "p1")));
  CHECK(loads(bin_with("FH5", "v1", "")));
  CHECK(!loads(bin_with("", "v1", "p1")));
  CHECK(!loads(bin_with("FH5", "", "p1")));
  CHECK(!loads(bin_with("FH\xff", "v1", "p1")));
  CHECK(!loads(bin_with("FH5", "v\xc0\x80", "p1")));
  CHECK(!loads(bin_with("FH5", "v1", std::string("p\0q", 3))));
  // write_binary applies the same header rules to caller-built catalogs.
  Catalog built = back; built.version.clear();
  CHECK(!write_binary(built, bin, e));
  built = back; built.game = "FH\xff";
  CHECK(!write_binary(built, bin, e));
}

void write_binary_refuses_what_load_would_reject() {
  Catalog c; c.game = "FH5"; c.version = "v"; c.patch = "p";
  VehicleRecord v; v.id = "x"; v.make = "m"; v.model = "m"; v.category = "c"; v.raw_fields = "{}";
  c.vehicles.push_back(v);                      // zero sources
  std::vector<std::uint8_t> out; std::string e;
  CHECK(!write_binary(c, out, e) && !e.empty());
  c.vehicles[0].sources = {{"a", "u1"}, {"b", "u2"}};
  CHECK(write_binary(c, out, e));
  c.vehicles.push_back(c.vehicles[0]);          // duplicate id
  CHECK(!write_binary(c, out, e));
  c.vehicles.pop_back();
  c.vehicles[0].raw_fields = "not json";
  CHECK(!write_binary(c, out, e));
}

Bin synthetic_binary(std::uint32_t n) {
  Bin w; w.raw("ATC2", 4); w.u32(1); w.blob("FH5"); w.blob("v1"); w.blob("p1"); w.u32(n);
  for (std::uint32_t i = 0; i < n; ++i) {
    w.blob("id" + std::to_string(i)); w.blob("M"); w.blob("X"); w.blob("C"); w.blob("{}"); w.u32(2);
    w.blob("a"); w.blob("u1"); w.blob("b"); w.blob("u2");
  }
  return w;
}
// Process CPU time (not wall time): immune to other jobs competing for the machine.
double load_seconds(const Bin& w, std::size_t expected) {
  double best = 1e300;
  for (int rep = 0; rep < 3; ++rep) {
    Catalog c; std::string e;
    const std::clock_t t0 = std::clock();
    const bool ok = load_binary(w.b.data(), w.b.size(), c, e);
    const double secs = static_cast<double>(std::clock() - t0) / static_cast<double>(CLOCKS_PER_SEC);
    CHECK(ok && c.vehicles.size() == expected);
    if (secs < best) best = secs;
  }
  return best > 1e-6 ? best : 1e-6;
}

// Machine-independent scaling check: a 10x larger catalog must cost roughly 10-20x (n log n plus cache
// effects), not 100x
// (the quadratic duplicate detection of the Phase 5 baseline). Absolute wall-clock limits would be
// meaningless under sanitizers or emulation, so only the ratio of two timings from this run is used.
void load_scales_to_the_documented_vehicle_limit() {
  const Bin small = synthetic_binary(10000), large = synthetic_binary(100000);  // 100000 == documented limit
  const double t_small = load_seconds(small, 10000), t_large = load_seconds(large, 100000);
  const double ratio = t_large / t_small;
  std::printf("load_binary scaling: 10000 -> %.4f s, 100000 -> %.4f s, ratio %.1f (10x input; quadratic would be ~100)\n", t_small, t_large, ratio);
  CHECK(ratio < 40.0);
  // And the documented limit is enforced exactly.
  CHECK(!loads(craft({Veh{}}, 1, 100001u)));
  std::string dup_json = std::string(kHead);
  for (int i = 0; i < 3000; ++i) { if (i) dup_json += ","; dup_json += vehicle_json().replace(7, 2, "id" + std::to_string(i)); }
  dup_json += "]}";
  CHECK(accepts(dup_json));
}

// Nesting depth N counts every container inside the value of "fields", including the
// fields object itself. The documented limit is 64.
std::string nested_fields(std::size_t depth, bool arrays) {
  std::string open, close;
  const std::string unit = arrays ? "[" : "{\"a\":";
  open.reserve(unit.size() * depth); close.reserve(depth);
  for (std::size_t i = 1; i < depth; ++i) { open += unit; close += arrays ? ']' : '}'; }
  return "{\"k\":" + open + "1" + close + "}";
}
void deep_nesting_fails_gracefully() {
  CHECK(accepts(catalog_json(vehicle_json(nested_fields(2, true)))));
  CHECK(accepts(catalog_json(vehicle_json(nested_fields(64, true)))));
  CHECK(accepts(catalog_json(vehicle_json(nested_fields(64, false)))));
  for (std::size_t depth : {65u, 66u, 1000u, 200000u}) {  // 200000 overflowed the Phase 5 recursive parser
    for (bool arrays : {true, false}) {
      Catalog c; std::string e;
      CHECK(!load_json(catalog_json(vehicle_json(nested_fields(depth, arrays))), c, e));
      CHECK(!e.empty());
    }
  }
}
}  // namespace

int main(int argc, char** argv) {
  if (argc > 1 && std::strcmp(argv[1], "deep") == 0) {  // isolated: a crash here fails only this test
    deep_nesting_fails_gracefully();
    return atlas_test::finish("catalog_deep_nesting");
  }
  error_text_is_never_stale();
  json_scalars_and_structure_are_strict();
  duplicate_keys_are_rejected();
  unicode_handling();
  binary_loader_enforces_the_evidence_gate();
  loader_and_writer_agree_on_catalog_header();
  write_binary_refuses_what_load_would_reject();
  load_scales_to_the_documented_vehicle_limit();
  return atlas_test::finish("catalog_robustness_tests");
}
