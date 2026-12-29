#!/bin/sh
# The rules of the game, tested in plain C++: weight, floating, bridge, both deliveries
cd "$(dirname "$0")/../core" || exit 1
mkdir -p ../tests/output
${CXX:-g++} -std=c++17 -O2 -Wall -Wextra -I. test_sim.cpp -o ../tests/output/core_test && ../tests/output/core_test "$@"
