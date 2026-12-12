cmake_minimum_required(VERSION 3.16)
project(atlas_dbp_engine LANGUAGES C CXX)

# ---- options -----------------------------------------------------------------------------------
if(CMAKE_SOURCE_DIR STREQUAL CMAKE_CURRENT_SOURCE_DIR)
  set(ATLAS_IS_TOP_LEVEL ON)
else()
  set(ATLAS_IS_TOP_LEVEL OFF)
endif()
if(ATLAS_IS_TOP_LEVEL AND NOT CMAKE_CROSSCOMPILING)
  set(ATLAS_TESTS_DEFAULT ON)
else()
  set(ATLAS_TESTS_DEFAULT OFF)   # cross builds produce the library only; enable explicitly if a runner exists
endif()
option(ATLAS_STRICT_WARNINGS "Treat warnings as errors" ${ATLAS_IS_TOP_LEVEL})
option(ATLAS_BUILD_TESTS "Build and register the test suite" ${ATLAS_TESTS_DEFAULT})
option(ATLAS_BUILD_BENCHMARKS "Build tools/bench/atlas_bench" OFF)
option(ATLAS_BUILD_LIBFUZZER "Build the Clang libFuzzer targets (serializer, catalog)" OFF)
option(ATLAS_HOST_TOOLS_ONLY "Internal: build only atlas_catalog_compiler (used for cross builds)" OFF)
set(ATLAS_CATALOG_COMPILER "" CACHE FILEPATH
    "Path to a HOST-runnable atlas_catalog_compiler. Required knowledge when cross-compiling: if unset, it is built with the host compiler automatically.")
set(ATLAS_HOST_CXX_COMPILER "" CACHE FILEPATH "Host C++ compiler for the automatic host-tool build (cross builds only)")
set(ATLAS_HOST_C_COMPILER "" CACHE FILEPATH "Host C compiler for the automatic host-tool build (cross builds only)")

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

# ---- deterministic floating point (see src/m1_core_math/fp_env.hpp) ------------------------------
# GCC and Clang contract a*b+c into fused multiply-add by default on arm64 (GCC: -ffp-contract=fast,
# Clang: =on), which changes the last bit of results. It must be switched off explicitly.
if(MSVC)
  add_compile_options(/fp:strict)
  if(ATLAS_STRICT_WARNINGS)
    add_compile_options(/W4 /WX)
  endif()
else()
  add_compile_options(-ffp-contract=off)
  if(ATLAS_STRICT_WARNINGS)
    add_compile_options(-Wall -Wextra -Werror)
  endif()
endif()

# ---- catalog compiler (a HOST tool) ----------------------------------------------------------------
set(ATLAS_CATALOG_STORE_SRC src/m3_catalog_store/catalog.cpp)
if(NOT CMAKE_CROSSCOMPILING OR ATLAS_HOST_TOOLS_ONLY)
  add_executable(atlas_catalog_compiler tools/catalog_compiler.cpp ${ATLAS_CATALOG_STORE_SRC} tools/empty_embedded.cpp)
  target_include_directories(atlas_catalog_compiler PRIVATE src/m3_catalog_store)
endif()
if(ATLAS_HOST_TOOLS_ONLY)
  return()
endif()

if(NOT CMAKE_CROSSCOMPILING)
  set(ATLAS_CATALOG_COMPILER_CMD atlas_catalog_compiler)
  set(ATLAS_CATALOG_COMPILER_DEP atlas_catalog_compiler)
elseif(ATLAS_CATALOG_COMPILER)
  set(ATLAS_CATALOG_COMPILER_CMD "${ATLAS_CATALOG_COMPILER}")
  set(ATLAS_CATALOG_COMPILER_DEP "${ATLAS_CATALOG_COMPILER}")
else()
  # Cross build: the catalog compiler must run on the build machine, so build it with the host
  # toolchain in a separate sub-build instead of compiling it for the target.
  if(NOT ATLAS_HOST_CXX_COMPILER)
    find_program(ATLAS_HOST_CXX_COMPILER_FOUND NAMES c++ g++ clang++ cl)
    set(ATLAS_HOST_CXX_COMPILER "${ATLAS_HOST_CXX_COMPILER_FOUND}")
  endif()
  if(NOT ATLAS_HOST_C_COMPILER)
    find_program(ATLAS_HOST_C_COMPILER_FOUND NAMES cc gcc clang cl)
    set(ATLAS_HOST_C_COMPILER "${ATLAS_HOST_C_COMPILER_FOUND}")
  endif()
  if(NOT ATLAS_HOST_CXX_COMPILER OR NOT ATLAS_HOST_C_COMPILER)
    message(FATAL_ERROR "Cross-compiling needs a host compiler to build atlas_catalog_compiler. "
                        "Set -DATLAS_HOST_CXX_COMPILER=... -DATLAS_HOST_C_COMPILER=..., or pass a prebuilt "
                        "host tool with -DATLAS_CATALOG_COMPILER=/path/to/atlas_catalog_compiler.")
  endif()
  set(ATLAS_HOST_TOOL_DIR ${CMAKE_CURRENT_BINARY_DIR}/host-tools)
  set(ATLAS_HOST_TOOL ${ATLAS_HOST_TOOL_DIR}/bin/atlas_catalog_compiler${CMAKE_HOST_EXECUTABLE_SUFFIX})
  file(GLOB ATLAS_HOST_TOOL_SOURCES src/m3_catalog_store/*.cpp src/m3_catalog_store/*.hpp tools/catalog_compiler.cpp tools/empty_embedded.cpp)
  add_custom_command(OUTPUT ${ATLAS_HOST_TOOL}
    COMMAND ${CMAKE_COMMAND} -S ${CMAKE_CURRENT_SOURCE_DIR} -B ${ATLAS_HOST_TOOL_DIR} -G "${CMAKE_GENERATOR}"
            -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM}
            -DATLAS_HOST_TOOLS_ONLY=ON -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE=
            -DCMAKE_C_COMPILER=${ATLAS_HOST_C_COMPILER} -DCMAKE_CXX_COMPILER=${ATLAS_HOST_CXX_COMPILER}
            -DCMAKE_RUNTIME_OUTPUT_DIRECTORY=${ATLAS_HOST_TOOL_DIR}/bin
            -DCMAKE_RUNTIME_OUTPUT_DIRECTORY_RELEASE=${ATLAS_HOST_TOOL_DIR}/bin
            -DATLAS_STRICT_WARNINGS=${ATLAS_STRICT_WARNINGS}
    COMMAND ${CMAKE_COMMAND} --build ${ATLAS_HOST_TOOL_DIR} --config Release --target atlas_catalog_compiler
    DEPENDS ${ATLAS_HOST_TOOL_SOURCES} ${CMAKE_CURRENT_SOURCE_DIR}/CMakeLists.txt
    COMMENT "Building the host catalog compiler with ${ATLAS_HOST_CXX_COMPILER}"
    VERBATIM)
  set(ATLAS_CATALOG_COMPILER_CMD "${ATLAS_HOST_TOOL}")
  set(ATLAS_CATALOG_COMPILER_DEP "${ATLAS_HOST_TOOL}")
endif()

set(FH5_ATC ${CMAKE_CURRENT_BINARY_DIR}/fh5-catalog.atc)
set(FH5_EMBED ${CMAKE_CURRENT_BINARY_DIR}/embedded_fh5_catalog.cpp)
add_custom_command(OUTPUT ${FH5_ATC}
  COMMAND ${ATLAS_CATALOG_COMPILER_CMD} ${CMAKE_CURRENT_SOURCE_DIR}/data/catalog-src/fh5/catalog.json ${FH5_ATC}
  DEPENDS ${ATLAS_CATALOG_COMPILER_DEP} data/catalog-src/fh5/catalog.json
  COMMENT "Compiling the FH5 catalog (host tool)")
add_custom_command(OUTPUT ${FH5_EMBED}
  COMMAND ${CMAKE_COMMAND} -DINPUT=${FH5_ATC} -DOUTPUT=${FH5_EMBED} -P ${CMAKE_CURRENT_SOURCE_DIR}/tools/embed_binary.cmake
  DEPENDS ${FH5_ATC} ${CMAKE_CURRENT_SOURCE_DIR}/tools/embed_binary.cmake
  COMMENT "Embedding the FH5 catalog")

# ---- the engine: one static library + one C header ---------------------------------------------------
add_library(atlas_engine STATIC
  src/abi.cpp src/m1_core_math/fp_env.cpp ${ATLAS_CATALOG_STORE_SRC} src/m13_game_adapters/adapter.cpp
  src/m14_tune_composer/phase2.cpp src/m8_gearing/phase3.cpp src/m16_serializer/serializer.cpp
  src/m2_vehicle_model/dynamics.cpp
  src/m15_tuning_intelligence/disciplines.cpp
  src/m15_tuning_intelligence/domains.cpp
  src/m15_tuning_intelligence/recommend.cpp
  src/m4_engineering/engineering.cpp src/m4_engineering/abi_v4.cpp
  ${FH5_EMBED})
target_include_directories(atlas_engine PUBLIC include src/m1_core_math src/m3_catalog_store src/m13_game_adapters
  src/m14_tune_composer src/m8_gearing src/m16_serializer src/m2_vehicle_model src/m15_tuning_intelligence src/m4_engineering)
# Android links static libraries into JNI shared objects, which requires position-independent code.
set_target_properties(atlas_engine PROPERTIES POSITION_INDEPENDENT_CODE ON)
add_custom_target(atlas_catalogs DEPENDS ${FH5_ATC} ${FH5_EMBED})
add_dependencies(atlas_engine atlas_catalogs)
install(TARGETS atlas_engine ARCHIVE DESTINATION lib)
install(FILES include/atlas_engine.h DESTINATION include)

# ---- tests -------------------------------------------------------------------------------------------
if(ATLAS_BUILD_TESTS)
  enable_testing()
  function(atlas_add_test name)
    add_executable(${name} ${ARGN})
    target_link_libraries(${name} PRIVATE atlas_engine)
    target_include_directories(${name} PRIVATE tests)
    target_compile_definitions(${name} PRIVATE ATLAS_SOURCE_DIR="${CMAKE_CURRENT_SOURCE_DIR}")
    # Keep assert()-based legacy test expressions active in Release builds (NDEBUG is otherwise defined).
    if(MSVC)
      target_compile_options(${name} PRIVATE /UNDEBUG)
    else()
      target_compile_options(${name} PRIVATE -UNDEBUG)
    endif()
    add_test(NAME ${name} COMMAND ${name})
  endfunction()

  # Phase 1-5 tests carried over from the handoff.
  atlas_add_test(atlas_engine_tests tests/test_main.cpp)
  atlas_add_test(atlas_serializer_round_trip tests/round-trip/serializer_round_trip.cpp)
  atlas_add_test(atlas_serializer_fuzz tests/fuzz/serializer_fuzz.cpp)
  # Audit-phase tests (tests/unit).
  atlas_add_test(atlas_abi_tests tests/unit/abi_tests.cpp)
  atlas_add_test(atlas_abi_v2_tests tests/unit/abi_v2_tests.cpp)
  atlas_add_test(atlas_abi_v3_tests tests/unit/abi_v3_tests.cpp)
  atlas_add_test(atlas_tuning_intelligence_tests tests/unit/tuning_intelligence_tests.cpp)
  atlas_add_test(atlas_engineering_tests tests/unit/engineering_tests.cpp)
  atlas_add_test(atlas_alloc_failure_abi_test tests/unit/alloc_failure_abi_test.cpp)
  atlas_add_test(atlas_compose_validation_tests tests/unit/compose_validation_tests.cpp)
  atlas_add_test(atlas_catalog_robustness_tests tests/unit/catalog_robustness_tests.cpp)
  atlas_add_test(atlas_adapter_tests tests/unit/adapter_tests.cpp)
  atlas_add_test(atlas_serializer_tests tests/unit/serializer_tests.cpp)
  atlas_add_test(atlas_math_reference_tests tests/unit/math_reference_tests.cpp)
  atlas_add_test(atlas_determinism_tests tests/unit/determinism_tests.cpp)
  atlas_add_test(atlas_catalog_corpus_replay tests/fuzz/catalog_replay.cpp)
  target_include_directories(atlas_catalog_corpus_replay PRIVATE tests/fuzz)
  add_test(NAME atlas_catalog_deep_nesting COMMAND atlas_catalog_robustness_tests deep)
  add_test(NAME atlas_no_libm_transcendentals
           COMMAND ${CMAKE_COMMAND} -DSRC_DIR=${CMAKE_CURRENT_SOURCE_DIR} -P ${CMAKE_CURRENT_SOURCE_DIR}/tests/check_no_libm.cmake)
  # The public header must be consumable from pure C11 and link from a C translation unit.
  add_executable(atlas_c_abi_smoke tests/unit/c_abi_smoke.c)
  target_link_libraries(atlas_c_abi_smoke PRIVATE atlas_engine)
  set_target_properties(atlas_c_abi_smoke PROPERTIES LINKER_LANGUAGE CXX)
  add_test(NAME atlas_c_abi_smoke COMMAND atlas_c_abi_smoke)
endif()

# ---- optional: benchmarks and libFuzzer --------------------------------------------------------------
if(ATLAS_BUILD_BENCHMARKS)
  add_executable(atlas_bench tools/bench/atlas_bench.cpp)
  target_link_libraries(atlas_bench PRIVATE atlas_engine)
endif()
if(ATLAS_BUILD_LIBFUZZER)
  if(NOT CMAKE_CXX_COMPILER_ID MATCHES "Clang")
    message(FATAL_ERROR "ATLAS_BUILD_LIBFUZZER requires Clang with libFuzzer support")
  endif()
  # The code under test is compiled into each fuzz target so coverage and ASan/UBSan reach the parsers.
  add_executable(atlas_serializer_libfuzzer tests/fuzz/serializer_libfuzzer.cpp src/m16_serializer/serializer.cpp)
  target_include_directories(atlas_serializer_libfuzzer PRIVATE src/m16_serializer src/m14_tune_composer src/m1_core_math)
  add_executable(atlas_catalog_libfuzzer tests/fuzz/catalog_libfuzzer.cpp ${ATLAS_CATALOG_STORE_SRC} tools/empty_embedded.cpp)
  target_include_directories(atlas_catalog_libfuzzer PRIVATE src/m3_catalog_store tests/fuzz)
  add_executable(atlas_abi_libfuzzer tests/fuzz/abi_libfuzzer.cpp src/abi.cpp src/m1_core_math/fp_env.cpp ${ATLAS_CATALOG_STORE_SRC}
    src/m13_game_adapters/adapter.cpp src/m14_tune_composer/phase2.cpp src/m8_gearing/phase3.cpp src/m16_serializer/serializer.cpp
    src/m2_vehicle_model/dynamics.cpp src/m15_tuning_intelligence/disciplines.cpp src/m15_tuning_intelligence/domains.cpp
    src/m15_tuning_intelligence/recommend.cpp src/m4_engineering/engineering.cpp src/m4_engineering/abi_v4.cpp tools/empty_embedded.cpp)
  target_include_directories(atlas_abi_libfuzzer PRIVATE include src/m1_core_math src/m3_catalog_store src/m13_game_adapters
    src/m14_tune_composer src/m8_gearing src/m16_serializer src/m2_vehicle_model src/m15_tuning_intelligence src/m4_engineering)
  foreach(fuzzer atlas_serializer_libfuzzer atlas_catalog_libfuzzer atlas_abi_libfuzzer)
    target_compile_options(${fuzzer} PRIVATE -fsanitize=fuzzer-no-link,address,undefined -fno-omit-frame-pointer)
    target_link_options(${fuzzer} PRIVATE -fsanitize=fuzzer,address,undefined)
  endforeach()
endif()
