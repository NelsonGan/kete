#!/bin/zsh
# Captures the eight screens in one language, on a leased device that is signed in.
# The home is captured apart from the rest, with the driver's BUDI95 off (budi.mjs).
#
#   [ONLY=home|logbook|rest] shoot.sh <iphone|duo|ipad|android> <agent-device> <en|ms|zh> [device id, for the Duo]
set -u
KIND=$1; AD=$2; LANG_ID=$3; ID=${4:-}; ONLY=${ONLY:-rest}
OUT=${0:a:h}/../../public/assets/screenshots-${KIND/duo/iphone-duo}/$LANG_ID
mkdir -p $OUT
[[ $KIND == duo ]] && UDID=$(simlock-udid $ID)
case $LANG_ID in en) LABEL=English YOURS='Your vehicles' FUEL=Fuel;; ms) LABEL=Melayu YOURS='Kenderaan anda' FUEL=Minyak;; zh) LABEL=中文 YOURS='您的车辆' FUEL=打油;; *) exit 2;; esac

# A call that hangs is stopped and tried once more, so one never holds the whole run.
lim() { perl -e 'alarm shift; exec @ARGV' "$@"; }
q() { lim 40 "$@" >/dev/null 2>&1 || lim 40 "$@" >/dev/null 2>&1; }
# A long label is printed once, and as "[same label as parent]" under it.
snap() {
  lim 40 $AD snapshot -i 2>/dev/null |
    awk 'match($0, /"[^"]*"/) { last = substr($0, RSTART, RLENGTH) } { sub(/\[same label as parent\]/, last); print }'
}
ref() { snap | grep -E "$1" | grep -o '@e[0-9]*' | ${2:-head} -1; }
go() { q $AD open com.nelsongan.kete "kete://$1" || { echo "FAILED to open $1"; exit 1; }; sleep 2.4; }

# To the internal disk first: simctl hangs when it writes to an external one.
TMP=$(mktemp -d); trap 'rm -rf $TMP' EXIT
one() {
  rm -f $TMP/$1.png
  case $KIND in
    # agent-device cannot see the Duo's inner display.
    duo) lim 20 xcrun simctl --set ~/.simlock/devices/ios io "$UDID" screenshot --display=3 $TMP/$1.png ;;
    iphone) lim 40 $AD screenshot $TMP/$1.png --pixel-density 3 ;;
    ipad) lim 40 $AD screenshot $TMP/$1.png --pixel-density 2 ;;
    android) lim 40 $AD screenshot $TMP/$1.png ;;
  esac >/dev/null 2>&1
  [[ -s $TMP/$1.png ]] && mv $TMP/$1.png $OUT/$1.png
}
shot() { one $1 || one $1 && echo "$LANG_ID/$1" || { echo "FAILED $LANG_ID/$1"; exit 1; } }

# The plate on the dash is a button that opens the list of vehicles, whose rows carry the
# same plates. Only the list names the models.
swap() { # to "EVK 88", from whatever is showing
  local try screen
  for try in 1 2 3 4 5; do
    screen=$(snap)
    if grep -q 'Perodua Myvi' <<<$screen; then
      q $AD press "$(grep -E "(button|group)\] \"$1(,.*)?\"" <<<$screen | grep -v "$YOURS" | grep -o '@e[0-9]*' | tail -1)"
      sleep 2.5
    elif grep -qF "button] \"$1, $YOURS\"" <<<$screen; then
      sleep 0.6; return
    else
      q $AD press "$(grep -F ", $YOURS\"" <<<$screen | grep -F 'button]' | grep -o '@e[0-9]*' | head -1)"; sleep 1.8
    fi
  done
  echo "FAILED to switch to $1"; exit 1
}

# Pressing a filter that is on turns it off, so look first, and never shoot without it.
logbook() {
  local try chip
  go logbook
  for try in 1 2 3 4; do
    chip=$(snap | grep -F "button] \"$FUEL\"" | head -1)
    if [[ $chip == *'[selected]'* ]]; then sleep 1; shot 8-logbook; return; fi
    q $AD press "$(grep -o '@e[0-9]*' <<<$chip | head -1)"; sleep 1.5
  done
  echo "FAILED to choose $FUEL"; exit 1
}

go settings/display
if [[ $KIND == android ]]; then q $AD press "$(ref "\"$LABEL\"")"; else q $AD press "label=\"$LABEL\""; fi
sleep 1.5
go ''; swap 'KET 1234'
if [[ $ONLY == home ]]; then shot 1-dash; exit; fi
if [[ $ONLY == logbook ]]; then logbook; exit; fi
go cover; shot 2-cover
go log/fuel; shot 3-fuel
go care; shot 6-care
go month; shot 7-month
logbook
go ''; swap 'EVK 88'; shot 4-ev
swap 'KTE 150'; shot 5-moto
swap 'KET 1234'
