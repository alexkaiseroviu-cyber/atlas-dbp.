#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${ANDROID_ABI:?Set ANDROID_ABI explicitly; supported delivery ABIs are not assumed here}"
case "$ANDROID_ABI" in arm64-v8a|armeabi-v7a|x86|x86_64) ;; *) echo "Unsupported Android ABI token: $ANDROID_ABI" >&2; exit 2 ;; esac
: "${ANDROID_HOME:?Set ANDROID_HOME to an installed Android SDK}"
: "${ANDROID_NDK_HOME:=${ANDROID_NDK_ROOT:-}}"
: "${ANDROID_NDK_HOME:?Set ANDROID_NDK_HOME to an installed Android NDK}"
command -v java >/dev/null || { echo 'Java is required for the Android Gradle build' >&2; exit 2; }
cd "$ROOT"
npx expo prebuild --platform android --no-install
GRADLE="$ROOT/android/gradlew"
[[ -x "$GRADLE" ]] || { echo 'Expo prebuild did not create the Android Gradle wrapper' >&2; exit 2; }
"$GRADLE" --project-dir "$ROOT/android" --no-daemon :expo-atlas-engine:bundleReleaseAar "-PatlasAndroidAbis=$ANDROID_ABI"
AAR="$(find "$ROOT/modules/atlas-engine/android/build/outputs/aar" -name '*-release.aar' -type f -print -quit)"
[[ -n "$AAR" ]] || { echo 'Expo engine AAR was not produced' >&2; exit 1; }
mkdir -p "$ROOT/build/android"
cp "$AAR" "$ROOT/build/android/"
python3 - "$ROOT/build/android/$(basename "$AAR")" "$ANDROID_ABI" <<'PY'
import sys, zipfile
path, abi = sys.argv[1:]
with zipfile.ZipFile(path) as z:
    wanted = f'jni/{abi}/libatlas_engine_jni.so'
    names = set(z.namelist())
    if wanted not in names:
        raise SystemExit(f'Missing {wanted} from {path}')
    unexpected = sorted(
        name for name in names
        if name.startswith('jni/') and not name.endswith('/')
        and len(name.split('/')) >= 3 and name.split('/')[1] != abi
    )
    if unexpected:
        raise SystemExit(f'Unexpected native ABI slice(s) for requested {abi}: {unexpected}')
print(f'Validated {wanted} in {path}')
PY
