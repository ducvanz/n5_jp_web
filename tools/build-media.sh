#!/bin/sh
# Dùng: tools/build-media.sh [thư mục chứa tài liệu gốc]
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC=${1:-$HOME/Downloads}
mkdir -p "$ROOT/media"
docker run --rm -v "$SRC":/src:ro -v "$ROOT/media":/out -v "$ROOT/tools":/tools:ro -e OWNER="$(id -u):$(id -g)" alpine:3.21 sh -c \
  'apk add --no-cache python3 ffmpeg libarchive-tools poppler-utils >/dev/null && python3 -I /tools/build-media.py /src /out; s=$?; chown -R "$OWNER" /out; exit $s'
