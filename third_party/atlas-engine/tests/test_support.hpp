// Minimal assertion harness shared by the unit tests.
// Unlike <cassert>, checks are never compiled out (NDEBUG-independent) and a
// failing check does not abort, so one run reports every failing expectation.
#pragma once
#include <cstdio>

namespace atlas_test {
inline int& check_count() { static int n = 0; return n; }
inline int& failure_count() { static int n = 0; return n; }
inline int finish(const char* suite) {
  std::printf("%s: %d checks, %d failures\n", suite, check_count(), failure_count());
  return failure_count() == 0 ? 0 : 1;
}
}  // namespace atlas_test

#define CHECK(expr)                                                              \
  do {                                                                           \
    ++atlas_test::check_count();                                                 \
    if (!(expr)) {                                                               \
      ++atlas_test::failure_count();                                             \
      std::fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #expr);       \
    }                                                                            \
  } while (0)
