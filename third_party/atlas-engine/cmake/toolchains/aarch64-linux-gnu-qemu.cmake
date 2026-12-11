# Validation-only toolchain: cross-compiles for aarch64 Linux and runs the tests under qemu-user.
# This is NOT an iOS or Android build. It exercises the same CPU architecture (arm64) and the
# cross-compilation code path (host-built catalog compiler, FMA-contraction control) on a Linux host.
#   cmake -S . -B build-a64 -G Ninja -DCMAKE_TOOLCHAIN_FILE=cmake/toolchains/aarch64-linux-gnu-qemu.cmake \
#         -DATLAS_BUILD_TESTS=ON -DCMAKE_BUILD_TYPE=Release
# Requires: g++-aarch64-linux-gnu, qemu-user (Debian/Ubuntu package names).
set(CMAKE_SYSTEM_NAME Linux)
set(CMAKE_SYSTEM_PROCESSOR aarch64)
set(CMAKE_C_COMPILER aarch64-linux-gnu-gcc)
set(CMAKE_CXX_COMPILER aarch64-linux-gnu-g++)
set(CMAKE_FIND_ROOT_PATH /usr/aarch64-linux-gnu)
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_CROSSCOMPILING_EMULATOR qemu-aarch64 -L /usr/aarch64-linux-gnu)
