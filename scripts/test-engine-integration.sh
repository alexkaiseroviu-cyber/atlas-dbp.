#!/usr/bin/env bash
# Legacy ATLAS-D.B.P vehicle engine tests (preserved under legacy/workstation).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LEGACY="$ROOT/legacy/workstation"
command -v cmake >/dev/null || { echo 'cmake is required' >&2; exit 2; }
command -v ctest >/dev/null || { echo 'ctest is required' >&2; exit 2; }
# Use legacy-specific build dirs so pre-pivot CMake caches do not conflict.
cmake -S "$LEGACY/third_party/atlas-engine" -B "$ROOT/build/legacy-engine" \
  -DCMAKE_BUILD_TYPE=Release -DATLAS_BUILD_TESTS=ON -DATLAS_STRICT_WARNINGS=ON
cmake --build "$ROOT/build/legacy-engine" --parallel
ctest --test-dir "$ROOT/build/legacy-engine" --output-on-failure
cmake -S "$LEGACY/tests/native" -B "$ROOT/build/legacy-app-engine-contract" \
  -DCMAKE_BUILD_TYPE=Release -DATLAS_STRICT_WARNINGS=ON
cmake --build "$ROOT/build/legacy-app-engine-contract" --parallel
ctest --test-dir "$ROOT/build/legacy-app-engine-contract" --output-on-failure
