# Portability validation

Rule applied: a platform is "verified" only if the engine was compiled **and its tests were executed** for it here.

## Verified (compiled and tested; see `docs/BUILD-VALIDATION-REPORT.md`)
| Platform / toolchain | What was run | Limits of the evidence |
|---|---|---|
| Linux x86-64, GCC 13.3 and Clang 18.1.3 (libstdc++ and libc++), Debug/Release/ASan+UBSan, `-march=haswell` | 16/16 tests, ~531,000 checks | — |
| Linux aarch64, GCC 13.3 cross + qemu-user 8.2.2 | 16/16 tests, identical determinism digest, FMA-contraction detector both ways | emulator, not a device; glibc libm, not bionic/Apple libm |
| Linux armhf (32-bit ARM, VFPv4), GCC cross + qemu-user | 16/16 tests; 32-bit `size_t`/integer widths; v1 and v2 struct layouts asserted in pure C | emulator; this is **not** an Android armeabi-v7a build |
| Linux s390x (**big-endian**), GCC cross + qemu-user | 16/16 tests, identical digest; AT1/ATC2 formats byte-exact | emulator; proves no endianness assumption |

ABI checks: pure C11 translation unit includes the header, links against the static library and pins struct layout
(`atlas_c_abi_smoke`); integer widths (32- and 64-bit), alignment and endianness covered by the rows above.

## Blocked / not verified — exact blockers
| Platform | Status | Blocker |
|---|---|---|
| iOS arm64 device and simulators (Apple Clang, iOS SDK, static-library link, C ABI from Swift/Obj-C) | **not verified** | no macOS, Xcode or iOS SDK in this Linux environment; the Apple SDK cannot be obtained here. |
| Android arm64-v8a (NDK Clang, bionic, JNI link) and other ABIs | **not verified** | the NDK is not installed and its download host (`dl.google.com`) does not resolve from this sandbox's restricted network (`curl: (6) Could not resolve host`). |
| Windows / MSVC (`/fp:strict`, `/W4 /WX` branches in `CMakeLists.txt`) | **not verified** | no MSVC; those CMake branches are untested. |
| Real arm64 hardware, Apple libm / bionic libm | **not verified** | no device. Risk reduced (not eliminated) by banning libm transcendentals from engine code and by the bit-exact digest on glibc across 4 CPU architectures. |

## What the iOS/Android build will exercise (instructions — UNTESTED here)
```sh
# iOS device (arm64), library only. The catalog compiler is built automatically with the host (macOS) compiler.
cmake -S . -B build-ios -G Xcode -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT=iphoneos \
      -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=15.0
cmake --build build-ios --config Release --target atlas_engine
# iOS Simulator: -DCMAKE_OSX_SYSROOT=iphonesimulator -DCMAKE_OSX_ARCHITECTURES="arm64;x86_64"

# Android arm64-v8a (NDK r26+), library only.
cmake -S . -B build-android -G Ninja -DCMAKE_TOOLCHAIN_FILE=$ANDROID_NDK/build/cmake/android.toolchain.cmake \
      -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-24 -DCMAKE_BUILD_TYPE=Release
cmake --build build-android --target atlas_engine
```
Expectations to check once an SDK exists: Clang's default `-ffp-contract=on` must be overridden (the project passes
`-ffp-contract=off`); the library is position-independent for JNI; tests are off by default for cross builds (enable
`-DATLAS_BUILD_TESTS=ON` only with a runner, e.g. `adb shell` for Android; iOS needs a test host app); a prebuilt host
tool can be supplied with `-DATLAS_CATALOG_COMPILER=`. After building, run the determinism digest
(`atlas_determinism_tests --print`) on the device and compare with `tests/golden/determinism-digest.txt`.

## Floating-point rules that must hold on every platform
`FLT_EVAL_METHOD == 0` (use SSE2 on 32-bit x86), `-ffp-contract=off`, no `-ffast-math`, no libm transcendentals in engine
code. Violations fail at compile time or in `atlas_determinism_tests` / `atlas_no_libm_transcendentals`.

## Validation-only toolchain files
`cmake/toolchains/{aarch64-linux-gnu,arm-linux-gnueabihf,s390x-linux-gnu}-qemu.cmake` exist only to run the matrix above.
They are not iOS or Android toolchains.
