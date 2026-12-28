#!/bin/zsh
# Builds this checkout's development client and, given a leased device, installs it.
#
#   pnpm sim:build ios|android [<device id from the Simlock pool>]
#
# Only needed when native code, a plugin or the version changed. Everything else
# is JavaScript and needs `pnpm sim:run`. Builds wait their turn behind any other
# native build on the machine (`build-slot`).
set -euo pipefail
platform=${1:-}
lease=${2:-}
[[ $platform == ios || $platform == android ]] || { print -u2 "usage: pnpm sim:build ios|android [<device id>]"; exit 2; }

export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}
export PATH="$HOME/.local/bin:$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
mobile=${0:A:h:h}
top=${mobile:h:h}
log() { print -r -- "[sim-build $platform] $*"; }

if [[ $platform == ios ]]; then
  [[ -d $mobile/ios ]] || { log prebuild; (cd "$mobile" && APP_VARIANT=simulator npx expo prebuild -p ios); }
  # Outside the repository, or Metro watches every object file.
  derived="$HOME/MobileBuilds/derived/${top:t}-$(print -rn -- "$top" | shasum | cut -c1-8)"
  mkdir -p "$derived" && print -r -- "$top" > "$derived/.source"
  log "xcodebuild (log: $derived.log)"
  # Signed to run on this Mac only, which needs no identity. Unsigned, the App Group is
  # left out and the widgets cannot read what the app writes.
  if ! build-slot xcodebuild -workspace "$mobile/ios/Kete.xcworkspace" -scheme Kete -configuration Debug \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$derived" \
    ARCHS=arm64 ONLY_ACTIVE_ARCH=NO CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- build > "$derived.log" 2>&1; then
    grep -E "error:|\*\* BUILD FAILED" "$derived.log" | head -20
    exit 1
  fi
  artifact="$derived/Build/Products/Debug-iphonesimulator/Kete.app"
  if [[ -n $lease ]]; then
    xcrun simctl --set "$HOME/.simlock/devices/ios" install "$(simlock-udid "$lease")" "$artifact"
    log installed
  fi
else
  [[ -d $mobile/android ]] || { log prebuild; (cd "$mobile" && npx expo prebuild -p android --no-install); }
  log gradle
  built=0
  (cd "$mobile/android" && build-slot ./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a --no-daemon -q) || built=1
  (cd "$mobile/android" && ./gradlew --stop > /dev/null 2>&1) || true
  (( built == 0 )) || exit 1
  artifact="$mobile/android/app/build/outputs/apk/debug/app-debug.apk"
  if [[ -n $lease ]]; then
    ANDROID_ADB_SERVER_PORT=5038 adb -s "$(simlock-udid "$lease")" install -r "$artifact" > /dev/null
    log installed
  fi
fi
log "built $artifact"
