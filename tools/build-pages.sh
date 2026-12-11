#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p docs
OUT=docs/index.html bash build.sh
