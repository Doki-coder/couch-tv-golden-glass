#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
ANDROID_HOME=${ANDROID_HOME:-}
JAVA_HOME=${JAVA_HOME:-}

if [ -z "$ANDROID_HOME" ]; then
  for d in "$HOME/Library/Android/sdk" "$HOME/Android/Sdk" "/opt/android-sdk"; do
    if [ -d "$d/platforms/android-34" ]; then ANDROID_HOME=$d; break; fi
  done
fi
[ -n "$ANDROID_HOME" ] || { echo "Set ANDROID_HOME to an Android SDK containing platforms/android-34." >&2; exit 1; }
[ -d "$ANDROID_HOME/platforms/android-34" ] || { echo "Android SDK platform 34 is missing from $ANDROID_HOME." >&2; exit 1; }
[ -n "$JAVA_HOME" ] || { echo "Set JAVA_HOME to JDK 21." >&2; exit 1; }
[ -x "$JAVA_HOME/bin/java" ] || { echo "JAVA_HOME does not point to a JDK: $JAVA_HOME" >&2; exit 1; }

export ANDROID_HOME JAVA_HOME
GW="$ROOT/tv-home/android/gradlew"
"$GW" -p "$ROOT/tv-home/android" --no-daemon clean assembleRelease \
  "-PconfigJson=$ROOT/config.golden-glass.json" -PupdateRepo=

mkdir -p "$ROOT/dist"
APK="$ROOT/tv-home/android/app/build/outputs/apk/release/app-release.apk"
cp "$APK" "$ROOT/dist/couch-tv-golden-glass.apk"
echo "Built: $ROOT/dist/couch-tv-golden-glass.apk"
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$ROOT/dist/couch-tv-golden-glass.apk"
else
  shasum -a 256 "$ROOT/dist/couch-tv-golden-glass.apk"
fi
