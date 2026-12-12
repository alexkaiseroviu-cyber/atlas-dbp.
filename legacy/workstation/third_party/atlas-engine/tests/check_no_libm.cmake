# Fails if engine sources call libm transcendental functions, whose last-bit results differ between
# libm implementations (glibc, bionic, Apple libm, MSVC CRT) and would break bit-exact determinism.
# Allowed: + - * / sqrt round floor ceil fabs fmin fmax isfinite isnan comparisons.
file(GLOB_RECURSE SOURCES "${SRC_DIR}/src/*.cpp" "${SRC_DIR}/src/*.hpp" "${SRC_DIR}/include/*.h")
set(FORBIDDEN "pow|powf|exp|exp2|expm1|log|log2|log10|log1p|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|cbrt|hypot|fma|erf|tgamma|lgamma|fmod|remainder|ldexp|frexp|nextafter")
set(FAILED FALSE)
foreach(F ${SOURCES})
  file(READ "${F}" TEXT)
  string(REGEX REPLACE "//[^\n]*" "" TEXT "${TEXT}")
  string(REGEX MATCHALL "(std::|::|[^A-Za-z0-9_.>])(${FORBIDDEN})[ ]*\\(" HITS "${TEXT}")
  if(HITS)
    message(SEND_ERROR "libm call(s) in ${F}: ${HITS}")
    set(FAILED TRUE)
  endif()
endforeach()
if(NOT FAILED)
  list(LENGTH SOURCES N)
  message(STATUS "no libm transcendental calls in ${N} engine source files")
endif()
