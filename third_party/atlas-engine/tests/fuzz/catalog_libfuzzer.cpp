// libFuzzer entry for the catalog JSON parser and the ATC2 binary loader (see catalog_invariants.hpp).
#include "catalog_invariants.hpp"

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  if (size > (1U << 20)) return 0;
  atlas_fuzz::check_catalog_input(data, size);
  return 0;
}
