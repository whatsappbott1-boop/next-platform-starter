# Tests for the engine-free part of the client. Needs only a C++20 compiler:
#   cmake -S . -B build && cmake --build build && ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.20)
project(RealtyLifeNativeTests CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(GAME_SOURCE ${CMAKE_CURRENT_SOURCE_DIR}/../../Source/RealtyLife)

add_executable(ApartmentLayoutTests ApartmentLayoutTests.cpp ${GAME_SOURCE}/World/ApartmentLayout.cpp)
target_include_directories(ApartmentLayoutTests PRIVATE ${GAME_SOURCE})
target_compile_options(ApartmentLayoutTests PRIVATE -Wall -Wextra -Werror -O1 -fsanitize=address,undefined)
target_link_options(ApartmentLayoutTests PRIVATE -fsanitize=address,undefined)

enable_testing()
add_test(NAME ApartmentLayout COMMAND ApartmentLayoutTests)
