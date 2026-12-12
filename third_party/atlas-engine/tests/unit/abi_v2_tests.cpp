// ABI version 2: adapters, versioned structs, per-game compose, gearing, aero and share strings through the C boundary.
#include "adapter.hpp"
#include "atlas_engine.h"
#include "phase2.hpp"
#include "phase3.hpp"
#include "test_support.hpp"
#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <limits>
#include <string>
#include <vector>

namespace {
constexpr double kNaN = std::numeric_limits<double>::quiet_NaN();
std::uint64_t bits(double x) { std::uint64_t u; std::memcpy(&u, &x, sizeof u); return u; }
atlas_phase2_vehicle_input car() { return atlas_phase2_vehicle_input{1500.0, 0.52, 2.7, 1.6, 0.65, 1, 0, 220.0, 320.0}; }
bool contains(const char* s, const char* part) { return std::strstr(s, part) != nullptr; }

void versions_and_names() {
  CHECK(atlas_engine_abi_version() >= 2 && ATLAS_ENGINE_ABI_VERSION >= 2);
  CHECK(atlas_game_count() == 3 && ATLAS_GAME_COUNT == 3);
  CHECK(std::strcmp(atlas_game_name(ATLAS_GAME_FH5), "FH5") == 0 && std::strcmp(atlas_game_name(ATLAS_GAME_FH6), "FH6") == 0 &&
        std::strcmp(atlas_game_name(ATLAS_GAME_FM2023), "FM2023") == 0);
  for (int bad : {-1, 3, 100, INT_MIN, INT_MAX}) CHECK(atlas_game_name(bad) == nullptr);
  CHECK(std::strcmp(atlas_feature_name(ATLAS_FEATURE_GRIP_STREET_TUNE), "grip_street_tune") == 0);
  CHECK(std::strcmp(atlas_feature_name(ATLAS_FEATURE_LAP_ANALYTICS), "lap_analytics") == 0 &&
        atlas_feature_name(ATLAS_FEATURE_COUNT) == nullptr && atlas_feature_name(-1) == nullptr);
  CHECK(std::strcmp(atlas_evidence_name(ATLAS_EVIDENCE_UNCONFIRMED_FIXTURE), "unconfirmed_fixture") == 0 &&
        atlas_evidence_name(99) == nullptr);
  CHECK(std::strcmp(atlas_range_field_name(ATLAS_RANGE_CASTER), "caster") == 0 && atlas_range_field_name(11) == nullptr && atlas_range_field_name(-1) == nullptr);
  // The C enums must equal the C++ enumerations they mirror.
  CHECK(ATLAS_FEATURE_COUNT == static_cast<int>(atlas::adapters::Feature::Count) && ATLAS_RANGE_COUNT == atlas::adapters::kRangeFieldCount);
  for (int f = 0; f < ATLAS_FEATURE_COUNT; ++f) CHECK(std::strcmp(atlas_feature_name(f), atlas::adapters::feature_name(static_cast<atlas::adapters::Feature>(f))) == 0);
  for (int f = 0; f < ATLAS_RANGE_COUNT; ++f) CHECK(std::strcmp(atlas_range_field_name(f), atlas::adapters::range_field_name(static_cast<atlas::adapters::RangeField>(f))) == 0);
}

void adapter_info_reports_evidence_and_capabilities() {
  for (int g = 0; g < ATLAS_GAME_COUNT; ++g) {
    atlas_adapter_info info; std::memset(&info, 0xAB, sizeof info); info.struct_size = static_cast<int>(sizeof info);
    char err[64] = {};
    CHECK(atlas_adapter_get_info(g, &info, err, sizeof err) == 1);
    CHECK(info.struct_size == static_cast<int>(sizeof info) && info.game == g);
    CHECK(std::strcmp(info.game_name, atlas_game_name(g)) == 0 && info.ranges_verified == 0 && info.catalog_evidence == ATLAS_EVIDENCE_MISSING);
    atlas::adapters::GameAdapter a{}; std::string e; CHECK(atlas::adapters::make_adapter(static_cast<atlas::adapters::GameId>(g), a, e));
    for (int f = 0; f < ATLAS_RANGE_COUNT; ++f) {
      CHECK(info.range_evidence[f] == ATLAS_EVIDENCE_UNCONFIRMED_FIXTURE);
      double lo = 0, hi = 0; atlas::adapters::range_limits(a.grip_street_ranges, static_cast<atlas::adapters::RangeField>(f), lo, hi);
      CHECK(bits(info.range_min[f]) == bits(lo) && bits(info.range_max[f]) == bits(hi));
    }
    CHECK((info.feature_mask & (1u << ATLAS_FEATURE_GRIP_STREET_TUNE)) && (info.feature_mask & (1u << ATLAS_FEATURE_SHARE_STRING)));
    CHECK(!(info.feature_mask & (1u << ATLAS_FEATURE_LAP_ANALYTICS)) && !(info.feature_mask & (1u << ATLAS_FEATURE_CATALOG_LOOKUP)));
  }
  atlas_adapter_info info{}; char err[64] = {};
  info.struct_size = static_cast<int>(sizeof info);
  for (int bad : {-1, 3, 99}) { CHECK(atlas_adapter_get_info(bad, &info, err, sizeof err) == 0 && contains(err, "FH5")); }
  CHECK(atlas_adapter_get_info(0, nullptr, err, sizeof err) == 0 && err[0] != '\0');
  // struct_size rules: not set -> error; smaller struct -> partial write only; larger struct -> tail untouched.
  atlas_adapter_info zero{}; CHECK(atlas_adapter_get_info(0, &zero, err, sizeof err) == 0 && contains(err, "struct_size"));
  { unsigned char raw[sizeof(atlas_adapter_info)]; std::memset(raw, 0xCD, sizeof raw);
    atlas_adapter_info* p = reinterpret_cast<atlas_adapter_info*>(raw); p->struct_size = 24;   // only struct_size, game, game_name
    CHECK(atlas_adapter_get_info(2, p, err, sizeof err) == 1 && p->struct_size == 24 && p->game == 2 && std::strcmp(p->game_name, "FM2023") == 0);
    CHECK(raw[24] == 0xCD && raw[sizeof raw - 1] == 0xCD); }
  { std::vector<unsigned char> big(sizeof(atlas_adapter_info) + 64, 0xEE);
    atlas_adapter_info* p = reinterpret_cast<atlas_adapter_info*>(big.data()); p->struct_size = static_cast<int>(big.size());
    CHECK(atlas_adapter_get_info(0, p, err, sizeof err) == 1 && big.back() == 0xEE && big[sizeof(atlas_adapter_info)] == 0xEE); }
}

void compose_per_game() {
  auto in = car(); atlas_phase2_tune v1{}, v2{}; char err[96] = {}, notes[512] = {};
  CHECK(atlas_phase2_compose_grip_street(&in, &v1, err, sizeof err) == 1);
  CHECK(atlas_compose_grip_street(ATLAS_GAME_FH5, 0, &in, &v2, notes, sizeof notes, err, sizeof err) == 1);
  CHECK(std::memcmp(&v1, &v2, sizeof v1) == 0);                    // identical to the version-1 call for FH5
  CHECK(v2.adjusted_count == 6 && std::count(notes, notes + std::strlen(notes), '\n') == 5);
  CHECK(contains(notes, "spring_front adjusted to configured range limit"));
  for (int g : {ATLAS_GAME_FH6, ATLAS_GAME_FM2023}) { atlas_phase2_tune t{}; CHECK(atlas_compose_grip_street(g, 0, &in, &t, nullptr, 0, nullptr, 0) == 1); }
  // Refuse-unverified: every game is currently fixture-only, so production use is refused and the output zeroed.
  for (int g = 0; g < ATLAS_GAME_COUNT; ++g) {
    atlas_phase2_tune t; std::memset(&t, 0xAB, sizeof t); char e[160] = {}; char n[16]; std::memset(n, 'X', sizeof n);
    CHECK(atlas_compose_grip_street(g, ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES, &in, &t, n, sizeof n, e, sizeof e) == 0);
    CHECK(contains(e, "not verified") && contains(e, atlas_game_name(g)));
    atlas_phase2_tune zero; std::memset(&zero, 0, sizeof zero); CHECK(std::memcmp(&t, &zero, sizeof t) == 0 && n[0] == '\0');
  }
  CHECK(atlas_compose_grip_street(0, 2, &in, &v2, nullptr, 0, err, sizeof err) == 0 && contains(err, "flags"));
  CHECK(atlas_compose_grip_street(0, 0x80000000u, &in, &v2, nullptr, 0, err, sizeof err) == 0);
  CHECK(atlas_compose_grip_street(7, 0, &in, &v2, nullptr, 0, err, sizeof err) == 0 && contains(err, "FH5"));
  CHECK(atlas_compose_grip_street(0, 0, nullptr, &v2, nullptr, 0, err, sizeof err) == 0 && atlas_compose_grip_street(0, 0, &in, nullptr, nullptr, 0, err, sizeof err) == 0);
  auto bad = in; bad.mass_kg = kNaN; CHECK(atlas_compose_grip_street(0, 0, &bad, &v2, nullptr, 0, err, sizeof err) == 0 && contains(err, "mass_kg"));
  bad = in; bad.drivetrain = 9; CHECK(atlas_compose_grip_street(0, 0, &bad, &v2, nullptr, 0, err, sizeof err) == 0);
  for (std::size_t size : {1u, 2u, 7u, 40u}) {   // notes truncation keeps a terminator inside the buffer
    char* buf = static_cast<char*>(std::malloc(size)); std::memset(buf, 'X', size);
    CHECK(atlas_compose_grip_street(0, 0, &in, &v2, buf, size, nullptr, 0) == 1 && std::memchr(buf, '\0', size) != nullptr);
    std::free(buf);
  }
}

void gearing_and_aero() {
  atlas_gearing_input in{}; in.struct_size = sizeof in; in.gear_count = 6; in.drivetrain = 1;
  in.redline_rpm = 7000.0; in.tire_diameter_m = 0.65; in.target_speed_kph = 260.0; in.torque_nm = 320.0;
  atlas_gearing_output out{}; out.struct_size = sizeof out; char err[96] = {};
  CHECK(atlas_gearing_solve(ATLAS_GAME_FH5, &in, &out, err, sizeof err) == 1);
  atlas::phase3::GearingOutput ref{}; std::string e;
  CHECK(atlas::phase3::solve_gearing({7000.0, 0.65, 6, 260.0, 320.0, atlas::phase2::Drivetrain::RWD}, ref, e));
  CHECK(out.gear_count == 6 && bits(out.final_drive) == bits(ref.final_drive) && bits(out.predicted_top_speed_kph) == bits(ref.predicted_top_speed_kph));
  for (int i = 0; i < 6; ++i) CHECK(bits(out.ratios[i]) == bits(ref.ratios[i]));
  for (int i = 1; i < 6; ++i) CHECK(out.ratios[i] < out.ratios[i - 1]);
  for (int field = 0; field < 4; ++field) for (double bad : {kNaN, std::numeric_limits<double>::infinity(), -1.0}) {
    auto b = in; double* slots[] = {&b.redline_rpm, &b.tire_diameter_m, &b.target_speed_kph, &b.torque_nm}; *slots[field] = bad;
    atlas_gearing_output o{}; o.struct_size = sizeof o; CHECK(atlas_gearing_solve(0, &b, &o, err, sizeof err) == 0 && err[0] != '\0');
  }
  for (int gears : {-1, 0, 1, 9}) { auto b = in; b.gear_count = gears; atlas_gearing_output o{}; o.struct_size = sizeof o; CHECK(atlas_gearing_solve(0, &b, &o, err, sizeof err) == 0); }
  { auto b = in; b.drivetrain = 5; atlas_gearing_output o{}; o.struct_size = sizeof o; CHECK(atlas_gearing_solve(0, &b, &o, err, sizeof err) == 0); }
  { auto b = in; b.reserved = 1; atlas_gearing_output o{}; o.struct_size = sizeof o; CHECK(atlas_gearing_solve(0, &b, &o, err, sizeof err) == 0 && contains(err, "reserved")); }
  { auto b = in; b.struct_size = 8; atlas_gearing_output o{}; o.struct_size = sizeof o; CHECK(atlas_gearing_solve(0, &b, &o, err, sizeof err) == 0 && contains(err, "struct_size")); }
  { atlas_gearing_output o{}; CHECK(atlas_gearing_solve(0, &in, &o, err, sizeof err) == 0 && contains(err, "struct_size")); }
  CHECK(atlas_gearing_solve(5, &in, &out, err, sizeof err) == 0 && atlas_gearing_solve(0, nullptr, &out, err, sizeof err) == 0 && atlas_gearing_solve(0, &in, nullptr, err, sizeof err) == 0);
  { atlas_gearing_output o; std::memset(&o, 0xAB, sizeof o); o.struct_size = sizeof o; auto b = in; b.redline_rpm = kNaN;
    CHECK(atlas_gearing_solve(0, &b, &o, nullptr, 0) == 0); atlas_gearing_output z; std::memset(&z, 0, sizeof z); z.struct_size = sizeof z; CHECK(std::memcmp(&o, &z, sizeof o) == 0); }  // zeroed on failure, struct_size kept

  auto v = car(); v.adjustable_aero = 1; atlas_aero_output a{}; a.struct_size = sizeof a;
  CHECK(atlas_aero_solve(ATLAS_GAME_FM2023, &v, 200.0, &a, err, sizeof err) == 1);
  atlas::phase3::AeroOutput ra{}; CHECK(atlas::phase3::solve_aero({1500.0, 0.52, 2.7, 1.6, 0.65, atlas::phase2::Drivetrain::RWD, true, 220.0, 320.0}, 200.0, ra, e));
  CHECK(a.active == 1 && bits(a.front_downforce_n) == bits(ra.front_downforce_n) && bits(a.rear_downforce_n) == bits(ra.rear_downforce_n));
  v.adjustable_aero = 0; CHECK(atlas_aero_solve(0, &v, 200.0, &a, err, sizeof err) == 1 && a.active == 0 && a.front_downforce_n == 0.0 && a.rear_downforce_n == 0.0);
  CHECK(atlas_aero_solve(0, &v, kNaN, &a, err, sizeof err) == 0 && atlas_aero_solve(0, &v, 0.0, &a, err, sizeof err) == 0 && atlas_aero_solve(0, &v, 1e9, &a, err, sizeof err) == 0);
  auto bad = v; bad.mass_kg = kNaN; CHECK(atlas_aero_solve(0, &bad, 200.0, &a, err, sizeof err) == 0 && contains(err, "mass_kg"));
}

// ---- share strings ----
void fill_header(atlas_share_header& h) {
  std::memset(&h, 0, sizeof h); h.struct_size = sizeof h; h.note_count = 5;
  std::strcpy(h.game, "FH5"); std::strcpy(h.car_id, "car-ref"); std::strcpy(h.engine_version, "1"); std::strcpy(h.catalog_version, "cat-ref");
  const double v[21] = {1.0, -0.0, 5e-324, 1.7976931348623157e308, 2.2250738585072014e-308, 0.1, 100.0, -3.5, 255.5, 1e-9, -1e-300, 123456789.125, 0.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0};
  std::memcpy(h.values, v, sizeof v);
}
bool golden(std::string& line) { std::ifstream f(std::string(ATLAS_SOURCE_DIR) + "/tests/golden/at1-reference-tune.txt", std::ios::binary); return static_cast<bool>(std::getline(f, line)); }

void share_encode_matches_the_reference_vector() {
  atlas_share_header h; fill_header(h);
  const char note0[] = "adjusted to configured range limit", note2[] = "\xc3\xa9", note3[] = "a,b|c", note4[] = {0, '\xff', '\n'};
  const char* notes[5] = {note0, "", note2, note3, note4};
  const std::size_t lens[5] = {sizeof(note0) - 1, 0, 2, 5, 3};
  std::string expected; CHECK(golden(expected));
  char err[96] = {}; std::size_t needed = 0;
  CHECK(atlas_share_encode(&h, notes, lens, nullptr, 0, &needed, err, sizeof err) == 0 && needed == expected.size() && contains(err, "too small"));
  std::vector<char> buf(needed + 1, 'X');
  CHECK(atlas_share_encode(&h, notes, lens, buf.data(), needed, nullptr, err, sizeof err) == 0 && buf[0] == 'X');   // no room for the NUL: nothing written
  CHECK(atlas_share_encode(&h, notes, lens, buf.data(), buf.size(), &needed, err, sizeof err) == 1);
  CHECK(std::string(buf.data()) == expected && buf[needed] == '\0');
}

void share_decode_round_trip_and_handles() {
  std::string text; CHECK(golden(text));
  atlas_share_decoded* h = reinterpret_cast<atlas_share_decoded*>(0x1); atlas_share_header hdr; std::memset(&hdr, 0xAB, sizeof hdr); hdr.struct_size = sizeof hdr; char err[96] = {};
  std::vector<char> exact(text.begin(), text.end());   // not NUL-terminated: length-delimited input
  CHECK(atlas_share_decode(exact.data(), exact.size(), &h, &hdr, err, sizeof err) == 1 && h != nullptr);
  CHECK(hdr.note_count == 5 && std::strcmp(hdr.game, "FH5") == 0 && std::strcmp(hdr.car_id, "car-ref") == 0 && std::strcmp(hdr.catalog_version, "cat-ref") == 0);
  CHECK(bits(hdr.values[1]) == 0x8000000000000000ULL && bits(hdr.values[2]) == 1ULL && bits(hdr.values[3]) == 0x7fefffffffffffffULL);
  char buf[64]; std::size_t len = 99;
  CHECK(atlas_share_decoded_note(h, 0, buf, sizeof buf, &len) == 1 && len == 34 && std::memcmp(buf, "adjusted to configured range limit", 34) == 0);
  CHECK(atlas_share_decoded_note(h, 1, buf, sizeof buf, &len) == 1 && len == 0);
  CHECK(atlas_share_decoded_note(h, 4, buf, sizeof buf, &len) == 1 && len == 3 && buf[0] == 0 && buf[1] == '\xff' && buf[2] == '\n');   // raw bytes incl. NUL
  char small[4]; std::memset(small, 'X', sizeof small); len = 0;
  CHECK(atlas_share_decoded_note(h, 0, small, 4, &len) == 1 && len == 34 && std::memcmp(small, "adju", 4) == 0);   // truncated copy, full length reported
  CHECK(atlas_share_decoded_note(h, 0, nullptr, 0, &len) == 1 && len == 34 && atlas_share_decoded_note(h, 3, buf, sizeof buf, nullptr) == 1);
  for (int bad : {-1, 5, 6, INT_MAX, INT_MIN}) CHECK(atlas_share_decoded_note(h, bad, buf, sizeof buf, &len) == 0);
  CHECK(atlas_share_decoded_note(nullptr, 0, buf, sizeof buf, &len) == 0);
  atlas_share_decoded_free(h); atlas_share_decoded_free(nullptr);
  // header is optional
  CHECK(atlas_share_decode(text.data(), text.size(), &h, nullptr, nullptr, 0) == 1); atlas_share_decoded_free(h);
  // failures: handle NULL, error text, header untouched
  const std::string bad_inputs[] = {"", "AT1", "AT2|FH5|c|1|v|" + text.substr(text.find('|', 32)), "garbage", text + "\n", text.substr(0, text.size() - 1) + "zz",
                                    std::string(text.size(), '|'), std::string(2 * 1024 * 1024, 'a')};
  for (const std::string& s : bad_inputs) {
    atlas_share_header untouched; std::memset(&untouched, 0x5A, sizeof untouched); untouched.struct_size = sizeof untouched;
    atlas_share_header copy = untouched; atlas_share_decoded* hh = reinterpret_cast<atlas_share_decoded*>(0x1); char e[96] = {};
    CHECK(atlas_share_decode(s.data(), s.size(), &hh, &untouched, e, sizeof e) == 0 && hh == nullptr && e[0] != '\0' && std::memcmp(&untouched, &copy, sizeof copy) == 0);
  }
  CHECK(atlas_share_decode(text.data(), text.size(), nullptr, &hdr, err, sizeof err) == 0 && atlas_share_decode(nullptr, 5, &h, &hdr, err, sizeof err) == 0 && h == nullptr);
  { atlas_share_header zero{}; CHECK(atlas_share_decode(text.data(), text.size(), &h, &zero, err, sizeof err) == 0 && contains(err, "struct_size") && h == nullptr); }
  { unsigned char raw[sizeof(atlas_share_header)]; std::memset(raw, 0xCD, sizeof raw); atlas_share_header* p = reinterpret_cast<atlas_share_header*>(raw); p->struct_size = 8;
    CHECK(atlas_share_decode(text.data(), text.size(), &h, p, err, sizeof err) == 1 && p->struct_size == 8 && p->note_count == 5 && raw[8] == 0xCD); atlas_share_decoded_free(h); }
}

void share_encode_validation() {
  atlas_share_header h; fill_header(h); h.note_count = 0; char err[96] = {}; char out[2048]; std::size_t needed = 0;
  CHECK(atlas_share_encode(&h, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 1 && std::strncmp(out, "AT1|FH5|car-ref|1|cat-ref|", 26) == 0 && out[needed - 1] == '-');
  { auto b = h; b.note_count = -1; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; b.note_count = 257; std::vector<const char*> n(257, "x"); std::vector<std::size_t> l(257, 1); CHECK(atlas_share_encode(&b, n.data(), l.data(), out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; b.note_count = 1; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0 && contains(err, "notes")); }
  { auto b = h; b.note_count = 1; const char* n[1] = {nullptr}; const std::size_t l[1] = {3}; CHECK(atlas_share_encode(&b, n, l, out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; b.note_count = 1; const char* n[1] = {nullptr}; const std::size_t l[1] = {0}; CHECK(atlas_share_encode(&b, n, l, out, sizeof out, &needed, err, sizeof err) == 1); }  // empty note may be NULL
  { auto b = h; b.note_count = 1; std::string big(4097, 'z'); const char* n[1] = {big.c_str()}; const std::size_t l[1] = {big.size()}; CHECK(atlas_share_encode(&b, n, l, out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; std::memset(b.game, 'g', sizeof b.game); CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0 && contains(err, "game")); }   // not NUL-terminated
  { auto b = h; b.car_id[0] = '\0'; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; std::strcpy(b.car_id, "a|b"); CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0); }
  { auto b = h; b.values[3] = kNaN; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0 && contains(err, "finite")); }
  { auto b = h; b.reserved[2] = 1; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0 && contains(err, "reserved")); }
  { auto b = h; b.struct_size = 100; CHECK(atlas_share_encode(&b, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0 && contains(err, "struct_size")); }
  CHECK(atlas_share_encode(nullptr, nullptr, nullptr, out, sizeof out, &needed, err, sizeof err) == 0);
  { auto b = h; b.note_count = 0; CHECK(atlas_share_encode(&b, nullptr, nullptr, nullptr, 0, nullptr, err, sizeof err) == 0 && contains(err, "too small")); }
}

std::uint32_t g_state = 0xABCDEF01u;
std::uint32_t next() { g_state ^= g_state << 13u; g_state ^= g_state >> 17u; g_state ^= g_state << 5u; return g_state; }
void share_round_trip_property() {
  for (int iter = 0; iter < 1500; ++iter) {
    atlas_share_header h; fill_header(h);
    for (double& v : h.values) { double x; do { std::uint64_t u = (static_cast<std::uint64_t>(next()) << 32u) | next(); std::memcpy(&x, &u, sizeof x); } while (!std::isfinite(x)); v = x; }
    h.note_count = static_cast<int>(next() % 6u);
    std::vector<std::string> store(static_cast<std::size_t>(h.note_count)); std::vector<const char*> ptr; std::vector<std::size_t> len;
    for (auto& s : store) { s.assign(next() % 50u, '\0'); for (char& c : s) c = static_cast<char>(next() & 255u); ptr.push_back(s.data()); len.push_back(s.size()); }
    std::size_t needed = 0; char err[96] = {};
    CHECK(atlas_share_encode(&h, ptr.data(), len.data(), nullptr, 0, &needed, err, sizeof err) == 0);
    std::vector<char> text(needed + 1);
    CHECK(atlas_share_encode(&h, ptr.data(), len.data(), text.data(), text.size(), nullptr, err, sizeof err) == 1);
    atlas_share_decoded* d = nullptr; atlas_share_header back; std::memset(&back, 0, sizeof back); back.struct_size = sizeof back;
    CHECK(atlas_share_decode(text.data(), needed, &d, &back, err, sizeof err) == 1 && d != nullptr);
    CHECK(back.note_count == h.note_count && std::memcmp(back.values, h.values, sizeof h.values) == 0);
    for (int i = 0; i < h.note_count; ++i) {
      std::vector<char> nb(store[static_cast<std::size_t>(i)].size() + 1); std::size_t nl = 0;
      CHECK(atlas_share_decoded_note(d, i, nb.data(), nb.size(), &nl) == 1 && nl == store[static_cast<std::size_t>(i)].size() && std::memcmp(nb.data(), store[static_cast<std::size_t>(i)].data(), nl) == 0);
    }
    atlas_share_decoded_free(d);
  }
}
}  // namespace

int main() {
  versions_and_names();
  adapter_info_reports_evidence_and_capabilities();
  compose_per_game();
  gearing_and_aero();
  share_encode_matches_the_reference_vector();
  share_decode_round_trip_and_handles();
  share_encode_validation();
  share_round_trip_property();
  return atlas_test::finish("abi_v2_tests");
}
