#!/bin/zsh
# Opens this checkout's JavaScript on a leased device.
#
#   pnpm sim:run <device id> <agent-device command from device_open>
#
# Starts Metro, and the API Worker with a local database, when they are not already
# running. Sign-in codes are printed in the Worker's log instead of being mailed.
set -euo pipefail
lease=${1:-}
agent=${2:-}
[[ -n $lease && -n $agent ]] || { print -u2 "usage: pnpm sim:run <device id> <agent-device command>"; exit 2; }
mobile=${0:A:h:h}
top=${mobile:h:h}
api=$top/apps/cloudflare/workers/api
export PATH="$HOME/.local/bin:$HOME/Library/Android/sdk/platform-tools:$PATH"
logs=${TMPDIR:-/tmp}/kete-dev
mkdir -p "$logs"
log() { print -r -- "[sim-run] $*"; }
API_PORT=8790
METRO_PORT=8097

# Every time: a Worker left running since before a migration refuses every save.
(cd "$api" && CI=1 pnpm db:local > "$logs/migrate.log" 2>&1)
if ! curl -s -m 2 "http://127.0.0.1:$API_PORT/v1/methods" > /dev/null; then
  [[ -f $api/.dev.vars ]] || print -r -- "BETTER_AUTH_SECRET=$(openssl rand -hex 32)"$'\n'"LOCAL_DEV=true" > "$api/.dev.vars"
  (cd "$api" && nohup npx wrangler dev --port $API_PORT --ip 127.0.0.1 --var "PUBLIC_URL:http://127.0.0.1:$API_PORT" \
    < /dev/null > "$logs/api.log" 2>&1 &)
  log "API on $API_PORT (log, with sign-in codes: $logs/api.log)"
fi
if ! curl -s -m 2 "http://127.0.0.1:$METRO_PORT/status" | grep -q running; then
  (cd "$mobile" && unset CI && APP_VARIANT=simulator EXPO_PUBLIC_API_URL="http://127.0.0.1:$API_PORT" \
    nohup npx expo start --port $METRO_PORT --dev-client < /dev/null > "$logs/metro.log" 2>&1 &)
  log "Metro on $METRO_PORT (log: $logs/metro.log)"
  for i in {1..200}; do
    curl -s -m 2 "http://127.0.0.1:$METRO_PORT/status" | grep -q running && break
    sleep 0.3
  done
fi

address=$(simlock-udid "$lease")
if [[ $address == emulator-* || $address == *:* ]]; then
  platform=android
  for port in $API_PORT $METRO_PORT; do
    ANDROID_ADB_SERVER_PORT=5038 adb -s "$address" reverse "tcp:$port" "tcp:$port" > /dev/null
  done
else
  platform=ios
fi
log "building the $platform bundle"
curl -s -o "$logs/bundle.txt" -w '%{http_code}\n' -m 600 \
  "http://127.0.0.1:$METRO_PORT/.expo/.virtual-metro-entry.bundle?platform=$platform&dev=true&minify=false"
"$agent" open com.nelsongan.kete "kete://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A$METRO_PORT&disableOnboarding=1"
if [[ $platform == ios ]]; then
  sleep 2
  "$agent" alert accept > /dev/null 2>&1 || true
fi
