#!/usr/bin/env bash
# Dhanvanth Drawing — sequential emulator compatibility run (one emulator at a time to protect RAM/CPU).
# Usage (Git Bash):  tools/emulator-matrix.sh <APK> <OUT_DIR> [PROFILE ...]
# PROFILE = name|system-image|device|width|height|density|extra-smoke-args   (see PROFILES below)
# Per profile: create AVD if missing, cold boot, install, launch, 26-check CDP regression, restart-persistence,
# airplane-mode launch, landscape + home/resume lifecycle, screenshots, logcat, FATAL count, shutdown.
set -u
export MSYS_NO_PATHCONV=1
SDK=${ANDROID_HOME:-/e/Android/Sdk}
ADB=${ADB:-/e/Project/Tools/Android/platform-tools/adb.exe}; [ -x "$ADB" ] || ADB=$SDK/platform-tools/adb.exe
EMU=$SDK/emulator/emulator.exe
AVDM=$SDK/cmdline-tools/latest/bin/avdmanager.bat
export JAVA_HOME=${JAVA_HOME:-"C:/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"}
ROOT=$(cd "$(dirname "$0")/.." && pwd -W)
APK=$1; OUT=$2; shift 2
PROFILES=("$@")
if [ ${#PROFILES[@]} -eq 0 ]; then PROFILES=(
  "DD_API37_Pixel10|system-images;android-37.0;google_apis;x86_64|pixel_10|||||--all-lessons"
  "DD_API36_OnePlus15|system-images;android-36;google_apis;x86_64|medium_phone|1272|2772|480|"
  "DD_API36_Fold|system-images;android-36;google_apis;x86_64|pixel_9_pro_fold||||"
  "DD_API35_Xiaomi12|system-images;android-35;google_apis;x86_64|medium_phone|1080|2400|440|"
  "DD_API34_Tablet|system-images;android-34;google_apis;x86_64|pixel_tablet||||"
  "DD_API33_Pixel7|system-images;android-33;google_apis;x86_64|pixel_7||||"
  "DD_API31_Pixel5|system-images;android-31;google_apis;x86_64|pixel_5||||"
  "DD_API30_SmallPhone|system-images;android-30;google_apis;x86_64|small_phone|720|1280|320|"
  "DD_API29_Pixel3a|system-images;android-29;google_apis;x86_64|pixel_3a||||--all-lessons"
); fi
mkdir -p "$OUT"
SUMMARY="$OUT/summary.tsv"; [ -f "$SUMMARY" ] || printf "avd\tandroid\tapi\tscreen\tdensity\twebview\tsmoke\tpersist\tairplane\tlifecycle\tfatal\tboot_s\n" > "$SUMMARY"

cdp_ready() { # forward the WebView DevTools socket and wait for the lesson grid
  local pid=""; for i in $(seq 1 40); do pid=$("$ADB" shell pidof com.doodlecoach.app | tr -d '\r'); [ -n "$pid" ] && break; sleep 1; done
  "$ADB" forward --remove-all >/dev/null 2>&1; "$ADB" forward tcp:9222 localabstract:webview_devtools_remote_$pid >/dev/null
  for i in $(seq 1 60); do r=$(node "$ROOT/automation/cdp-eval.js" 'typeof Store!=="undefined"?document.querySelectorAll(".card").length:0' 2>/dev/null); [ -n "$r" ] && [ "$r" != "0" ] && return 0; sleep 1; done; return 1
}
launch() { "$ADB" shell am force-stop com.doodlecoach.app; "$ADB" shell am start -n com.doodlecoach.app/.MainActivity >/dev/null; cdp_ready; }

for P in "${PROFILES[@]}"; do
  IFS='|' read -r AVD IMG DEV W H DPI EXTRA <<<"$P"
  D="$OUT/$AVD"; mkdir -p "$D"; echo "=== $AVD ($IMG, $DEV ${W}x${H} ${DPI})"
  if [ ! -d "$HOME/.android/avd/$AVD.avd" ]; then
    if [ ! -d "$SDK/$(echo "$IMG" | tr ';' '/')" ]; then echo "image missing: $IMG"; printf "%s\t-\t-\t-\t-\t-\tBLOCKED(no image)\t-\t-\t-\t-\t-\n" "$AVD" >> "$SUMMARY"; continue; fi
    echo no | "$AVDM" create avd -n "$AVD" -k "$IMG" -d "$DEV" >/dev/null 2>&1 || { echo "avd create failed"; continue; }
    C="$HOME/.android/avd/$AVD.avd/config.ini"
    sed -i 's/^hw.ramSize=.*/hw.ramSize=2048/' "$C"; grep -q '^hw.ramSize' "$C" || echo "hw.ramSize=2048" >> "$C"
    grep -q '^hw.keyboard' "$C" && sed -i 's/^hw.keyboard=.*/hw.keyboard=yes/' "$C" || echo "hw.keyboard=yes" >> "$C"
    if [ -n "$W" ]; then sed -i "s/^hw.lcd.width=.*/hw.lcd.width=$W/; s/^hw.lcd.height=.*/hw.lcd.height=$H/; s/^hw.lcd.density=.*/hw.lcd.density=$DPI/" "$C"; sed -i 's/^skin.name=.*/skin.name='"${W}x${H}"'/; s/^showDeviceFrame=.*/showDeviceFrame=no/' "$C"; fi
  fi
  "$ADB" devices | grep -q emulator && { "$ADB" emu kill >/dev/null 2>&1; sleep 8; }
  T0=$(date +%s)
  "$EMU" -avd "$AVD" -no-snapshot -no-audio -no-boot-anim -gpu auto >"$D/emulator.log" 2>&1 &
  "$ADB" wait-for-device
  for i in $(seq 1 240); do [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 2; done
  BOOT=$(( $(date +%s) - T0 )); sleep 15
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do "$ADB" shell settings put global $k 0; done
  "$ADB" shell input keyevent KEYCODE_WAKEUP; "$ADB" shell wm dismiss-keyguard >/dev/null 2>&1
  REL=$("$ADB" shell getprop ro.build.version.release | tr -d '\r'); API=$("$ADB" shell getprop ro.build.version.sdk | tr -d '\r')
  SIZE=$("$ADB" shell wm size | tail -1 | awk '{print $NF}' | tr -d '\r'); DENS=$("$ADB" shell wm density | tail -1 | awk '{print $NF}' | tr -d '\r')
  WV=$("$ADB" shell dumpsys webviewupdate | grep -m1 -i "Current WebView package" | sed 's/.*(\(.*\))/\1/' | tr -d '\r')
  "$ADB" install -r "$APK" > "$D/install.txt" 2>&1
  "$ADB" logcat -c
  launch; "$ADB" exec-out screencap -p > "$D/00-launch.png"
  node "$ROOT/tools/smoke.js" --cdp http://127.0.0.1:9222 --out "$D/smoke" $EXTRA > "$D/smoke.txt" 2>&1
  SMOKE=$(grep -oE "[0-9]+/[0-9]+ checks passed" "$D/smoke.txt" | head -1 | cut -d' ' -f1); [ -z "$SMOKE" ] && SMOKE="ERROR"
  # persistence across force-stop/restart: smoke finished "cat" and restored "dog"
  launch && PERSIST=$(node "$ROOT/automation/cdp-eval.js" 'new Promise(function(r){Store.get("progress",function(e,p){r(!!(p&&p.cat&&p.cat.completed&&p.dog&&p.dog.stars===2)?"PASS":"FAIL")})})' 2>/dev/null) || PERSIST=FAIL
  "$ADB" exec-out screencap -p > "$D/01-home-after-restart.png"
  # offline: airplane mode on, cold launch
  "$ADB" shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || "$ADB" shell settings put global airplane_mode_on 1
  launch && AIR=PASS || AIR=FAIL; "$ADB" exec-out screencap -p > "$D/02-airplane.png"
  "$ADB" shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || "$ADB" shell settings put global airplane_mode_on 0
  # lifecycle: landscape, background/resume
  "$ADB" shell settings put system accelerometer_rotation 0; "$ADB" shell settings put system user_rotation 1; sleep 3
  "$ADB" exec-out screencap -p > "$D/03-landscape.png"
  "$ADB" shell settings put system user_rotation 0; sleep 2
  "$ADB" shell input keyevent KEYCODE_HOME; sleep 2; "$ADB" shell am start -n com.doodlecoach.app/.MainActivity >/dev/null; sleep 3
  LIFE=$(node "$ROOT/automation/cdp-eval.js" 'document.querySelectorAll(".card").length>0?"PASS":"FAIL"' 2>/dev/null); [ -z "$LIFE" ] && LIFE=FAIL
  "$ADB" shell input keyevent KEYCODE_HOME; sleep 3; "$ADB" shell input swipe 540 1800 540 400 400; sleep 3; "$ADB" exec-out screencap -p > "$D/04-launcher-drawer.png"
  "$ADB" logcat -d > "$D/logcat.txt"; FATAL=$(grep -c "FATAL EXCEPTION" "$D/logcat.txt")
  grep -E "chromium|DhanvanthDrawing" "$D/logcat.txt" | grep -iE "error|uncaught" > "$D/js-errors.txt"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$AVD" "$REL" "$API" "$SIZE" "$DENS" "$WV" "$SMOKE" "$PERSIST" "$AIR" "$LIFE" "$FATAL" "$BOOT" | tee -a "$SUMMARY"
  "$ADB" emu kill >/dev/null 2>&1; sleep 10
done
