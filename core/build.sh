#!/bin/sh
# Compiles the game core to WebAssembly (needs Emscripten on the PATH). The result is committed, so the site builds without it.
cd "$(dirname "$0")" && em++ -std=c++17 -O3 -flto web.cpp -o ../src/core.js -sMODULARIZE -sEXPORT_ES6 -sSINGLE_FILE -sENVIRONMENT=web,node -sALLOW_MEMORY_GROWTH -sFILESYSTEM=0 -sEXPORTED_RUNTIME_METHODS=HEAPF32,HEAP32 && ls -la ../src/core.js
