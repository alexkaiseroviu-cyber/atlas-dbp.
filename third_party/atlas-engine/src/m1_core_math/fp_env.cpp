#include "fp_env.hpp"
namespace atlas::m1 {
namespace {
#if defined(__GNUC__) || defined(__clang__)
__attribute__((noinline))
#elif defined(_MSC_VER)
__declspec(noinline)
#endif
double mul_add(double a, double b, double c) { return a * b + c; }
}
bool fp_contraction_disabled() {
  // a*b = 1 - 2^-60 exactly. Rounded to double it is 1.0, so a*b + (-1) == 0 when every operation
  // rounds separately; a fused multiply-add keeps the exact product and yields -2^-60.
  volatile double a = 1.0 + 0x1p-30, b = 1.0 - 0x1p-30, c = -1.0;
  return mul_add(a, b, c) == 0.0;
}
}
