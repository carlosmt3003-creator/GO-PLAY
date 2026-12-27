#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
GRADLE_BIN="${GRADLE_BIN:-gradle}"

if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" ]]; then
  echo "Defina ANDROID_HOME ou ANDROID_SDK_ROOT antes de compilar." >&2
  exit 1
fi

cd "$ROOT"
"$GRADLE_BIN" --no-daemon clean assembleRelease

echo
printf 'APK gerado em: %s\n' "$ROOT/app/build/outputs/apk/release/app-release.apk"
