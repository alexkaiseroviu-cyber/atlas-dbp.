#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENGINE="$ROOT/third_party/atlas-engine"
OUT="$ROOT/build/ios"
: "${IOS_DEPLOYMENT_TARGET:?Set IOS_DEPLOYMENT_TARGET from the generated Expo app target}"
command -v cmake >/dev/null || { echo 'cmake is required' >&2; exit 2; }
command -v xcodebuild >/dev/null || { echo 'xcodebuild is required; iOS artifacts must be built on macOS with Xcode' >&2; exit 2; }
command -v xcrun >/dev/null || { echo 'xcrun is required' >&2; exit 2; }

mkdir -p "$OUT"
HOST_TOOLS="$OUT/host-tools"
HOST_CATALOG_COMPILER="$HOST_TOOLS/bin/atlas_catalog_compiler"
cmake -S "$ENGINE" -B "$HOST_TOOLS" -G 'Unix Makefiles' \
  -DATLAS_HOST_TOOLS_ONLY=ON \
  -DATLAS_BUILD_TESTS=OFF -DATLAS_BUILD_BENCHMARKS=OFF -DATLAS_STRICT_WARNINGS=ON \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_RUNTIME_OUTPUT_DIRECTORY="$HOST_TOOLS/bin" \
  -DCMAKE_RUNTIME_OUTPUT_DIRECTORY_RELEASE="$HOST_TOOLS/bin"
cmake --build "$HOST_TOOLS" --config Release --target atlas_catalog_compiler
[[ -x "$HOST_CATALOG_COMPILER" ]] || { echo 'Host catalog compiler was not produced' >&2; exit 1; }

build_slice() {
  local name="$1" sdk="$2" archs="$3"
  cmake -S "$ENGINE" -B "$OUT/$name" -G Xcode \
    -DCMAKE_SYSTEM_NAME=iOS \
    -DCMAKE_OSX_SYSROOT="$sdk" \
    -DCMAKE_OSX_ARCHITECTURES="$archs" \
    -DCMAKE_OSX_DEPLOYMENT_TARGET="$IOS_DEPLOYMENT_TARGET" \
    -DCMAKE_BUILD_TYPE=Release \
    -DATLAS_CATALOG_COMPILER="$HOST_CATALOG_COMPILER" \
    -DATLAS_BUILD_TESTS=OFF -DATLAS_BUILD_BENCHMARKS=OFF -DATLAS_STRICT_WARNINGS=ON
  cmake --build "$OUT/$name" --config Release --target atlas_engine
  find "$OUT/$name" -type f -name 'libatlas_engine.a' -print -quit > "$OUT/$name/library-path.txt"
  [[ -s "$OUT/$name/library-path.txt" ]] || { echo "CMake did not produce libatlas_engine.a for $name" >&2; exit 1; }
}

build_slice device iphoneos arm64
build_slice simulator iphonesimulator 'arm64;x86_64'
DEVICE_LIB="$(cat "$OUT/device/library-path.txt")"
SIMULATOR_LIB="$(cat "$OUT/simulator/library-path.txt")"
mkdir -p "$OUT/include"
cp "$ENGINE/include/atlas_engine.h" "$OUT/include/"
cat > "$OUT/include/module.modulemap" <<'MAP'
module AtlasEngineCore {
  header "atlas_engine.h"
  export *
}
MAP
rm -rf "$OUT/AtlasEngine.xcframework"
xcodebuild -create-xcframework \
  -library "$DEVICE_LIB" -headers "$OUT/include" \
  -library "$SIMULATOR_LIB" -headers "$OUT/include" \
  -output "$OUT/AtlasEngine.xcframework"
python3 - "$OUT/AtlasEngine.xcframework" <<'PY'
import pathlib, plistlib, subprocess, sys
root = pathlib.Path(sys.argv[1])
with (root / 'Info.plist').open('rb') as f:
    info = plistlib.load(f)
libs = info.get('AvailableLibraries', [])
for platform, variant, required_arch in [('ios', None, 'arm64'), ('ios', 'simulator', 'arm64')]:
    match = [x for x in libs if x.get('SupportedPlatform') == platform and x.get('SupportedPlatformVariant') == variant]
    if len(match) != 1:
        raise SystemExit(f'Expected exactly one {platform} {variant or "device"} slice; found {len(match)}')
    lib = root / match[0]['LibraryIdentifier'] / match[0]['LibraryPath']
    archs = subprocess.check_output(['xcrun', 'lipo', '-archs', str(lib)], text=True).split()
    if required_arch not in archs:
        raise SystemExit(f'{lib}: missing required architecture {required_arch}: {archs}')
print('XCFramework plist and iOS device/simulator arm64 slices validated')
PY
printf 'Created and validated %s\n' "$OUT/AtlasEngine.xcframework"
