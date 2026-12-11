#!/usr/bin/env bash
# Reproducible validation matrix for the ATLAS-D.B.P engine.
#   scripts/validate.sh <config> [<config> ...]        (or: scripts/validate.sh all)
# Each configuration is configured, built and tested in its own build directory under
# $ATLAS_VALIDATE_DIR (default: <repo>/build-validate), and one RESULT line is printed:
#   RESULT <config> ctest=<passed>/<total> checks=<n> failures=<n>
# Host configurations need cmake, ninja, g++, clang++ (+ libc++ for *-libcxx), aarch64/armhf/s390x
# cross toolchains and qemu-user for the cross-* configurations (Debian/Ubuntu package names:
# g++-aarch64-linux-gnu g++-arm-linux-gnueabihf g++-s390x-linux-gnu qemu-user libc++-dev libc++abi-dev).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${ATLAS_VALIDATE_DIR:-$ROOT/build-validate}"
SAN="-fsanitize=address,undefined -fno-omit-frame-pointer -fno-sanitize-recover=all"
ALL="gcc-debug gcc-release gcc-release-haswell gcc-asan-ubsan clang-debug clang-release clang-asan-ubsan clang-libcxx-release clang-libcxx-asan-ubsan cross-aarch64 cross-armhf cross-s390x"

run_config() {
  local name="$1" dir="$OUT/$1"; local -a args=(-G Ninja -DATLAS_BUILD_TESTS=ON)
  case "$name" in
    gcc-debug)               args+=(-DCMAKE_CXX_COMPILER=g++ -DCMAKE_C_COMPILER=gcc -DCMAKE_BUILD_TYPE=Debug) ;;
    gcc-release)             args+=(-DCMAKE_CXX_COMPILER=g++ -DCMAKE_C_COMPILER=gcc -DCMAKE_BUILD_TYPE=Release) ;;
    gcc-release-haswell)     args+=(-DCMAKE_CXX_COMPILER=g++ -DCMAKE_C_COMPILER=gcc -DCMAKE_BUILD_TYPE=Release "-DCMAKE_CXX_FLAGS=-march=haswell" "-DCMAKE_C_FLAGS=-march=haswell") ;;
    gcc-asan-ubsan)          args+=(-DCMAKE_CXX_COMPILER=g++ -DCMAKE_C_COMPILER=gcc -DCMAKE_BUILD_TYPE=Debug "-DCMAKE_CXX_FLAGS=$SAN" "-DCMAKE_C_FLAGS=$SAN" "-DCMAKE_EXE_LINKER_FLAGS=$SAN") ;;
    clang-debug)             args+=(-DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Debug) ;;
    clang-release)           args+=(-DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Release) ;;
    clang-asan-ubsan)        args+=(-DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Debug "-DCMAKE_CXX_FLAGS=$SAN" "-DCMAKE_C_FLAGS=$SAN" "-DCMAKE_EXE_LINKER_FLAGS=$SAN") ;;
    clang-libcxx-release)    args+=(-DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Release "-DCMAKE_CXX_FLAGS=-stdlib=libc++" "-DCMAKE_EXE_LINKER_FLAGS=-stdlib=libc++") ;;
    clang-libcxx-asan-ubsan) args+=(-DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Debug "-DCMAKE_CXX_FLAGS=-stdlib=libc++ $SAN" "-DCMAKE_C_FLAGS=$SAN" "-DCMAKE_EXE_LINKER_FLAGS=-stdlib=libc++ $SAN") ;;
    cross-aarch64)           args+=(-DCMAKE_TOOLCHAIN_FILE="$ROOT/cmake/toolchains/aarch64-linux-gnu-qemu.cmake" -DCMAKE_BUILD_TYPE=Release) ;;
    cross-armhf)             args+=(-DCMAKE_TOOLCHAIN_FILE="$ROOT/cmake/toolchains/arm-linux-gnueabihf-qemu.cmake" -DCMAKE_BUILD_TYPE=Release) ;;
    cross-s390x)             args+=(-DCMAKE_TOOLCHAIN_FILE="$ROOT/cmake/toolchains/s390x-linux-gnu-qemu.cmake" -DCMAKE_BUILD_TYPE=Release) ;;
    *) echo "unknown configuration: $name"; return 2 ;;
  esac
  rm -rf "$dir"; mkdir -p "$dir"
  if ! cmake -S "$ROOT" -B "$dir" "${args[@]}" >"$dir/configure.log" 2>&1; then echo "RESULT $name CONFIGURE-FAILED (see $dir/configure.log)"; return 1; fi
  if ! cmake --build "$dir" >"$dir/build.log" 2>&1; then echo "RESULT $name BUILD-FAILED (see $dir/build.log)"; return 1; fi
  ctest --test-dir "$dir" -V -j4 --timeout 1200 >"$dir/ctest.log" 2>&1
  local summary passed total checks failures
  summary="$(grep -E "tests passed, .* tests failed out of|tests passed out of" "$dir/ctest.log" | tail -1)"
  total="$(grep -oE 'out of [0-9]+' <<<"$summary" | grep -oE '[0-9]+')"
  failed="$(grep -oE '[0-9]+ tests failed' <<<"$summary" | grep -oE '^[0-9]+')"; failed="${failed:-0}"
  passed=$(( ${total:-0} - failed ))
  checks="$(grep -oE '[0-9]+ checks, [0-9]+ failures' "$dir/ctest.log" | awk '{c+=$1; f+=$3} END {print c+0}')"
  failures="$(grep -oE '[0-9]+ checks, [0-9]+ failures' "$dir/ctest.log" | awk '{f+=$3} END {print f+0}')"
  echo "RESULT $name ctest=$passed/${total:-?} checks=$checks failures=$failures"
}

[ $# -gt 0 ] || { echo "usage: $0 <config>... | all   (configs: $ALL)"; exit 2; }
[ "$1" = all ] && set -- $ALL
rc=0; for c in "$@"; do run_config "$c" || rc=1; done; exit $rc
