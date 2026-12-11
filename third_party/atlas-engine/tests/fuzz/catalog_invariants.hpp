// Invariants shared by the catalog libFuzzer target and the deterministic CTest replay harness.
// check_catalog_input() aborts (reporting which invariant broke) when the catalog code misbehaves.
#pragma once
#include "catalog.hpp"
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

namespace atlas_fuzz {
[[noreturn]] inline void broken(const char* what) { std::fprintf(stderr, "catalog invariant violated: %s\n", what); std::abort(); }

inline void check_catalog_input(const std::uint8_t* data, std::size_t size) {
  using namespace atlas::m3;
  Catalog c; std::string e;
  if (load_json(std::string(reinterpret_cast<const char*>(data), size), c, e)) {
    std::vector<std::uint8_t> bin; std::string e2;
    if (!write_binary(c, bin, e2)) broken("load_json accepted a catalog that write_binary refuses");
    Catalog back;
    if (!load_binary(bin.data(), bin.size(), back, e2)) broken("write_binary output rejected by load_binary");
    if (back.vehicles.size() != c.vehicles.size() || back.game != c.game || back.version != c.version || back.patch != c.patch) broken("binary round trip changed the catalog");
    std::vector<std::uint8_t> again;
    if (!write_binary(back, again, e2) || again != bin) broken("binary format is not canonical");
  } else if (e.empty()) {
    broken("load_json failed without an error message");
  }
  Catalog b; std::string e3;
  if (load_binary(data, size, b, e3)) {
    std::vector<std::uint8_t> again; std::string e4;
    if (!write_binary(b, again, e4)) broken("load_binary accepted a catalog that write_binary refuses");
    if (again.size() != size || (size > 0 && std::memcmp(again.data(), data, size) != 0)) broken("accepted ATC2 input is not canonical");
  } else if (e3.empty()) {
    broken("load_binary failed without an error message");
  }
}
}  // namespace atlas_fuzz
