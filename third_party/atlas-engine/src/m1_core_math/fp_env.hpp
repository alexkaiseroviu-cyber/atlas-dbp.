#pragma once
// Floating-point environment contract for deterministic results.
//
// The engine's results must be bit-identical on every supported platform. That requires
//  * IEEE-754 binary64 `double` with expression evaluation in double (no x87 extended precision),
//  * no fused multiply-add contraction (-ffp-contract=off, /fp:strict), and
//  * no libm transcendental functions in solver code (only +,-,*,/, sqrt, round, comparisons).
// The first requirement is enforced at compile time below; the second is checked at run time by
// atlas::m1::fp_contraction_disabled() (see tests/unit/determinism_tests.cpp); the third by the
// atlas_no_libm_transcendentals test.
#include <cfloat>
#include <limits>

#if defined(__FAST_MATH__) || defined(_M_FP_FAST)
#error "ATLAS engine must not be built with -ffast-math or /fp:fast: results would no longer be deterministic"
#endif

static_assert(std::numeric_limits<double>::is_iec559 && sizeof(double) == 8,
              "ATLAS engine requires IEEE-754 binary64 double");
static_assert(FLT_EVAL_METHOD == 0,
              "ATLAS engine requires FLT_EVAL_METHOD == 0 (no extended-precision intermediates; on 32-bit x86 use SSE2: -msse2 -mfpmath=sse)");

namespace atlas::m1 {
// True when the compiler that built the engine did not fuse a*b+c into one rounding step.
bool fp_contraction_disabled();
}
